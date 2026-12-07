using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Rbac.Contracts;
using AstroX.Domain.Security;

namespace AstroX.Application.Rbac.Services;

public sealed class RbacService(
    IRbacRepository rbacRepository,
    IPermissionCacheService permissionCacheService,
    ICurrentUserService currentUserService,
    IAuditLogger auditLogger) : IRbacService
{
    public async Task<Result<IReadOnlyList<PermissionDto>>> GetAllPermissionsAsync(CancellationToken cancellationToken)
    {
        var permissions = await rbacRepository.GetAllPermissionsAsync(cancellationToken);
        var dtos = permissions
            .OrderBy(p => p.Module)
            .ThenBy(p => p.Code)
            .Select(p => new PermissionDto(p.Id, p.Code, p.Module, p.Name, p.Description))
            .ToList();

        return Result<IReadOnlyList<PermissionDto>>.Success(dtos);
    }

    public async Task<Result<IReadOnlyList<RoleDto>>> GetAllRolesAsync(CancellationToken cancellationToken)
    {
        var roles = await rbacRepository.GetAllRolesWithPermissionsAsync(cancellationToken);
        var dtos = roles
            .OrderBy(r => r.Name)
            .Select(r => new RoleDto(
                r.Id,
                r.Name,
                r.Description,
                r.IsSystemRole,
                r.RolePermissions.Select(rp => rp.Permission.Code).OrderBy(c => c).ToArray()))
            .ToList();

        return Result<IReadOnlyList<RoleDto>>.Success(dtos);
    }

    public async Task<Result<RoleDto>> UpdateRolePermissionsAsync(
        Guid roleId,
        UpdateRolePermissionsRequest request,
        CancellationToken cancellationToken)
    {
        var actorUserId = currentUserService.UserId;
        if (!actorUserId.HasValue)
            return Result<RoleDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var role = await rbacRepository.GetRoleByIdWithPermissionsAsync(roleId, cancellationToken);
        if (role is null)
            return Result<RoleDto>.Failure("rbac.role_not_found", "Role not found.", 404);

        if (string.Equals(role.Name, RoleNames.Admin, StringComparison.OrdinalIgnoreCase))
            return Result<RoleDto>.Failure("rbac.admin_role_locked", "Admin system role retains full permissions and cannot be restricted.", 400);

        var allPermissions = await rbacRepository.GetAllPermissionsAsync(cancellationToken);
        var byCode = allPermissions.ToDictionary(p => p.Code, StringComparer.OrdinalIgnoreCase);

        var missing = request.PermissionCodes.Where(c => !byCode.ContainsKey(c)).Distinct().ToArray();
        if (missing.Length > 0)
            return Result<RoleDto>.Failure("rbac.invalid_permission", $"Unknown permission codes: {string.Join(", ", missing)}", 400);

        var permissionIds = request.PermissionCodes
            .Select(c => byCode[c].Id)
            .Distinct()
            .ToArray();

        await rbacRepository.ReplaceRolePermissionsAsync(roleId, permissionIds, actorUserId.Value, cancellationToken);
        await rbacRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.InvalidateAllUsersInRoleAsync(roleId, cancellationToken);

        await auditLogger.LogAsync(
            "Rbac.RolePermissionsUpdated",
            "Role",
            role.Id,
            $"Updated permissions for role '{role.Name}' ({permissionIds.Length} permissions).",
            metadata: new { role.Name, PermissionCodes = request.PermissionCodes },
            userId: actorUserId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        var updated = await rbacRepository.GetRoleByIdWithPermissionsAsync(roleId, cancellationToken);
        return Result<RoleDto>.Success(new RoleDto(
            updated!.Id,
            updated.Name,
            updated.Description,
            updated.IsSystemRole,
            updated.RolePermissions.Select(rp => rp.Permission.Code).OrderBy(c => c).ToArray()));
    }

    public async Task<Result<UserEffectivePermissionsDto>> GetUserEffectivePermissionsAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var user = await rbacRepository.GetUserWithPermissionsAsync(userId, cancellationToken);
        if (user is null)
            return Result<UserEffectivePermissionsDto>.Failure("rbac.user_not_found", "User not found.", 404);

        var roles = user.UserRoles.Select(ur => ur.Role.Name).Distinct().OrderBy(n => n).ToArray();
        var rolePermissions = user.UserRoles
            .SelectMany(ur => ur.Role.RolePermissions)
            .Select(rp => rp.Permission.Code)
            .Distinct()
            .OrderBy(c => c)
            .ToArray();

        var overrides = user.UserPermissions
            .Select(up => new PermissionOverrideDto(up.Permission.Code, up.IsGranted))
            .OrderBy(o => o.PermissionCode)
            .ToArray();

        var effective = (await rbacRepository.ComputeEffectivePermissionsAsync(userId, cancellationToken))
            .OrderBy(c => c)
            .ToArray();

        return Result<UserEffectivePermissionsDto>.Success(new UserEffectivePermissionsDto(
            user.Id,
            user.Email,
            roles,
            rolePermissions,
            overrides,
            effective));
    }

    public async Task<Result<UserEffectivePermissionsDto>> UpdateUserPermissionsAsync(
        Guid userId,
        UpdateUserPermissionsRequest request,
        CancellationToken cancellationToken)
    {
        var actorUserId = currentUserService.UserId;
        if (!actorUserId.HasValue)
            return Result<UserEffectivePermissionsDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var user = await rbacRepository.GetUserWithPermissionsAsync(userId, cancellationToken);
        if (user is null)
            return Result<UserEffectivePermissionsDto>.Failure("rbac.user_not_found", "User not found.", 404);

        var allPermissions = await rbacRepository.GetAllPermissionsAsync(cancellationToken);
        var byCode = allPermissions.ToDictionary(p => p.Code, StringComparer.OrdinalIgnoreCase);

        var missing = request.Overrides.Select(o => o.PermissionCode).Where(c => !byCode.ContainsKey(c)).Distinct().ToArray();
        if (missing.Length > 0)
            return Result<UserEffectivePermissionsDto>.Failure("rbac.invalid_permission", $"Unknown permission codes: {string.Join(", ", missing)}", 400);

        var mapped = request.Overrides
            .GroupBy(o => o.PermissionCode, StringComparer.OrdinalIgnoreCase)
            .Select(g => g.Last())
            .Select(o => (byCode[o.PermissionCode].Id, o.IsGranted))
            .ToArray();

        await rbacRepository.ReplaceUserPermissionsAsync(userId, mapped, actorUserId.Value, cancellationToken);
        await rbacRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.InvalidateUserAsync(userId, cancellationToken);

        await auditLogger.LogAsync(
            "Rbac.UserPermissionsUpdated",
            "User",
            userId,
            $"Updated custom permission overrides for '{user.Email}'.",
            metadata: new { Overrides = request.Overrides },
            userId: actorUserId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        return await GetUserEffectivePermissionsAsync(userId, cancellationToken);
    }
}
