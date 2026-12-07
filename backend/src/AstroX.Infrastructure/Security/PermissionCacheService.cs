using AstroX.Application.Common.Interfaces;
using AstroX.Domain.Enums;
using AstroX.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Security;

public sealed class PermissionCacheService(
    IRedisCacheService cache,
    IRbacRepository rbacRepository,
    AstroXDbContext db) : IPermissionCacheService
{
    private static readonly TimeSpan PermissionTtl = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan SecurityStampTtl = TimeSpan.FromMinutes(30);

    private static string PermissionsKey(Guid userId) => $"astrox:auth:perms:{userId:N}";
    private static string SecurityStampKey(Guid userId) => $"astrox:auth:stamp:{userId:N}";
    private static string RevokedJtiKey(string jti) => $"astrox:auth:revoked-jti:{jti}";

    public async Task<IReadOnlySet<string>> GetEffectivePermissionsAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var cached = await cache.GetAsync<string[]>(PermissionsKey(userId), cancellationToken);
        if (cached is not null)
            return cached.ToHashSet(StringComparer.OrdinalIgnoreCase);

        var computed = await rbacRepository.ComputeEffectivePermissionsAsync(userId, cancellationToken);
        await cache.SetAsync(PermissionsKey(userId), computed.ToArray(), PermissionTtl, cancellationToken);
        return computed;
    }

    public Task InvalidateUserAsync(Guid userId, CancellationToken cancellationToken = default) =>
        cache.RemoveAsync(PermissionsKey(userId), cancellationToken);

    public async Task InvalidateAllUsersInRoleAsync(Guid roleId, CancellationToken cancellationToken = default)
    {
        var userIds = await db.UserRoles
            .AsNoTracking()
            .Where(ur => ur.RoleId == roleId)
            .Select(ur => ur.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

        foreach (var userId in userIds)
        {
            await InvalidateUserAsync(userId, cancellationToken);
        }
    }

    public Task<bool> IsAccessTokenRevokedAsync(string jti, CancellationToken cancellationToken = default) =>
        cache.ExistsAsync(RevokedJtiKey(jti), cancellationToken);

    public Task RevokeAccessTokenAsync(string jti, TimeSpan ttl, CancellationToken cancellationToken = default)
    {
        if (ttl <= TimeSpan.Zero) return Task.CompletedTask;
        return cache.SetStringIfNotExistsAsync(RevokedJtiKey(jti), "1", ttl, cancellationToken);
    }

    public async Task<bool> IsSecurityStampValidAsync(Guid userId, string tokenSecurityStamp, CancellationToken cancellationToken = default)
    {
        var cachedStamp = await cache.GetAsync<string>(SecurityStampKey(userId), cancellationToken);
        if (!string.IsNullOrEmpty(cachedStamp))
            return string.Equals(cachedStamp, tokenSecurityStamp, StringComparison.Ordinal);

        var user = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.SecurityStamp, u.AccountStatus, EmployeeStatus = u.Employee != null ? u.Employee.Status : (EmployeeStatus?)null })
            .FirstOrDefaultAsync(cancellationToken);

        if (user is null || user.AccountStatus != AccountStatus.Active || user.EmployeeStatus == EmployeeStatus.Deactivated)
            return false;

        await cache.SetAsync(SecurityStampKey(userId), user.SecurityStamp, SecurityStampTtl, cancellationToken);
        return string.Equals(user.SecurityStamp, tokenSecurityStamp, StringComparison.Ordinal);
    }

    public Task CacheSecurityStampAsync(Guid userId, string securityStamp, CancellationToken cancellationToken = default) =>
        cache.SetAsync(SecurityStampKey(userId), securityStamp, SecurityStampTtl, cancellationToken);
}
