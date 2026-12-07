using AstroX.Application.Common;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;

namespace AstroX.Application.Documents.Contracts;

public sealed record DocumentListQuery(
    DocumentFolderCategory? FolderCategory = null,
    string? EntityType = null,
    Guid? EntityId = null,
    string? Search = null,
    int Page = 1,
    int PageSize = 50);

public sealed record DocumentDto(
    Guid Id,
    string FileName,
    string OriginalFileName,
    string MimeType,
    long FileSizeBytes,
    string FolderCategory,
    string? EntityType,
    Guid? EntityId,
    string? Description,
    int Version,
    Guid UploadedByEmployeeId,
    string UploadedByEmployeeName,
    bool IsPreviewable,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record UploadDocumentInput(
    Stream ContentStream,
    string OriginalFileName,
    string ContentType,
    long FileSizeBytes,
    DocumentFolderCategory FolderCategory,
    string? EntityType,
    Guid? EntityId,
    string? Description);

public sealed record RenameDocumentRequest(
    string FileName,
    string? Description);

public sealed record DocumentStreamResult(
    Stream Stream,
    string MimeType,
    string FileName,
    long? FileSizeBytes);

public sealed record GoogleDriveUploadResult(
    string FileId,
    string FolderId,
    string? WebViewLink);

public interface IGoogleDriveClient
{
    Task<Result<GoogleDriveUploadResult>> UploadAsync(
        Stream contentStream,
        string fileName,
        string mimeType,
        DocumentFolderCategory folderCategory,
        string? entityType,
        Guid? entityId,
        CancellationToken cancellationToken);

    Task<Result<DocumentStreamResult>> DownloadAsync(
        string googleDriveFileId,
        string fallbackMimeType,
        string fileName,
        CancellationToken cancellationToken);

    Task<Result> RenameAsync(
        string googleDriveFileId,
        string newFileName,
        CancellationToken cancellationToken);

    Task<Result> DeleteAsync(
        string googleDriveFileId,
        CancellationToken cancellationToken);
}

public interface IDocumentRepository
{
    Task<PagedResult<DocumentDto>> SearchAsync(
        DocumentListQuery query,
        bool canViewCompany,
        Guid? employeeId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<DocumentDto>> GetUploadHistoryAsync(
        bool canViewCompany,
        Guid? employeeId,
        int limit,
        CancellationToken cancellationToken);

    Task<Document?> GetByIdAsync(Guid documentId, CancellationToken cancellationToken);
    Task<DocumentDto?> GetDtoByIdAsync(Guid documentId, CancellationToken cancellationToken);
    Task<int> GetNextVersionNumberAsync(
        DocumentFolderCategory category,
        string originalFileName,
        string? entityType,
        Guid? entityId,
        CancellationToken cancellationToken);

    Task<bool> CanEmployeeAccessDocumentAsync(
        Document document,
        Guid employeeId,
        CancellationToken cancellationToken);

    Task<bool> TargetEntityExistsAsync(string entityType, Guid entityId, CancellationToken cancellationToken);
    Task AddAsync(Document document, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IDocumentService
{
    Task<Result<PagedResult<DocumentDto>>> ListAsync(DocumentListQuery query, CancellationToken cancellationToken);
    Task<Result<IReadOnlyList<DocumentDto>>> GetHistoryAsync(int limit, CancellationToken cancellationToken);
    Task<Result<DocumentDto>> GetByIdAsync(Guid documentId, CancellationToken cancellationToken);
    Task<Result<DocumentDto>> UploadAsync(UploadDocumentInput input, CancellationToken cancellationToken);
    Task<Result<DocumentStreamResult>> DownloadAsync(Guid documentId, bool inlinePreview, CancellationToken cancellationToken);
    Task<Result<DocumentDto>> RenameAsync(Guid documentId, RenameDocumentRequest request, CancellationToken cancellationToken);
    Task<Result> DeleteAsync(Guid documentId, CancellationToken cancellationToken);
}
