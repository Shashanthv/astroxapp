using AstroX.Api.Security;
using AstroX.Application.Services.Contracts;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/services")]
[Authorize]
public sealed class ServicesController(IServiceCatalogueService serviceCatalogue) : ApiControllerBase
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
}
