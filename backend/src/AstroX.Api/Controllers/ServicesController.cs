using AstroX.Api.Security;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Services.Contracts;
using AstroX.Domain.Security;
using AstroX.Infrastructure.Persistence;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Api.Controllers;

[Route("api/v1/services")]
[Authorize]
public sealed class ServicesController(
    IServiceCatalogueService serviceCatalogue,
    AstroXDbContext db,
    ICurrentUserService currentUserService) : ApiControllerBase
{
    [HttpGet]
    [RequirePermission(PermissionCodes.ServicesView)]
    [ProducesResponseType(typeof(IReadOnlyList<ServiceDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search = null,
        [FromQuery] string? category = null,
        [FromQuery] bool activeOnly = false,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await serviceCatalogue.ListAsync(search, category, activeOnly, cancellationToken));

    [HttpGet("{serviceId:guid}")]
    [RequirePermission(PermissionCodes.ServicesView)]
    [ProducesResponseType(typeof(ServiceDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid serviceId, CancellationToken cancellationToken) =>
        ToActionResult(await serviceCatalogue.GetByIdAsync(serviceId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.ServicesManage)]
    [ProducesResponseType(typeof(ServiceDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] SaveServiceRequest request,
        [FromServices] IValidator<SaveServiceRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await serviceCatalogue.CreateAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { serviceId = result.Value!.Id }, result.Value);
    }

    [HttpPut("{serviceId:guid}")]
    [RequirePermission(PermissionCodes.ServicesManage)]
    [ProducesResponseType(typeof(ServiceDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        Guid serviceId,
        [FromBody] SaveServiceRequest request,
        [FromServices] IValidator<SaveServiceRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await serviceCatalogue.UpdateAsync(serviceId, request, cancellationToken));
    }

    [HttpPatch("{serviceId:guid}/status")]
    [RequirePermission(PermissionCodes.ServicesManage)]
    [ProducesResponseType(typeof(ServiceDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> SetStatus(
        Guid serviceId,
        [FromQuery] bool isActive,
        CancellationToken cancellationToken) =>
        ToActionResult(await serviceCatalogue.SetActiveStatusAsync(serviceId, isActive, cancellationToken));

    [HttpDelete("{serviceId:guid}")]
    [RequirePermission(PermissionCodes.ServicesManage)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid serviceId, CancellationToken cancellationToken)
    {
        if (!currentUserService.Roles.Contains("Admin", StringComparer.OrdinalIgnoreCase))
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails { Title = "Forbidden", Detail = "Only administrators can delete services." });

        await db.LeadInterestedServices.Where(x => x.ServiceId == serviceId).ExecuteDeleteAsync(cancellationToken);
        await db.ClientServices.Where(x => x.ServiceId == serviceId).ExecuteDeleteAsync(cancellationToken);
        await db.QuotationItems.Where(x => x.ServiceId == serviceId)
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.ServiceId, (Guid?)null).SetProperty(i => i.ServicePackageId, (Guid?)null), cancellationToken);
        await db.InvoiceItems.Where(x => x.ServiceId == serviceId)
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.ServiceId, (Guid?)null), cancellationToken);
        await db.ServicePackages.Where(x => x.ServiceId == serviceId).ExecuteDeleteAsync(cancellationToken);
        await db.Services.Where(x => x.Id == serviceId).ExecuteDeleteAsync(cancellationToken);

        return NoContent();
    }

    [HttpDelete("all")]
    [RequirePermission(PermissionCodes.ServicesManage)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteAll(CancellationToken cancellationToken)
    {
        if (!currentUserService.Roles.Contains("Admin", StringComparer.OrdinalIgnoreCase))
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails { Title = "Forbidden", Detail = "Only administrators can remove all services." });

        await db.LeadInterestedServices.ExecuteDeleteAsync(cancellationToken);
        await db.ClientServices.ExecuteDeleteAsync(cancellationToken);
        await db.QuotationItems.Where(x => x.ServiceId != null || x.ServicePackageId != null)
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.ServiceId, (Guid?)null).SetProperty(i => i.ServicePackageId, (Guid?)null), cancellationToken);
        await db.InvoiceItems.Where(x => x.ServiceId != null)
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.ServiceId, (Guid?)null), cancellationToken);
        await db.ServicePackages.ExecuteDeleteAsync(cancellationToken);
        await db.Services.ExecuteDeleteAsync(cancellationToken);

        return NoContent();
    }
}
