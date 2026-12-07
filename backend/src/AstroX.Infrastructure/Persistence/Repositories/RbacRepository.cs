using AstroX.Application.Common.Interfaces;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Security;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class RbacRepository(AstroXDbContext db) : IRbacRepository
{
    public async Task<IReadOnlyList<Permission>> GetAllPermissionsAsync(CancellationToken cancellationToken) =>
        await db.Permissions.AsNoTracking().ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<Role>> GetAllRolesWithPermissionsAsync(CancellationToken cancellationToken) =>
        await db.Roles
            .AsNoTracking()
            .Include(r => r.RolePermissions)
            .ThenInclude(rp => rp.Permission)
            .ToListAsync(cancellationToken);

    public Task<Role?> GetRoleByIdWithPermissionsAsync(Guid roleId, CancellationToken cancellationToken) =>
        db.Roles
            .Include(r => r.RolePermissions)
            .ThenInclude(rp => rp.Permission)
            .FirstOrDefaultAsync(r => r.Id == roleId, cancellationToken);

    public Task<User?> GetUserWithPermissionsAsync(Guid userId, CancellationToken cancellationToken) =>
        db.Users
            .AsNoTracking()
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role).ThenInclude(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

    public async Task<IReadOnlySet<string>> ComputeEffectivePermissionsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await db.Users
            .AsNoTracking()
            .Include(u => u.UserRoles).ThenInclude(ur => ur.Role).ThenInclude(r => r.RolePermissions).ThenInclude(rp => rp.Permission)
            .Include(u => u.UserPermissions).ThenInclude(up => up.Permission)
            .FirstOrDefaultAsync(u => u.Id == userId, cancellationToken);

        if (user is null)
            return new HashSet<string>();

        var effective = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        if (user.UserRoles.Any(ur => string.Equals(ur.Role.Name, RoleNames.Admin, StringComparison.OrdinalIgnoreCase)))
        {
            foreach (var perm in PermissionCodes.All)
                effective.Add(perm.Code);
            return effective;
        }

        foreach (var rp in user.UserRoles.SelectMany(ur => ur.Role.RolePermissions))
        {
            effective.Add(rp.Permission.Code);
        }

        foreach (var userOverride in user.UserPermissions)
        {
            if (userOverride.IsGranted)
                effective.Add(userOverride.Permission.Code);
            else
                effective.Remove(userOverride.Permission.Code);
        }

        return effective;
    }

    public async Task ReplaceRolePermissionsAsync(
        Guid roleId,
        IReadOnlyCollection<Guid> permissionIds,
        Guid actorUserId,
        CancellationToken cancellationToken)
    {
        var existing = await db.RolePermissions.Where(rp => rp.RoleId == roleId).ToListAsync(cancellationToken);
        db.RolePermissions.RemoveRange(existing);

        var now = DateTime.UtcNow;
        var next = permissionIds.Select(pid => new RolePermission
        {
            RoleId = roleId,
            PermissionId = pid,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = actorUserId,
            UpdatedBy = actorUserId
        });

        await db.RolePermissions.AddRangeAsync(next, cancellationToken);
    }

    public async Task ReplaceUserPermissionsAsync(
        Guid userId,
        IReadOnlyCollection<(Guid PermissionId, bool IsGranted)> overrides,
        Guid actorUserId,
        CancellationToken cancellationToken)
    {
        var existing = await db.UserPermissions.Where(up => up.UserId == userId).ToListAsync(cancellationToken);
        db.UserPermissions.RemoveRange(existing);

        var now = DateTime.UtcNow;
        var next = overrides.Select(o => new UserPermission
        {
            UserId = userId,
            PermissionId = o.PermissionId,
            IsGranted = o.IsGranted,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = actorUserId,
            UpdatedBy = actorUserId
        });

        await db.UserPermissions.AddRangeAsync(next, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
