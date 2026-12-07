using AstroX.Application.Auth.Contracts;
using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Common.Options;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace AstroX.Application.Auth.Services;

public sealed class AuthService(
    IAuthRepository authRepository,
    IRbacRepository rbacRepository,
    IPasswordHasher passwordHasher,
    ITokenSecurityService tokenSecurityService,
    IJwtTokenService jwtTokenService,
    IGoogleAuthValidator googleAuthValidator,
    IPermissionCacheService permissionCacheService,
    IPasswordResetDispatcher passwordResetDispatcher,
    ICurrentUserService currentUserService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger,
    IOptions<JwtOptions> jwtOptions,
    ILogger<AuthService> logger) : IAuthService
{
    private readonly JwtOptions _jwtOptions = jwtOptions.Value;

    public async Task<Result<AuthTokenResponse>> LoginWithPasswordAsync(
        LoginRequest request,
        CancellationToken cancellationToken)
    {
        var now = dateTimeProvider.UtcNow;
        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        var user = await authRepository.GetUserByEmailAsync(normalizedEmail, cancellationToken);

        if (user is null || string.IsNullOrEmpty(user.PasswordHash))
        {
            await auditLogger.LogAsync(
                "Auth.LoginFailed",
                "User",
                user?.Id,
                $"Failed password login attempt for email '{request.Email.Trim().ToLowerInvariant()}'.",
                cancellationToken: cancellationToken);
            return Result<AuthTokenResponse>.Failure("auth.invalid_credentials", "Invalid email or password.", 401);
        }

        if (user.IsLockedOut(now))
        {
            return Result<AuthTokenResponse>.Failure(
                "auth.account_locked",
                "Account is temporarily locked due to multiple failed login attempts. Try again later.",
                423);
        }

        if (!passwordHasher.Verify(request.Password, user.PasswordHash))
        {
            user.RecordFailedLogin(now);
            await authRepository.SaveChangesAsync(cancellationToken);
            await auditLogger.LogAsync(
                "Auth.LoginFailed",
                "User",
                user.Id,
                $"Invalid password attempt for user '{user.Email}'.",
                userId: user.Id,
                employeeId: user.Employee?.Id,
                cancellationToken: cancellationToken);

            return Result<AuthTokenResponse>.Failure("auth.invalid_credentials", "Invalid email or password.", 401);
        }

        var accessCheck = ValidateAccountEligibility(user);
        if (!accessCheck.IsSuccess)
        {
            return Result<AuthTokenResponse>.Failure(accessCheck.Error!);
        }

        return await IssueSessionTokensAsync(user, request.DeviceId, "Password", cancellationToken);
    }

    public async Task<Result<AuthTokenResponse>> LoginWithGoogleAsync(
        GoogleLoginRequest request,
        CancellationToken cancellationToken)
    {
        var googleUser = await googleAuthValidator.ValidateIdTokenAsync(request.IdToken, cancellationToken);
        if (googleUser is null)
        {
            return Result<AuthTokenResponse>.Failure(
                "auth.invalid_google_token",
                "Google ID token verification failed.",
                401);
        }

        if (!googleUser.EmailVerified)
        {
            return Result<AuthTokenResponse>.Failure(
                "auth.google_email_unverified",
                "Google account email must be verified.",
                403);
        }

        var user = await authRepository.GetUserByGoogleSubjectAsync(googleUser.Subject, cancellationToken)
                   ?? await authRepository.GetUserByEmailAsync(googleUser.Email.Trim().ToUpperInvariant(), cancellationToken);

        if (user is null)
        {
            await auditLogger.LogAsync(
                "Auth.GoogleLoginRejected",
                "User",
                null,
                $"Unauthorized Google sign-in attempt for '{googleUser.Email}'. Account is not provisioned.",
                cancellationToken: cancellationToken);

            return Result<AuthTokenResponse>.Failure(
                "auth.account_not_authorized",
                "Your account is not registered or approved. Please contact an AstroX administrator.",
                403);
        }

        if (!string.IsNullOrEmpty(user.GoogleSubjectId) &&
            !string.Equals(user.GoogleSubjectId, googleUser.Subject, StringComparison.Ordinal))
        {
            return Result<AuthTokenResponse>.Failure(
                "auth.google_subject_mismatch",
                "Google account does not match the linked identity for this user.",
                403);
        }

        var accessCheck = ValidateAccountEligibility(user);
        if (!accessCheck.IsSuccess)
        {
            return Result<AuthTokenResponse>.Failure(accessCheck.Error!);
        }

        if (string.IsNullOrEmpty(user.GoogleSubjectId))
        {
            user.LinkGoogleSubject(googleUser.Subject, user.Id);
        }

        return await IssueSessionTokensAsync(user, request.DeviceId, "Google", cancellationToken);
    }

    public async Task<Result<AuthTokenResponse>> RefreshTokenAsync(
        RefreshTokenRequest request,
        CancellationToken cancellationToken)
    {
        var now = dateTimeProvider.UtcNow;
        var tokenHash = tokenSecurityService.HashToken(request.RefreshToken);
        var existingToken = await authRepository.GetRefreshTokenByHashAsync(tokenHash, cancellationToken);

        if (existingToken is null)
        {
            return Result<AuthTokenResponse>.Failure("auth.invalid_refresh_token", "Refresh token is invalid.", 401);
        }

        if (existingToken.IsRevoked)
        {
            // Refresh token reuse indicates theft or replay: revoke entire token family immediately.
            var familyTokens = await authRepository.GetActiveRefreshTokensByFamilyAsync(
                existingToken.TokenFamilyId,
                cancellationToken);

            foreach (var token in familyTokens)
            {
                token.Revoke("Refresh token reuse detected", actorUserId: existingToken.UserId);
            }

            await authRepository.SaveChangesAsync(cancellationToken);
            await auditLogger.LogAsync(
                "Auth.RefreshTokenReuseDetected",
                "RefreshToken",
                existingToken.Id,
                $"Refresh token reuse detected for user '{existingToken.UserId}'. Entire token family '{existingToken.TokenFamilyId}' revoked.",
                userId: existingToken.UserId,
                cancellationToken: cancellationToken);

            return Result<AuthTokenResponse>.Failure(
                "auth.refresh_token_reused",
                "Refresh token has already been used or revoked. Please sign in again.",
                401);
        }

        if (existingToken.IsExpired(now))
        {
            existingToken.Revoke("Expired", actorUserId: existingToken.UserId);
            await authRepository.SaveChangesAsync(cancellationToken);
            return Result<AuthTokenResponse>.Failure("auth.refresh_token_expired", "Session expired. Please sign in again.", 401);
        }

        var user = await authRepository.GetUserByIdWithAuthContextAsync(existingToken.UserId, cancellationToken);
        if (user is null)
        {
            return Result<AuthTokenResponse>.Failure("auth.user_not_found", "User account no longer exists.", 401);
        }

        var eligibility = ValidateAccountEligibility(user);
        if (!eligibility.IsSuccess)
        {
            existingToken.Revoke("Account ineligible", actorUserId: user.Id);
            await authRepository.SaveChangesAsync(cancellationToken);
            return Result<AuthTokenResponse>.Failure(eligibility.Error!);
        }

        var rawNewRefreshToken = tokenSecurityService.GenerateOpaqueToken();
        var newTokenHash = tokenSecurityService.HashToken(rawNewRefreshToken);
        var refreshExpiry = now.AddDays(_jwtOptions.RefreshTokenDays);

        var rotatedToken = RefreshToken.Issue(
            user.Id,
            newTokenHash,
            existingToken.TokenFamilyId,
            refreshExpiry,
            currentUserService.IpAddress,
            currentUserService.UserAgent,
            request.DeviceId ?? existingToken.DeviceId);

        existingToken.Revoke("Rotated", replacedByTokenId: rotatedToken.Id, actorUserId: user.Id);
        await authRepository.AddRefreshTokenAsync(rotatedToken, cancellationToken);

        var roles = user.UserRoles.Select(r => r.Role.Name).Distinct().ToArray();
        var permissions = await rbacRepository.ComputeEffectivePermissionsAsync(user.Id, cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(user.Id, user.SecurityStamp, cancellationToken);
        await authRepository.SaveChangesAsync(cancellationToken);

        var accessToken = jwtTokenService.GenerateAccessToken(user, user.Employee, roles, permissions);

        return Result<AuthTokenResponse>.Success(new AuthTokenResponse(
            accessToken.AccessToken,
            accessToken.ExpiresAtUtc,
            rawNewRefreshToken,
            refreshExpiry,
            BuildAuthUserDto(user, roles, permissions)));
    }

    public async Task<Result> LogoutAsync(
        LogoutRequest request,
        string? currentJwtId,
        DateTime? currentJwtExpiresAtUtc,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var now = dateTimeProvider.UtcNow;

        if (request.RevokeAllSessions)
        {
            var activeTokens = await authRepository.GetActiveRefreshTokensByUserAsync(userId.Value, cancellationToken);
            foreach (var token in activeTokens)
            {
                token.Revoke("User logged out of all sessions", actorUserId: userId.Value);
            }
        }
        else if (!string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            var hash = tokenSecurityService.HashToken(request.RefreshToken);
            var token = await authRepository.GetRefreshTokenByHashAsync(hash, cancellationToken);
            if (token is not null && token.UserId == userId.Value && !token.IsRevoked)
            {
                token.Revoke("User logged out", actorUserId: userId.Value);
            }
        }

        if (!string.IsNullOrWhiteSpace(currentJwtId) && currentJwtExpiresAtUtc.HasValue && currentJwtExpiresAtUtc.Value > now)
        {
            await permissionCacheService.RevokeAccessTokenAsync(
                currentJwtId,
                currentJwtExpiresAtUtc.Value - now,
                cancellationToken);
        }

        await authRepository.SaveChangesAsync(cancellationToken);
        await auditLogger.LogAsync(
            "Auth.Logout",
            "User",
            userId.Value,
            request.RevokeAllSessions ? "User logged out from all sessions." : "User logged out.",
            userId: userId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    public async Task<Result> ForgotPasswordAsync(ForgotPasswordRequest request, CancellationToken cancellationToken)
    {
        var now = dateTimeProvider.UtcNow;
        var user = await authRepository.GetUserByEmailAsync(request.Email.Trim().ToUpperInvariant(), cancellationToken);

        if (user is not null && user.CanAuthenticate())
        {
            var rawToken = tokenSecurityService.GenerateOpaqueToken(32);
            var tokenHash = tokenSecurityService.HashToken(rawToken);
            var expiresAt = now.AddMinutes(30);

            var resetEntity = new PasswordResetToken
            {
                UserId = user.Id,
                TokenHash = tokenHash,
                ExpiresAt = expiresAt,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = user.Id,
                UpdatedBy = user.Id
            };

            await authRepository.AddPasswordResetTokenAsync(resetEntity, cancellationToken);
            await authRepository.SaveChangesAsync(cancellationToken);
            await passwordResetDispatcher.DispatchResetTokenAsync(user.Id, user.Email, rawToken, expiresAt, cancellationToken);

            await auditLogger.LogAsync(
                "Auth.PasswordResetRequested",
                "User",
                user.Id,
                $"Password reset requested for '{user.Email}'.",
                userId: user.Id,
                employeeId: user.Employee?.Id,
                cancellationToken: cancellationToken);
        }

        // Always return success to prevent email enumeration attacks.
        return Result.Success();
    }

    public async Task<Result> ResetPasswordAsync(ResetPasswordRequest request, CancellationToken cancellationToken)
    {
        var now = dateTimeProvider.UtcNow;
        var user = await authRepository.GetUserByEmailAsync(request.Email.Trim().ToUpperInvariant(), cancellationToken);
        if (user is null)
            return Result.Failure("auth.invalid_reset_token", "Invalid or expired password reset token.", 400);

        var tokenHash = tokenSecurityService.HashToken(request.Token);
        var resetToken = await authRepository.GetValidPasswordResetTokenAsync(tokenHash, cancellationToken);

        if (resetToken is null || resetToken.UserId != user.Id || !resetToken.IsValid(now))
            return Result.Failure("auth.invalid_reset_token", "Invalid or expired password reset token.", 400);

        var newHash = passwordHasher.Hash(request.NewPassword);
        user.SetPasswordHash(newHash, user.Id);
        resetToken.UsedAt = now;
        resetToken.UpdatedAt = now;

        // Revoke all existing sessions after password reset
        var activeTokens = await authRepository.GetActiveRefreshTokensByUserAsync(user.Id, cancellationToken);
        foreach (var token in activeTokens)
        {
            token.Revoke("Password reset", actorUserId: user.Id);
        }

        await authRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(user.Id, user.SecurityStamp, cancellationToken);

        await auditLogger.LogAsync(
            "Auth.PasswordResetCompleted",
            "User",
            user.Id,
            $"Password reset completed for '{user.Email}'. All sessions revoked.",
            userId: user.Id,
            employeeId: user.Employee?.Id,
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    public async Task<Result> ChangePasswordAsync(ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var user = await authRepository.GetUserByIdWithAuthContextAsync(userId.Value, cancellationToken);
        if (user is null)
            return Result.Failure("auth.user_not_found", "User account not found.", 404);

        if (string.IsNullOrEmpty(user.PasswordHash) || !passwordHasher.Verify(request.CurrentPassword, user.PasswordHash))
            return Result.Failure("auth.invalid_current_password", "Current password is incorrect.", 400);

        user.SetPasswordHash(passwordHasher.Hash(request.NewPassword), user.Id);
        await authRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(user.Id, user.SecurityStamp, cancellationToken);

        await auditLogger.LogAsync(
            "Auth.PasswordChanged",
            "User",
            user.Id,
            $"User '{user.Email}' changed their password.",
            userId: user.Id,
            employeeId: user.Employee?.Id,
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    public async Task<Result<AuthUserDto>> GetCurrentUserAsync(CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<AuthUserDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var user = await authRepository.GetUserByIdWithAuthContextAsync(userId.Value, cancellationToken);
        if (user is null)
            return Result<AuthUserDto>.Failure("auth.user_not_found", "User account not found.", 404);

        var roles = user.UserRoles.Select(r => r.Role.Name).Distinct().ToArray();
        var permissions = await permissionCacheService.GetEffectivePermissionsAsync(user.Id, cancellationToken);

        return Result<AuthUserDto>.Success(BuildAuthUserDto(user, roles, permissions));
    }

    public async Task<Result<IReadOnlyList<ActiveSessionDto>>> GetActiveSessionsAsync(CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<IReadOnlyList<ActiveSessionDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var sessions = await authRepository.GetActiveRefreshTokensByUserAsync(userId.Value, cancellationToken);
        var result = sessions
            .OrderByDescending(s => s.CreatedAt)
            .Select(s => new ActiveSessionDto(
                s.Id,
                s.DeviceId,
                s.CreatedByIp,
                s.UserAgent,
                s.CreatedAt,
                s.ExpiresAt))
            .ToList();

        return Result<IReadOnlyList<ActiveSessionDto>>.Success(result);
    }

    public async Task<Result> RevokeSessionAsync(Guid sessionId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var activeSessions = await authRepository.GetActiveRefreshTokensByUserAsync(userId.Value, cancellationToken);
        var target = activeSessions.FirstOrDefault(s => s.Id == sessionId);
        if (target is null)
            return Result.Failure("auth.session_not_found", "Active session not found.", 404);

        target.Revoke("Revoked by user", actorUserId: userId.Value);
        await authRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Auth.SessionRevoked",
            "RefreshToken",
            sessionId,
            "User revoked an active refresh session.",
            userId: userId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    private async Task<Result<AuthTokenResponse>> IssueSessionTokensAsync(
        User user,
        string? deviceId,
        string provider,
        CancellationToken cancellationToken)
    {
        var now = dateTimeProvider.UtcNow;
        user.RecordSuccessfulLogin(now);

        var rawRefreshToken = tokenSecurityService.GenerateOpaqueToken();
        var tokenHash = tokenSecurityService.HashToken(rawRefreshToken);
        var refreshExpiry = now.AddDays(_jwtOptions.RefreshTokenDays);

        var refreshToken = RefreshToken.Issue(
            user.Id,
            tokenHash,
            Guid.NewGuid(),
            refreshExpiry,
            currentUserService.IpAddress,
            currentUserService.UserAgent,
            deviceId);

        await authRepository.AddRefreshTokenAsync(refreshToken, cancellationToken);

        var roles = user.UserRoles.Select(r => r.Role.Name).Distinct().ToArray();
        var permissions = await rbacRepository.ComputeEffectivePermissionsAsync(user.Id, cancellationToken);
        await authRepository.SaveChangesAsync(cancellationToken);

        await permissionCacheService.InvalidateUserAsync(user.Id, cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(user.Id, user.SecurityStamp, cancellationToken);

        var jwt = jwtTokenService.GenerateAccessToken(user, user.Employee, roles, permissions);

        await auditLogger.LogAsync(
            "Auth.LoginSucceeded",
            "User",
            user.Id,
            $"User '{user.Email}' authenticated via {provider}.",
            userId: user.Id,
            employeeId: user.Employee?.Id,
            cancellationToken: cancellationToken);

        logger.LogInformation("User {UserId} logged in via {Provider}", user.Id, provider);

        return Result<AuthTokenResponse>.Success(new AuthTokenResponse(
            jwt.AccessToken,
            jwt.ExpiresAtUtc,
            rawRefreshToken,
            refreshExpiry,
            BuildAuthUserDto(user, roles, permissions)));
    }

    private static Result ValidateAccountEligibility(User user)
    {
        if (user.IsDeleted)
            return Result.Failure("auth.account_deleted", "Account is no longer active.", 403);

        if (user.AccountStatus == AccountStatus.PendingApproval)
            return Result.Failure("auth.pending_approval", "Your account is pending administrator approval.", 403);

        if (user.AccountStatus == AccountStatus.Suspended)
            return Result.Failure("auth.account_suspended", "Your account has been suspended. Contact an administrator.", 403);

        if (user.AccountStatus == AccountStatus.Deactivated || user.Employee?.Status == EmployeeStatus.Deactivated)
            return Result.Failure("auth.account_deactivated", "Your employee account has been deactivated.", 403);

        return Result.Success();
    }

    private static AuthUserDto BuildAuthUserDto(
        User user,
        IReadOnlyCollection<string> roles,
        IReadOnlyCollection<string> permissions)
    {
        return new AuthUserDto(
            user.Id,
            user.Employee?.Id,
            user.Employee?.EmployeeCode,
            user.Email,
            user.Employee?.FullName ?? user.Email,
            user.Employee?.Designation,
            user.Employee?.Department,
            user.Employee?.ProfilePhotoUrl,
            user.AccountStatus.ToString(),
            roles,
            permissions.OrderBy(p => p).ToArray());
    }
}
