using System.Text;
using AstroX.Application.Common;
using AstroX.Application.Common.Options;
using AstroX.Application.Documents.Contracts;
using AstroX.Domain.Enums;
using Google.Apis.Auth.OAuth2;
using Google.Apis.Auth.OAuth2.Flows;
using Google.Apis.Auth.OAuth2.Responses;
using Google.Apis.Drive.v3;
using Google.Apis.Services;
using Google.Apis.Upload;
using Microsoft.Extensions.Options;
using DriveFile = Google.Apis.Drive.v3.Data.File;

namespace AstroX.Infrastructure.Storage;

public sealed class GoogleDriveClient(
    IOptions<GoogleDriveOptions> driveOptionsAccessor,
    IOptions<GoogleAuthOptions> authOptionsAccessor) : IGoogleDriveClient
{
    private readonly GoogleDriveOptions _driveOptions = driveOptionsAccessor.Value;
    private readonly GoogleAuthOptions _authOptions = authOptionsAccessor.Value;

    public async Task<Result<GoogleDriveUploadResult>> UploadAsync(
        Stream contentStream,
        string fileName,
        string mimeType,
        DocumentFolderCategory folderCategory,
        string? entityType,
        Guid? entityId,
        CancellationToken cancellationToken)
    {
        var serviceResult = await CreateDriveServiceAsync(cancellationToken);
        if (!serviceResult.IsSuccess)
            return Result<GoogleDriveUploadResult>.Failure(serviceResult.Error!);

        var drive = serviceResult.Value!;
        var targetFolderId = await EnsureFolderHierarchyAsync(
            drive,
            folderCategory,
            entityType,
            entityId,
            cancellationToken);

        var metadata = new DriveFile
        {
            Name = fileName,
            Parents = [targetFolderId]
        };

        var uploadRequest = drive.Files.Create(metadata, contentStream, mimeType);
        uploadRequest.SupportsAllDrives = true;
        uploadRequest.Fields = "id, parents, webViewLink";

        var progress = await uploadRequest.UploadAsync(cancellationToken);
        if (progress.Status != UploadStatus.Completed || uploadRequest.ResponseBody is null)
        {
            return Result<GoogleDriveUploadResult>.Failure(
                "google_drive.upload_failed",
                progress.Exception?.Message ?? "Failed to upload file to Google Drive.",
                502);
        }

        return Result<GoogleDriveUploadResult>.Success(new GoogleDriveUploadResult(
            uploadRequest.ResponseBody.Id,
            targetFolderId,
            uploadRequest.ResponseBody.WebViewLink));
    }

    public async Task<Result<DocumentStreamResult>> DownloadAsync(
        string googleDriveFileId,
        string fallbackMimeType,
        string fileName,
        CancellationToken cancellationToken)
    {
        var serviceResult = await CreateDriveServiceAsync(cancellationToken);
        if (!serviceResult.IsSuccess)
            return Result<DocumentStreamResult>.Failure(serviceResult.Error!);

        var drive = serviceResult.Value!;
        var getReq = drive.Files.Get(googleDriveFileId);
        getReq.SupportsAllDrives = true;
        getReq.Fields = "id, name, mimeType, size";
        var fileMeta = await getReq.ExecuteAsync(cancellationToken);

        var memoryStream = new MemoryStream();
        await getReq.DownloadAsync(memoryStream, cancellationToken);
        memoryStream.Position = 0;

        return Result<DocumentStreamResult>.Success(new DocumentStreamResult(
            memoryStream,
            string.IsNullOrWhiteSpace(fileMeta.MimeType) ? fallbackMimeType : fileMeta.MimeType,
            string.IsNullOrWhiteSpace(fileMeta.Name) ? fileName : fileMeta.Name,
            fileMeta.Size));
    }

    public async Task<Result> RenameAsync(
        string googleDriveFileId,
        string newFileName,
        CancellationToken cancellationToken)
    {
        var serviceResult = await CreateDriveServiceAsync(cancellationToken);
        if (!serviceResult.IsSuccess)
            return Result.Failure(serviceResult.Error!);

        var drive = serviceResult.Value!;
        var update = drive.Files.Update(new DriveFile { Name = newFileName }, googleDriveFileId);
        update.SupportsAllDrives = true;
        await update.ExecuteAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> DeleteAsync(
        string googleDriveFileId,
        CancellationToken cancellationToken)
    {
        var serviceResult = await CreateDriveServiceAsync(cancellationToken);
        if (!serviceResult.IsSuccess)
            return Result.Failure(serviceResult.Error!);

        var drive = serviceResult.Value!;
        var deleteReq = drive.Files.Delete(googleDriveFileId);
        deleteReq.SupportsAllDrives = true;
        await deleteReq.ExecuteAsync(cancellationToken);
        return Result.Success();
    }

    private async Task<Result<DriveService>> CreateDriveServiceAsync(CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(_driveOptions.ServiceAccountJsonPath) &&
            File.Exists(_driveOptions.ServiceAccountJsonPath))
        {
            await using var stream = File.OpenRead(_driveOptions.ServiceAccountJsonPath);
            var credential = CredentialFactory.FromStream<ServiceAccountCredential>(stream)
                .ToGoogleCredential()
                .CreateScoped(DriveService.Scope.Drive);

            return Result<DriveService>.Success(new DriveService(new BaseClientService.Initializer
            {
                HttpClientInitializer = credential,
                ApplicationName = _driveOptions.ApplicationName
            }));
        }

        if (!IsPlaceholder(_driveOptions.RefreshToken) &&
            !IsPlaceholder(_authOptions.WebClientId) &&
            !IsPlaceholder(_authOptions.ClientSecret))
        {
            var flow = new GoogleAuthorizationCodeFlow(new GoogleAuthorizationCodeFlow.Initializer
            {
                ClientSecrets = new ClientSecrets
                {
                    ClientId = _authOptions.WebClientId,
                    ClientSecret = _authOptions.ClientSecret
                },
                Scopes = [DriveService.Scope.Drive]
            });

            var userCredential = new UserCredential(
                flow,
                "astrox-company-drive",
                new TokenResponse { RefreshToken = _driveOptions.RefreshToken });

            await userCredential.RefreshTokenAsync(cancellationToken);

            return Result<DriveService>.Success(new DriveService(new BaseClientService.Initializer
            {
                HttpClientInitializer = userCredential,
                ApplicationName = _driveOptions.ApplicationName
            }));
        }

        return Result<DriveService>.Failure(
            "google_drive.not_configured",
            "Google Drive API is not configured on the server. Configure ServiceAccountJsonPath or OAuth RefreshToken credentials.",
            503);
    }

    private async Task<string> EnsureFolderHierarchyAsync(
        DriveService drive,
        DocumentFolderCategory category,
        string? entityType,
        Guid? entityId,
        CancellationToken cancellationToken)
    {
        var parentId = !IsPlaceholder(_driveOptions.RootFolderId)
            ? _driveOptions.RootFolderId
            : !string.IsNullOrWhiteSpace(_driveOptions.SharedDriveId)
                ? _driveOptions.SharedDriveId!
                : "root";

        var categoryFolderId = await FindOrCreateFolderAsync(
            drive,
            category.ToString(),
            parentId,
            cancellationToken);

        if (!string.IsNullOrWhiteSpace(entityType) && entityId.HasValue)
        {
            return await FindOrCreateFolderAsync(
                drive,
                $"{entityType}_{entityId.Value:N}",
                categoryFolderId,
                cancellationToken);
        }

        return categoryFolderId;
    }

    private async Task<string> FindOrCreateFolderAsync(
        DriveService drive,
        string folderName,
        string parentId,
        CancellationToken cancellationToken)
    {
        var escapedName = folderName.Replace("'", "\\'");
        var listReq = drive.Files.List();
        listReq.Q = $"mimeType = 'application/vnd.google-apps.folder' and name = '{escapedName}' and '{parentId}' in parents and trashed = false";
        listReq.SupportsAllDrives = true;
        listReq.IncludeItemsFromAllDrives = true;
        if (!string.IsNullOrWhiteSpace(_driveOptions.SharedDriveId))
        {
            listReq.DriveId = _driveOptions.SharedDriveId;
            listReq.Corpora = "drive";
        }
        listReq.Fields = "files(id, name)";

        var existing = await listReq.ExecuteAsync(cancellationToken);
        var match = existing.Files?.FirstOrDefault();
        if (match is not null)
            return match.Id;

        var createFolder = new DriveFile
        {
            Name = folderName,
            MimeType = "application/vnd.google-apps.folder",
            Parents = [parentId]
        };

        var createReq = drive.Files.Create(createFolder);
        createReq.SupportsAllDrives = true;
        createReq.Fields = "id";
        var created = await createReq.ExecuteAsync(cancellationToken);
        return created.Id;
    }

    private static bool IsPlaceholder(string? value) =>
        string.IsNullOrWhiteSpace(value) ||
        value.StartsWith("REPLACE_", StringComparison.OrdinalIgnoreCase);
}
