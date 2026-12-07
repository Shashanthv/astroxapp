using AstroX.Api.Security;
using AstroX.Application.Rbac.Contracts;
using AstroX.Domain.Security;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/rbac")]
[RequirePermission(PermissionCodes.RolesManage)]
public sealed class RbacController(IRbacService rbacService) : ApiControllerBase
{
    [HttpGet("permissions")]
    [ProducesResponseType(typeof(IReadOnlyList<PermissionDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPermissions(CancellationToken cancellationToken) =>
        ToActionResult(await rbacService.GetAllPermissionsAsync(cancellationToken));

    [HttpGet("roles")]
    [ProducesResponseType(typeof(IReadOnlyList<RoleDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetRoles(CancellationToken cancellationToken) =>
        ToActionResult(await rbacService.GetAllRolesAsync(cancellationToken));

    [HttpPut("roles/{roleId:guid}/permissions")]
    [ProducesResponseType(typeof(RoleDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateRolePermissions(
        Guid roleId,
        [FromBody] UpdateRolePermissionsRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await rbacService.UpdateRolePermissionsAsync(roleId, request, cancellationToken));

    [HttpGet("users/{userId:guid}/permissions")]
    [ProducesResponseType(typeof(UserEffectivePermissionsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetUserPermissions(Guid userId, CancellationToken cancellationToken) =>
        ToActionResult(await rbacService.GetUserEffectivePermissionsAsync(userId, cancellationToken));

    [HttpPut("users/{userId:guid}/permissions")]
    [ProducesResponseType(typeof(UserEffectivePermissionsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateUserPermissions(
        Guid userId,
        [FromBody] UpdateUserPermissionsRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await rbacService.UpdateUserPermissionsAsync(userId, request, cancellationToken));
}
