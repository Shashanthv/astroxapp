using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Leads.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/leads")]
[Authorize]
public sealed class LeadsController(ILeadService leadService) : ApiControllerBase
{
    [HttpGet("sources")]
    [ProducesResponseType(typeof(IReadOnlyList<LeadSourceDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSources(CancellationToken cancellationToken) =>
        ToActionResult(await leadService.GetLeadSourcesAsync(cancellationToken));

    [HttpGet("check-duplicates")]
    [RequirePermission(PermissionCodes.LeadsCreate)]
    [ProducesResponseType(typeof(IReadOnlyList<DuplicateLeadMatchDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> CheckDuplicates(
        [FromQuery] string? phoneNumber = null,
        [FromQuery] string? whatsAppNumber = null,
        [FromQuery] string? email = null,
        [FromQuery] string? businessName = null,
        [FromQuery] Guid? excludeLeadId = null,
        CancellationToken cancellationToken = default)
    {
        return ToActionResult(await leadService.CheckDuplicatesAsync(
            phoneNumber,
            whatsAppNumber,
            email,
            businessName,
            excludeLeadId,
            cancellationToken));
    }

    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<LeadSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search = null,
        [FromQuery] LeadStatus? status = null,
        [FromQuery] LeadPriority? priority = null,
        [FromQuery] Guid? leadSourceId = null,
        [FromQuery] Guid? assignedEmployeeId = null,
        [FromQuery] string sortBy = "newest",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        return ToActionResult(await leadService.ListAsync(
            new LeadListQuery(search, status, priority, leadSourceId, assignedEmployeeId, sortBy, page, pageSize),
            cancellationToken));
    }

    [HttpGet("{leadId:guid}")]
    [ProducesResponseType(typeof(LeadDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid leadId, CancellationToken cancellationToken) =>
        ToActionResult(await leadService.GetByIdAsync(leadId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.LeadsCreate)]
    [ProducesResponseType(typeof(LeadDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] CreateLeadRequest request,
        [FromServices] IValidator<CreateLeadRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await leadService.CreateAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { leadId = result.Value!.Id }, result.Value);
    }

    [HttpPut("{leadId:guid}")]
    [ProducesResponseType(typeof(LeadDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        Guid leadId,
        [FromBody] UpdateLeadRequest request,
        [FromServices] IValidator<UpdateLeadRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await leadService.UpdateAsync(leadId, request, cancellationToken));
    }

    [HttpPatch("{leadId:guid}/status")]
    [ProducesResponseType(typeof(LeadDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> ChangeStatus(
        Guid leadId,
        [FromBody] ChangeLeadStatusRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await leadService.ChangeStatusAsync(leadId, request, cancellationToken));

    [HttpPost("{leadId:guid}/transfer")]
    [RequirePermission(PermissionCodes.LeadsAssign)]
    [ProducesResponseType(typeof(LeadDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Transfer(
        Guid leadId,
        [FromBody] TransferLeadRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await leadService.TransferAsync(leadId, request, cancellationToken));

    [HttpPost("{leadId:guid}/follow-up")]
    [ProducesResponseType(typeof(LeadDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> AddFollowUp(
        Guid leadId,
        [FromBody] AddLeadFollowUpRequest request,
        [FromServices] IValidator<AddLeadFollowUpRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await leadService.AddFollowUpAsync(leadId, request, cancellationToken));
    }

    [HttpPost("{leadId:guid}/convert")]
    [RequirePermission(PermissionCodes.LeadsConvert)]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    public async Task<IActionResult> Convert(
        Guid leadId,
        [FromBody] ConvertLeadToClientRequest request,
        CancellationToken cancellationToken)
    {
        var result = await leadService.ConvertToClientAsync(leadId, request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return Ok(new { clientId = result.Value });
    }

    [HttpDelete("{leadId:guid}")]
    [RequirePermission(PermissionCodes.LeadsDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid leadId, CancellationToken cancellationToken) =>
        ToActionResult(await leadService.DeleteAsync(leadId, cancellationToken));
}
