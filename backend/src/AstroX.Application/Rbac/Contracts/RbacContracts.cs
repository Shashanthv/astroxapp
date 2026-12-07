namespace AstroX.Application.Rbac.Contracts;

public sealed record PermissionDto(
    Guid Id,
    string Code,
    string Module,
    string Name,
    string Description);

public sealed record RoleDto(
    Guid Id,
    string Name,
    string Description,
    bool IsSystemRole,
    IReadOnlyCollection<string> PermissionCodes);

public sealed record UpdateRolePermissionsRequest(
    IReadOnlyCollection<string> PermissionCodes);

public sealed record PermissionOverrideDto(
    string PermissionCode,
    bool IsGranted);

public sealed record UserEffectivePermissionsDto(
    Guid UserId,
    string Email,
    IReadOnlyCollection<string> Roles,
    IReadOnlyCollection<string> RolePermissions,
    IReadOnlyCollection<PermissionOverrideDto> UserOverrides,
    IReadOnlyCollection<string> EffectivePermissions);

public sealed record UpdateUserPermissionsRequest(
    IReadOnlyCollection<PermissionOverrideDto> Overrides);

public interface IRbacService
{
    Task<Common.Result<IReadOnlyList<PermissionDto>>> GetAllPermissionsAsync(CancellationToken cancellationToken);
    Task<Common.Result<IReadOnlyList<RoleDto>>> GetAllRolesAsync(CancellationToken cancellationToken);
    Task<Common.Result<RoleDto>> UpdateRolePermissionsAsync(Guid roleId, UpdateRolePermissionsRequest request, CancellationToken cancellationToken);
    Task<Common.Result<UserEffectivePermissionsDto>> GetUserEffectivePermissionsAsync(Guid userId, CancellationToken cancellationToken);
    Task<Common.Result<UserEffectivePermissionsDto>> UpdateUserPermissionsAsync(Guid userId, UpdateUserPermissionsRequest request, CancellationToken cancellationToken);
}
