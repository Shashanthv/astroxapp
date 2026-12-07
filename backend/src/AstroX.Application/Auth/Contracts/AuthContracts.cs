namespace AstroX.Application.Auth.Contracts;

public sealed record LoginRequest(
    string Email,
    string Password,
    string? DeviceId = null);

public sealed record GoogleLoginRequest(
    string IdToken,
    string? DeviceId = null);

public sealed record RefreshTokenRequest(
    string RefreshToken,
    string? DeviceId = null);

public sealed record LogoutRequest(
    string? RefreshToken = null,
    bool RevokeAllSessions = false);

public sealed record ForgotPasswordRequest(string Email);

public sealed record ResetPasswordRequest(
    string Email,
    string Token,
    string NewPassword);

public sealed record ChangePasswordRequest(
    string CurrentPassword,
    string NewPassword);

public sealed record AuthUserDto(
    Guid UserId,
    Guid? EmployeeId,
    string? EmployeeCode,
    string Email,
    string FullName,
    string? Designation,
    string? Department,
    string? ProfilePhotoUrl,
    string AccountStatus,
    IReadOnlyCollection<string> Roles,
    IReadOnlyCollection<string> Permissions);

public sealed record AuthTokenResponse(
    string AccessToken,
    DateTime AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTime RefreshTokenExpiresAtUtc,
    AuthUserDto User);

public sealed record ActiveSessionDto(
    Guid SessionId,
    string? DeviceId,
    string? CreatedByIp,
    string? UserAgent,
    DateTime CreatedAtUtc,
    DateTime ExpiresAtUtc);

public interface IPasswordResetDispatcher
{
    Task DispatchResetTokenAsync(
        Guid userId,
        string email,
        string rawResetToken,
        DateTime expiresAtUtc,
        CancellationToken cancellationToken);
}

public interface IAuthService
{
    Task<Common.Result<AuthTokenResponse>> LoginWithPasswordAsync(LoginRequest request, CancellationToken cancellationToken);
    Task<Common.Result<AuthTokenResponse>> LoginWithGoogleAsync(GoogleLoginRequest request, CancellationToken cancellationToken);
    Task<Common.Result<AuthTokenResponse>> RefreshTokenAsync(RefreshTokenRequest request, CancellationToken cancellationToken);
    Task<Common.Result> LogoutAsync(LogoutRequest request, string? currentJwtId, DateTime? currentJwtExpiresAtUtc, CancellationToken cancellationToken);
    Task<Common.Result> ForgotPasswordAsync(ForgotPasswordRequest request, CancellationToken cancellationToken);
    Task<Common.Result> ResetPasswordAsync(ResetPasswordRequest request, CancellationToken cancellationToken);
    Task<Common.Result> ChangePasswordAsync(ChangePasswordRequest request, CancellationToken cancellationToken);
    Task<Common.Result<AuthUserDto>> GetCurrentUserAsync(CancellationToken cancellationToken);
    Task<Common.Result<IReadOnlyList<ActiveSessionDto>>> GetActiveSessionsAsync(CancellationToken cancellationToken);
    Task<Common.Result> RevokeSessionAsync(Guid sessionId, CancellationToken cancellationToken);
}
