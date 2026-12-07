using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Documents.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Security;

namespace AstroX.Application.Documents.Services;

public sealed class DocumentService(
    IDocumentRepository repository,
    IGoogleDriveClient googleDriveClient,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : IDocumentService
{
    public const long MaxFileSizeBytes = 50L * 1024L * 1024L;

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".csv", ".txt",
        ".jpg", ".jpeg", ".png", ".webp", ".gif",
        ".mp4", ".mov", ".webm",
        ".zip"
    };

    private static readonly HashSet<string> AllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/csv",
        "text/plain",
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "video/mp4",
        "video/quicktime",
        "video/webm",
        "application/zip",
        "application/x-zip-compressed",
        "application/octet-stream"
    };

    private static readonly HashSet<string> AllowedEntityTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "Client", "Lead", "Meeting", "Quotation", "Invoice", "Employee", "Project"
    };

    public async Task<Result<PagedResult<DocumentDto>>> ListAsync(
        DocumentListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<DocumentDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewCompany = perms.Contains(PermissionCodes.DocumentsViewCompany);
        var canViewPermitted = perms.Contains(PermissionCodes.DocumentsViewPermitted);

        if (!canViewCompany && !canViewPermitted)
            return Result<PagedResult<DocumentDto>>.Failure("documents.forbidden", "You do not have permission to view documents.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 200)
        };

        return Result<PagedResult<DocumentDto>>.Success(
            await repository.SearchAsync(normalized, canViewCompany, currentUserService.EmployeeId, cancellationToken));
    }

    public async Task<Result<IReadOnlyList<DocumentDto>>> GetHistoryAsync(int limit, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<IReadOnlyList<DocumentDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewCompany = perms.Contains(PermissionCodes.DocumentsViewCompany);
        var canViewPermitted = perms.Contains(PermissionCodes.DocumentsViewPermitted);

        if (!canViewCompany && !canViewPermitted)
            return Result<IReadOnlyList<DocumentDto>>.Failure("documents.forbidden", "You do not have permission to view document history.", 403);

        var cappedLimit = Math.Clamp(limit, 1, 100);
        return Result<IReadOnlyList<DocumentDto>>.Success(
            await repository.GetUploadHistoryAsync(canViewCompany, currentUserService.EmployeeId, cappedLimit, cancellationToken));
    }

    public async Task<Result<DocumentDto>> GetByIdAsync(Guid documentId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeDocumentAccessAsync(documentId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<DocumentDto>.Failure(auth.Error!);

        var dto = await repository.GetDtoByIdAsync(documentId, cancellationToken);
        return dto is null
            ? Result<DocumentDto>.Failure("documents.not_found", "Document not found.", 404)
            : Result<DocumentDto>.Success(dto);
    }

    public async Task<Result<DocumentDto>> UploadAsync(UploadDocumentInput input, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        var employeeId = currentUserService.EmployeeId;
        if (!userId.HasValue || !employeeId.HasValue)
            return Result<DocumentDto>.Failure("auth.unauthorized", "Employee profile is required.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.DocumentsUpload) && !perms.Contains(PermissionCodes.DocumentsManage))
            return Result<DocumentDto>.Failure("documents.forbidden", "You do not have permission to upload documents.", 403);

        var sanitizedOriginal = Path.GetFileName(input.OriginalFileName ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(sanitizedOriginal))
            return Result<DocumentDto>.Failure("documents.invalid_file", "File name is required.", 400);

        if (input.FileSizeBytes <= 0 || input.FileSizeBytes > MaxFileSizeBytes)
            return Result<DocumentDto>.Failure("documents.invalid_size", "File size must be between 1 byte and 50 MB.", 400);

        var ext = Path.GetExtension(sanitizedOriginal);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.Contains(ext))
            return Result<DocumentDto>.Failure("documents.unsupported_type", $"File extension '{ext}' is not permitted.", 400);

        var normalizedMime = string.IsNullOrWhiteSpace(input.ContentType)
            ? ResolveMimeFromExtension(ext)
            : input.ContentType.Trim();

        if (!AllowedMimeTypes.Contains(normalizedMime))
            return Result<DocumentDto>.Failure("documents.unsupported_mime", $"MIME type '{normalizedMime}' is not permitted.", 400);

        string? normalizedEntityType = null;
        if (!string.IsNullOrWhiteSpace(input.EntityType))
        {
            var matched = AllowedEntityTypes.FirstOrDefault(
                t => t.Equals(input.EntityType.Trim(), StringComparison.OrdinalIgnoreCase));
            if (matched is null || !input.EntityId.HasValue)
                return Result<DocumentDto>.Failure("documents.invalid_entity", "A valid EntityType and EntityId must both be provided when attaching a document.", 400);

            if (!await repository.TargetEntityExistsAsync(matched, input.EntityId.Value, cancellationToken))
                return Result<DocumentDto>.Failure("documents.entity_not_found", $"{matched} record was not found.", 404);

            normalizedEntityType = matched;
        }

        var nextVersion = await repository.GetNextVersionNumberAsync(
            input.FolderCategory,
            sanitizedOriginal,
            normalizedEntityType,
            input.EntityId,
            cancellationToken);

        var driveUpload = await googleDriveClient.UploadAsync(
            input.ContentStream,
            sanitizedOriginal,
            normalizedMime,
            input.FolderCategory,
            normalizedEntityType,
            input.EntityId,
            cancellationToken);

        if (!driveUpload.IsSuccess)
            return Result<DocumentDto>.Failure(driveUpload.Error!);

        var now = dateTimeProvider.UtcNow;
        var entity = new Document
        {
            FileName = sanitizedOriginal,
            OriginalFileName = sanitizedOriginal,
            MimeType = normalizedMime,
            FileSizeBytes = input.FileSizeBytes,
            FolderCategory = input.FolderCategory,
            GoogleDriveFileId = driveUpload.Value!.FileId,
            GoogleDriveFolderId = driveUpload.Value.FolderId,
            GoogleDriveWebViewLink = driveUpload.Value.WebViewLink,
            EntityType = normalizedEntityType,
            EntityId = input.EntityId,
            UploadedByEmployeeId = employeeId.Value,
            Description = string.IsNullOrWhiteSpace(input.Description) ? null : input.Description.Trim(),
            Version = nextVersion,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        await repository.AddAsync(entity, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "documents.uploaded",
            "Document",
            entity.Id,
            $"Uploaded '{entity.OriginalFileName}' (v{entity.Version}, {entity.FileSizeBytes} bytes) to folder {entity.FolderCategory}",
            new { entity.FolderCategory, entity.EntityType, entity.EntityId, entity.MimeType, entity.Version },
            cancellationToken: cancellationToken);

        return Result<DocumentDto>.Success((await repository.GetDtoByIdAsync(entity.Id, cancellationToken))!);
    }

    public async Task<Result<DocumentStreamResult>> DownloadAsync(
        Guid documentId,
        bool inlinePreview,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeDocumentAccessAsync(documentId, cancellationToken);
        if (!auth.IsSuccess || auth.Value is null)
            return Result<DocumentStreamResult>.Failure(auth.Error!);

        var doc = auth.Value;
        var streamResult = await googleDriveClient.DownloadAsync(
            doc.GoogleDriveFileId,
            doc.MimeType,
            doc.FileName,
            cancellationToken);

        if (!streamResult.IsSuccess)
            return streamResult;

        await auditLogger.LogAsync(
            inlinePreview ? "documents.previewed" : "documents.downloaded",
            "Document",
            doc.Id,
            $"{(inlinePreview ? "Previewed" : "Downloaded")} '{doc.FileName}'",
            cancellationToken: cancellationToken);

        return streamResult;
    }

    public async Task<Result<DocumentDto>> RenameAsync(
        Guid documentId,
        RenameDocumentRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<DocumentDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.DocumentsManage))
            return Result<DocumentDto>.Failure("documents.forbidden", "You do not have permission to manage documents.", 403);

        var doc = await repository.GetByIdAsync(documentId, cancellationToken);
        if (doc is null)
            return Result<DocumentDto>.Failure("documents.not_found", "Document not found.", 404);

        var cleanedName = Path.GetFileName(request.FileName.Trim());
        if (string.IsNullOrWhiteSpace(cleanedName))
            return Result<DocumentDto>.Failure("documents.invalid_name", "Document name cannot be empty.", 400);

        var driveRes = await googleDriveClient.RenameAsync(doc.GoogleDriveFileId, cleanedName, cancellationToken);
        if (!driveRes.IsSuccess)
            return Result<DocumentDto>.Failure(driveRes.Error!);

        doc.FileName = cleanedName;
        if (request.Description is not null)
            doc.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        doc.UpdatedAt = dateTimeProvider.UtcNow;
        doc.UpdatedBy = userId.Value;

        await repository.SaveChangesAsync(cancellationToken);
        await auditLogger.LogAsync("documents.renamed", "Document", doc.Id, $"Renamed document to '{doc.FileName}'", cancellationToken: cancellationToken);

        return Result<DocumentDto>.Success((await repository.GetDtoByIdAsync(doc.Id, cancellationToken))!);
    }

    public async Task<Result> DeleteAsync(Guid documentId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.DocumentsManage))
            return Result.Failure("documents.forbidden", "You do not have permission to delete documents.", 403);

        var doc = await repository.GetByIdAsync(documentId, cancellationToken);
        if (doc is null)
            return Result.Failure("documents.not_found", "Document not found.", 404);

        var driveRes = await googleDriveClient.DeleteAsync(doc.GoogleDriveFileId, cancellationToken);
        if (!driveRes.IsSuccess)
            return driveRes;

        var now = dateTimeProvider.UtcNow;
        doc.DeletedAt = now;
        doc.UpdatedAt = now;
        doc.UpdatedBy = userId.Value;

        await repository.SaveChangesAsync(cancellationToken);
        await auditLogger.LogAsync("documents.deleted", "Document", doc.Id, $"Deleted document '{doc.FileName}'", cancellationToken: cancellationToken);

        return Result.Success();
    }

    private async Task<Result<Document>> AuthorizeDocumentAccessAsync(
        Guid documentId,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Document>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewCompany = perms.Contains(PermissionCodes.DocumentsViewCompany);
        var canViewPermitted = perms.Contains(PermissionCodes.DocumentsViewPermitted);

        if (!canViewCompany && !canViewPermitted)
            return Result<Document>.Failure("documents.forbidden", "You do not have permission to access documents.", 403);

        var doc = await repository.GetByIdAsync(documentId, cancellationToken);
        if (doc is null)
            return Result<Document>.Failure("documents.not_found", "Document not found.", 404);

        if (!canViewCompany)
        {
            if (!currentUserService.EmployeeId.HasValue ||
                !await repository.CanEmployeeAccessDocumentAsync(doc, currentUserService.EmployeeId.Value, cancellationToken))
            {
                return Result<Document>.Failure("documents.forbidden", "You do not have permission to access this document.", 403);
            }
        }

        return Result<Document>.Success(doc);
    }

    private static string ResolveMimeFromExtension(string ext) => ext.ToLowerInvariant() switch
    {
        ".pdf" => "application/pdf",
        ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".png" => "image/png",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".mp4" => "video/mp4",
        ".zip" => "application/zip",
        _ => "application/octet-stream"
    };

    public static bool IsPreviewableMimeType(string mimeType) =>
        mimeType.StartsWith("image/", StringComparison.OrdinalIgnoreCase) ||
        mimeType.Equals("application/pdf", StringComparison.OrdinalIgnoreCase) ||
        mimeType.StartsWith("text/", StringComparison.OrdinalIgnoreCase);
}
