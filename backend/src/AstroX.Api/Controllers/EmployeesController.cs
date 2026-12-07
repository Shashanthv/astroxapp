using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Employees.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/employees")]
[Authorize]
public sealed class EmployeesController(IEmployeeService employeeService) : ApiControllerBase
{
    [HttpGet]
    [RequirePermission(PermissionCodes.EmployeesView)]
    [ProducesResponseType(typeof(PagedResult<EmployeeSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search = null,
        [FromQuery] EmployeeStatus? status = null,
        [FromQuery] string? department = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        return ToActionResult(await employeeService.ListAsync(
            new EmployeeListQuery(search, status, department, page, pageSize),
            cancellationToken));
    }

    [HttpGet("{employeeId:guid}")]
    [RequirePermission(PermissionCodes.EmployeesView)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetById(Guid employeeId, CancellationToken cancellationToken) =>
        ToActionResult(await employeeService.GetByIdAsync(employeeId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.EmployeesManage)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] CreateEmployeeRequest request,
        [FromServices] IValidator<CreateEmployeeRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await employeeService.CreateAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { employeeId = result.Value!.Id }, result.Value);
    }

    [HttpPut("{employeeId:guid}")]
    [RequirePermission(PermissionCodes.EmployeesManage)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        Guid employeeId,
        [FromBody] UpdateEmployeeRequest request,
        [FromServices] IValidator<UpdateEmployeeRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await employeeService.UpdateAsync(employeeId, request, cancellationToken));
    }

    [HttpPatch("{employeeId:guid}/status")]
    [RequirePermission(PermissionCodes.EmployeesManage)]
    [ProducesResponseType(typeof(EmployeeDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> ChangeStatus(
        Guid employeeId,
        [FromBody] ChangeEmployeeStatusRequest request,
        CancellationToken cancellationToken)
    {
        return ToActionResult(await employeeService.ChangeStatusAsync(employeeId, request, cancellationToken));
    }

    [HttpPost("{employeeId:guid}/reset-access")]
    [RequirePermission(PermissionCodes.EmployeesManage)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ResetAccess(
        Guid employeeId,
        [FromBody] ResetEmployeeAccessRequest request,
        [FromServices] IValidator<ResetEmployeeAccessRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await employeeService.ResetAccessAsync(employeeId, request, cancellationToken));
    }

    [HttpGet("{employeeId:guid}/activity")]
    [ProducesResponseType(typeof(EmployeeActivityDashboardDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetActivityDashboard(Guid employeeId, CancellationToken cancellationToken) =>
        ToActionResult(await employeeService.GetActivityDashboardAsync(employeeId, cancellationToken));
}
