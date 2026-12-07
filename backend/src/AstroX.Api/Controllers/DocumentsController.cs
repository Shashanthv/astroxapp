using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Documents.Contracts;
using AstroX.Application.Documents.Services;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/documents")]
[Authorize]
public sealed class DocumentsController(IDocumentService documentService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<DocumentDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] DocumentFolderCategory? folderCategory = null,
        [FromQuery] string? entityType = null,
        [FromQuery] Guid? entityId = null,
        [FromQuery] string? search = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await documentService.ListAsync(
            new DocumentListQuery(folderCategory, entityType, entityId, search, page, pageSize),
            cancellationToken));

    [HttpGet("history")]
    [ProducesResponseType(typeof(IReadOnlyList<DocumentDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetHistory(
        [FromQuery] int limit = 50,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await documentService.GetHistoryAsync(limit, cancellationToken));

    [HttpGet("{documentId:guid}")]
    [ProducesResponseType(typeof(DocumentDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid documentId, CancellationToken cancellationToken) =>
        ToActionResult(await documentService.GetByIdAsync(documentId, cancellationToken));

    [HttpPost("upload")]
    [RequirePermission(PermissionCodes.DocumentsUpload)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(DocumentService.MaxFileSizeBytes + 1024 * 1024)]
    [ProducesResponseType(typeof(DocumentDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Upload(
        IFormFile file,
        [FromForm] DocumentFolderCategory folderCategory = DocumentFolderCategory.CompanyDocuments,
        [FromForm] string? entityType = null,
        [FromForm] Guid? entityId = null,
        [FromForm] string? description = null,
        CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length <= 0)
            return BadRequest(new { code = "documents.empty_file", message = "Uploaded file is required." });

        await using var stream = file.OpenReadStream();
        var result = await documentService.UploadAsync(
            new UploadDocumentInput(
                stream,
                file.FileName,
                file.ContentType,
                file.Length,
                folderCategory,
                entityType,
                entityId,
                description),
            cancellationToken);

        if (!result.IsSuccess) return ToActionResult(result);
        return CreatedAtAction(nameof(GetById), new { documentId = result.Value!.Id }, result.Value);
    }

    [HttpGet("{documentId:guid}/download")]
    public async Task<IActionResult> Download(Guid documentId, CancellationToken cancellationToken)
    {
        var result = await documentService.DownloadAsync(documentId, inlinePreview: false, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        var file = result.Value!;
        return File(file.Stream, file.MimeType, file.FileName, enableRangeProcessing: true);
    }

    [HttpGet("{documentId:guid}/preview")]
    public async Task<IActionResult> Preview(Guid documentId, CancellationToken cancellationToken)
    {
        var result = await documentService.DownloadAsync(documentId, inlinePreview: true, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        var file = result.Value!;
        return File(file.Stream, file.MimeType, enableRangeProcessing: true);
    }

    [HttpPatch("{documentId:guid}/rename")]
    [RequirePermission(PermissionCodes.DocumentsManage)]
    [ProducesResponseType(typeof(DocumentDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Rename(
        Guid documentId,
        [FromBody] RenameDocumentRequest request,
        [FromServices] IValidator<RenameDocumentRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await documentService.RenameAsync(documentId, request, cancellationToken));
    }

    [HttpDelete("{documentId:guid}")]
    [RequirePermission(PermissionCodes.DocumentsManage)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid documentId, CancellationToken cancellationToken)
    {
        var result = await documentService.DeleteAsync(documentId, cancellationToken);
        return result.IsSuccess ? NoContent() : ToActionResult(result);
    }
}
