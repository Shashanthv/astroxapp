using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Quotations.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/quotations")]
[Authorize]
public sealed class QuotationsController(IQuotationService quotationService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<QuotationSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search = null,
        [FromQuery] QuotationStatus? status = null,
        [FromQuery] Guid? clientId = null,
        [FromQuery] Guid? leadId = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await quotationService.ListAsync(
            new QuotationListQuery(search, status, clientId, leadId, page, pageSize),
            cancellationToken));

    [HttpGet("{quotationId:guid}")]
    [ProducesResponseType(typeof(QuotationDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid quotationId, CancellationToken cancellationToken) =>
        ToActionResult(await quotationService.GetByIdAsync(quotationId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.QuotationsCreate)]
    [ProducesResponseType(typeof(QuotationDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] SaveQuotationRequest request,
        [FromServices] IValidator<SaveQuotationRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await quotationService.CreateAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { quotationId = result.Value!.Id }, result.Value);
    }

    [HttpPut("{quotationId:guid}")]
    [RequirePermission(PermissionCodes.QuotationsUpdate)]
    [ProducesResponseType(typeof(QuotationDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        Guid quotationId,
        [FromBody] SaveQuotationRequest request,
        [FromServices] IValidator<SaveQuotationRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await quotationService.UpdateAsync(quotationId, request, cancellationToken));
    }

    [HttpPost("{quotationId:guid}/duplicate")]
    [RequirePermission(PermissionCodes.QuotationsCreate)]
    [ProducesResponseType(typeof(QuotationDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Duplicate(Guid quotationId, CancellationToken cancellationToken)
    {
        var result = await quotationService.DuplicateAsync(quotationId, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { quotationId = result.Value!.Id }, result.Value);
    }

    [HttpPatch("{quotationId:guid}/status")]
    [RequirePermission(PermissionCodes.QuotationsUpdate)]
    [ProducesResponseType(typeof(QuotationDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> ChangeStatus(
        Guid quotationId,
        [FromBody] ChangeQuotationStatusRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await quotationService.ChangeStatusAsync(quotationId, request.Status, cancellationToken));

    [HttpGet("{quotationId:guid}/pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    public async Task<IActionResult> DownloadPdf(Guid quotationId, CancellationToken cancellationToken)
    {
        var result = await quotationService.GeneratePdfAsync(quotationId, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        var pdf = result.Value!;
        return File(pdf.Bytes, pdf.ContentType, pdf.FileName);
    }

    [HttpDelete("{quotationId:guid}")]
    [RequirePermission(PermissionCodes.QuotationsUpdate)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid quotationId, CancellationToken cancellationToken) =>
        ToActionResult(await quotationService.DeleteAsync(quotationId, cancellationToken));
}
