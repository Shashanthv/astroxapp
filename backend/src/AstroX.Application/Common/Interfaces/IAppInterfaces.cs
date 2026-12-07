using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Entities.Operations;

namespace AstroX.Application.Common.Interfaces;

public interface IDateTimeProvider
{
    DateTime UtcNow { get; }
}

public interface ICurrentUserService
{
    Guid? UserId { get; }
    Guid? EmployeeId { get; }
    string? Email { get; }
    string? SecurityStamp { get; }
    string? IpAddress { get; }
    string? UserAgent { get; }
    bool IsAuthenticated { get; }
    IReadOnlyCollection<string> Roles { get; }
}

public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string passwordHash);
}

public interface ITokenSecurityService
{
    string GenerateOpaqueToken(int byteLength = 64);
    string HashToken(string rawToken);
}

public sealed record GeneratedJwtToken(string AccessToken, DateTime ExpiresAtUtc, string JwtId);

public interface IJwtTokenService
{
    GeneratedJwtToken GenerateAccessToken(
        User user,
        Employee? employee,
        IReadOnlyCollection<string> roles,
        IReadOnlyCollection<string> permissions);
}

public sealed record VerifiedGoogleUser(
    string Subject,
    string Email,
    bool EmailVerified,
    string? FullName,
    string? PictureUrl);

public interface IGoogleAuthValidator
{
    Task<VerifiedGoogleUser?> ValidateIdTokenAsync(string idToken, CancellationToken cancellationToken);
}

public interface IRedisCacheService
{
    Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default);
    Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default);
    Task RemoveAsync(string key, CancellationToken cancellationToken = default);
    Task<bool> ExistsAsync(string key, CancellationToken cancellationToken = default);
    Task<bool> SetStringIfNotExistsAsync(string key, string value, TimeSpan ttl, CancellationToken cancellationToken = default);
}

public interface IAuthRepository
{
    Task<User?> GetUserByEmailAsync(string normalizedEmail, CancellationToken cancellationToken);
    Task<User?> GetUserByIdWithAuthContextAsync(Guid userId, CancellationToken cancellationToken);
    Task<User?> GetUserByGoogleSubjectAsync(string googleSubjectId, CancellationToken cancellationToken);
    Task<RefreshToken?> GetRefreshTokenByHashAsync(string tokenHash, CancellationToken cancellationToken);
    Task<IReadOnlyList<RefreshToken>> GetActiveRefreshTokensByFamilyAsync(Guid tokenFamilyId, CancellationToken cancellationToken);
    Task<IReadOnlyList<RefreshToken>> GetActiveRefreshTokensByUserAsync(Guid userId, CancellationToken cancellationToken);
    Task<PasswordResetToken?> GetValidPasswordResetTokenAsync(string tokenHash, CancellationToken cancellationToken);
    Task AddRefreshTokenAsync(RefreshToken refreshToken, CancellationToken cancellationToken);
    Task AddPasswordResetTokenAsync(PasswordResetToken resetToken, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IRbacRepository
{
    Task<IReadOnlyList<Permission>> GetAllPermissionsAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<Role>> GetAllRolesWithPermissionsAsync(CancellationToken cancellationToken);
    Task<Role?> GetRoleByIdWithPermissionsAsync(Guid roleId, CancellationToken cancellationToken);
    Task<User?> GetUserWithPermissionsAsync(Guid userId, CancellationToken cancellationToken);
    Task<IReadOnlySet<string>> ComputeEffectivePermissionsAsync(Guid userId, CancellationToken cancellationToken);
    Task ReplaceRolePermissionsAsync(Guid roleId, IReadOnlyCollection<Guid> permissionIds, Guid actorUserId, CancellationToken cancellationToken);
    Task ReplaceUserPermissionsAsync(Guid userId, IReadOnlyCollection<(Guid PermissionId, bool IsGranted)> overrides, Guid actorUserId, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IAuditLogger
{
    Task LogAsync(
        string action,
        string entityType,
        Guid? entityId,
        string summary,
        object? metadata = null,
        Guid? userId = null,
        Guid? employeeId = null,
        CancellationToken cancellationToken = default);
}

public interface IPermissionCacheService
{
    Task<IReadOnlySet<string>> GetEffectivePermissionsAsync(Guid userId, CancellationToken cancellationToken = default);
    Task InvalidateUserAsync(Guid userId, CancellationToken cancellationToken = default);
    Task InvalidateAllUsersInRoleAsync(Guid roleId, CancellationToken cancellationToken = default);
    Task<bool> IsAccessTokenRevokedAsync(string jti, CancellationToken cancellationToken = default);
    Task RevokeAccessTokenAsync(string jti, TimeSpan ttl, CancellationToken cancellationToken = default);
    Task<bool> IsSecurityStampValidAsync(Guid userId, string tokenSecurityStamp, CancellationToken cancellationToken = default);
    Task CacheSecurityStampAsync(Guid userId, string securityStamp, CancellationToken cancellationToken = default);
}

public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
