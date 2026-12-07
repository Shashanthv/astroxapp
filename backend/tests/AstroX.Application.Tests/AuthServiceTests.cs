using AstroX.Application.Auth.Contracts;
using AstroX.Application.Auth.Services;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Common.Options;
using AstroX.Application.Rbac.Contracts;
using AstroX.Application.Rbac.Services;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using NSubstitute;

namespace AstroX.Application.Tests;

public sealed class AuthServiceTests
{
    private readonly IAuthRepository _authRepo = Substitute.For<IAuthRepository>();
    private readonly IRbacRepository _rbacRepo = Substitute.For<IRbacRepository>();
    private readonly IPasswordHasher _passwordHasher = Substitute.For<IPasswordHasher>();
    private readonly ITokenSecurityService _tokenSecurity = Substitute.For<ITokenSecurityService>();
    private readonly IJwtTokenService _jwtService = Substitute.For<IJwtTokenService>();
    private readonly IGoogleAuthValidator _googleValidator = Substitute.For<IGoogleAuthValidator>();
    private readonly IPermissionCacheService _permCache = Substitute.For<IPermissionCacheService>();
    private readonly IPasswordResetDispatcher _resetDispatcher = Substitute.For<IPasswordResetDispatcher>();
    private readonly ICurrentUserService _currentUser = Substitute.For<ICurrentUserService>();
    private readonly IDateTimeProvider _clock = Substitute.For<IDateTimeProvider>();
    private readonly IAuditLogger _auditLogger = Substitute.For<IAuditLogger>();
    private readonly AuthService _sut;

    public AuthServiceTests()
    {
        _clock.UtcNow.Returns(new DateTime(2026, 12, 7, 12, 0, 0, DateTimeKind.Utc));
        var jwtOpts = Options.Create(new JwtOptions
        {
            Issuer = "AstroX",
            Audience = "AstroX.Mobile",
            SigningKey = new string('A', 64),
            AccessTokenMinutes = 15,
            RefreshTokenDays = 14
        });

        _sut = new AuthService(
            _authRepo,
            _rbacRepo,
            _passwordHasher,
            _tokenSecurity,
            _jwtService,
            _googleValidator,
            _permCache,
            _resetDispatcher,
            _currentUser,
            _clock,
            _auditLogger,
            jwtOpts,
            NullLogger<AuthService>.Instance);
    }

    [Fact]
    public async Task GoogleLogin_Should_Reject_Unregistered_Account()
    {
        _googleValidator.ValidateIdTokenAsync("valid-google-token", Arg.Any<CancellationToken>())
            .Returns(new VerifiedGoogleUser("sub-123", "stranger@gmail.com", true, "Stranger", null));

        var result = await _sut.LoginWithGoogleAsync(new GoogleLoginRequest("valid-google-token"), CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal("auth.account_not_authorized", result.Error!.Code);
        Assert.Equal(403, result.Error.StatusCode);
    }

    [Fact]
    public async Task RefreshToken_Reuse_Should_Revoke_Entire_Token_Family()
    {
        var userId = Guid.NewGuid();
        var familyId = Guid.NewGuid();
        var replayedToken = RefreshToken.Issue(userId, "hash-old", familyId, _clock.UtcNow.AddDays(5), null, null, null);
        replayedToken.Revoke("Rotated");

        var activeDescendant = RefreshToken.Issue(userId, "hash-new", familyId, _clock.UtcNow.AddDays(14), null, null, null);

        _tokenSecurity.HashToken("raw-old").Returns("hash-old");
        _authRepo.GetRefreshTokenByHashAsync("hash-old", Arg.Any<CancellationToken>()).Returns(replayedToken);
        _authRepo.GetActiveRefreshTokensByFamilyAsync(familyId, Arg.Any<CancellationToken>())
            .Returns([activeDescendant]);

        var result = await _sut.RefreshTokenAsync(new RefreshTokenRequest("raw-old"), CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal("auth.refresh_token_reused", result.Error!.Code);
        Assert.True(activeDescendant.IsRevoked);
        await _authRepo.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task RbacService_Should_Prevent_Restricting_Admin_Role()
    {
        var adminRole = new Role
        {
            Name = RoleNames.Admin,
            NormalizedName = "ADMIN",
            IsSystemRole = true
        };
        _currentUser.UserId.Returns(Guid.NewGuid());
        var rbacRepo = Substitute.For<IRbacRepository>();
        rbacRepo.GetRoleByIdWithPermissionsAsync(adminRole.Id, Arg.Any<CancellationToken>()).Returns(adminRole);

        var rbacService = new RbacService(rbacRepo, _permCache, _currentUser, _auditLogger);
        var result = await rbacService.UpdateRolePermissionsAsync(
            adminRole.Id,
            new UpdateRolePermissionsRequest([PermissionCodes.LeadsViewAssigned]),
            CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal("rbac.admin_role_locked", result.Error!.Code);
    }
}
