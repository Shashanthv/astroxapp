using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Invoices.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using AstroX.Infrastructure.Persistence;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Api.Controllers;

[Route("api/v1/invoices")]
[Authorize]
public sealed class InvoicesController(
    IInvoiceService invoiceService,
    AstroXDbContext db,
    ICurrentUserService currentUserService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<InvoiceSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search = null,
        [FromQuery] InvoiceStatus? status = null,
        [FromQuery] Guid? clientId = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await invoiceService.ListAsync(
            new InvoiceListQuery(search, status, clientId, page, pageSize),
            cancellationToken));

    [HttpGet("{invoiceId:guid}")]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid invoiceId, CancellationToken cancellationToken) =>
        ToActionResult(await invoiceService.GetByIdAsync(invoiceId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.InvoicesCreate)]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateDraft(
        [FromBody] SaveInvoiceRequest request,
        [FromServices] IValidator<SaveInvoiceRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await invoiceService.CreateDraftAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { invoiceId = result.Value!.Id }, result.Value);
    }

    [HttpPost("from-quotation/{quotationId:guid}")]
    [RequirePermission(PermissionCodes.InvoicesCreate)]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> CreateFromQuotation(Guid quotationId, CancellationToken cancellationToken)
    {
        var result = await invoiceService.CreateDraftFromQuotationAsync(quotationId, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { invoiceId = result.Value!.Id }, result.Value);
    }

    [HttpPut("{invoiceId:guid}")]
    [RequirePermission(PermissionCodes.InvoicesCreate)]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateDraft(
        Guid invoiceId,
        [FromBody] SaveInvoiceRequest request,
        [FromServices] IValidator<SaveInvoiceRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await invoiceService.UpdateDraftAsync(invoiceId, request, cancellationToken));
    }

    [HttpPost("{invoiceId:guid}/issue")]
    [RequirePermission(PermissionCodes.InvoicesIssue)]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Issue(Guid invoiceId, CancellationToken cancellationToken) =>
        ToActionResult(await invoiceService.IssueAsync(invoiceId, cancellationToken));

    [HttpPost("{invoiceId:guid}/payments")]
    [RequirePermission(PermissionCodes.PaymentsRecord)]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> RecordPayment(
        Guid invoiceId,
        [FromBody] RecordPaymentRequest request,
        [FromServices] IValidator<RecordPaymentRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await invoiceService.RecordPaymentAsync(invoiceId, request, cancellationToken));
    }

    [HttpPost("{invoiceId:guid}/cancel")]
    [RequirePermission(PermissionCodes.InvoicesCancel)]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Cancel(
        Guid invoiceId,
        [FromBody] CancelInvoiceRequest request,
        [FromServices] IValidator<CancelInvoiceRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await invoiceService.CancelAsync(invoiceId, request, cancellationToken));
    }

    [HttpPost("{invoiceId:guid}/supersede")]
    [RequirePermission(PermissionCodes.InvoicesCancel)]
    [ProducesResponseType(typeof(InvoiceDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Supersede(
        Guid invoiceId,
        [FromBody] SupersedeInvoiceRequest request,
        [FromServices] IValidator<SupersedeInvoiceRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await invoiceService.SupersedeAsync(invoiceId, request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { invoiceId = result.Value!.Id }, result.Value);
    }

    [HttpDelete("{invoiceId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid invoiceId, CancellationToken cancellationToken)
    {
        if (!currentUserService.Roles.Contains("Admin", StringComparer.OrdinalIgnoreCase))
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails { Title = "Forbidden", Detail = "Only administrators can delete invoices." });

        var invoice = await db.Invoices.FirstOrDefaultAsync(x => x.Id == invoiceId, cancellationToken);
        if (invoice is null) return NotFound();

        await db.Payments.Where(p => p.InvoiceId == invoiceId).ExecuteDeleteAsync(cancellationToken);
        await db.InvoiceItems.Where(i => i.InvoiceId == invoiceId).ExecuteDeleteAsync(cancellationToken);
        db.Invoices.Remove(invoice);
        await db.SaveChangesAsync(cancellationToken);

        return NoContent();
    }

    [HttpGet("{invoiceId:guid}/pdf")]
    [ProducesResponseType(typeof(FileContentResult), StatusCodes.Status200OK)]
    public async Task<IActionResult> DownloadPdf(Guid invoiceId, CancellationToken cancellationToken)
    {
        var result = await invoiceService.GeneratePdfAsync(invoiceId, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        var pdf = result.Value!;
        return File(pdf.Bytes, pdf.ContentType, pdf.FileName);
    }
}
