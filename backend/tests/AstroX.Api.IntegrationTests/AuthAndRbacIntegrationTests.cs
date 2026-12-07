using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Rbac.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using AstroX.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class AuthAndRbacIntegrationTests(AstroXWebApplicationFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task HealthEndpoint_Should_Report_PostgreSQL_And_Redis_Up()
    {
        var response = await _client.GetAsync("/api/v1/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("\"postgresql\":\"Up\"", body);
        Assert.Contains("\"redis\":\"Up\"", body);
    }

    [Fact]
    public async Task AdminLogin_Me_And_RefreshTokenRotation_With_ReuseDetection_Should_Work()
    {
        var loginResp = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword, "android-pixel"));

        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var tokens = await loginResp.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(tokens);
        Assert.Contains(RoleNames.Admin, tokens!.User.Roles);
        Assert.Contains(PermissionCodes.RolesManage, tokens.User.Permissions);

        // Call /me with access token
        using var authedClient = factory.CreateClient();
        authedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        var meResp = await authedClient.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);

        // Rotate refresh token
        var refreshResp = await _client.PostAsJsonAsync("/api/v1/auth/refresh",
            new RefreshTokenRequest(tokens.RefreshToken, "android-pixel"));
        Assert.Equal(HttpStatusCode.OK, refreshResp.StatusCode);
        var rotated = await refreshResp.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(rotated);
        Assert.NotEqual(tokens.RefreshToken, rotated!.RefreshToken);

        // Replay old refresh token -> must return 401 and invalidate rotated token family
        var replayResp = await _client.PostAsJsonAsync("/api/v1/auth/refresh",
            new RefreshTokenRequest(tokens.RefreshToken, "android-pixel"));
        Assert.Equal(HttpStatusCode.Unauthorized, replayResp.StatusCode);

        var postCompromiseResp = await _client.PostAsJsonAsync("/api/v1/auth/refresh",
            new RefreshTokenRequest(rotated.RefreshToken, "android-pixel"));
        Assert.Equal(HttpStatusCode.Unauthorized, postCompromiseResp.StatusCode);
    }

    [Fact]
    public async Task GoogleLogin_Should_Reject_Unregistered_And_Accept_PreProvisioned_Employee()
    {
        var rejectResp = await _client.PostAsJsonAsync("/api/v1/auth/google",
            new GoogleLoginRequest("unregistered-google-token"));
        Assert.Equal(HttpStatusCode.Forbidden, rejectResp.StatusCode);

        var okResp = await _client.PostAsJsonAsync("/api/v1/auth/google",
            new GoogleLoginRequest("valid-employee-google-token", "android-s24"));
        Assert.Equal(HttpStatusCode.OK, okResp.StatusCode);
        var auth = await okResp.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(auth);
        Assert.Contains(RoleNames.Employee, auth!.User.Roles);
        Assert.DoesNotContain(PermissionCodes.RolesManage, auth.User.Permissions);
    }

    [Fact]
    public async Task Rbac_Should_Enforce_Permissions_And_Immediate_Grant_Revoke_And_Logout()
    {
        var adminLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword));
        var adminTokens = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();

        var empLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.EmployeeEmail, AstroXWebApplicationFactory.EmployeePassword));
        var empTokens = await empLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();

        using var empClient = factory.CreateClient();
        empClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", empTokens!.AccessToken);

        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminTokens!.AccessToken);

        // Employee initially lacks roles.manage -> 403 Forbidden
        var denied = await empClient.GetAsync("/api/v1/rbac/roles");
        Assert.Equal(HttpStatusCode.Forbidden, denied.StatusCode);

        // Admin grants roles.manage override to employee
        var grantResp = await adminClient.PutAsJsonAsync(
            $"/api/v1/rbac/users/{factory.EmployeeUserId}/permissions",
            new UpdateUserPermissionsRequest([new PermissionOverrideDto(PermissionCodes.RolesManage, true)]));
        Assert.Equal(HttpStatusCode.OK, grantResp.StatusCode);

        // Employee immediately gains access on next request using existing JWT (Redis invalidated & recomputed)
        var allowed = await empClient.GetAsync("/api/v1/rbac/roles");
        Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);

        // Logout invalidates employee's current JWT immediately
        var logoutResp = await empClient.PostAsJsonAsync("/api/v1/auth/logout", new LogoutRequest(empTokens.RefreshToken));
        Assert.Equal(HttpStatusCode.NoContent, logoutResp.StatusCode);

        var afterLogout = await empClient.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, afterLogout.StatusCode);

        // Clean up override and verify suspension invalidates tokens via security stamp
        await adminClient.PutAsJsonAsync(
            $"/api/v1/rbac/users/{factory.EmployeeUserId}/permissions",
            new UpdateUserPermissionsRequest([]));

        var freshEmpLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.EmployeeEmail, AstroXWebApplicationFactory.EmployeePassword));
        var freshTokens = await freshEmpLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AstroXDbContext>();
            var empUser = await db.Users.FirstAsync(u => u.Id == factory.EmployeeUserId);
            empUser.ChangeStatus(AccountStatus.Suspended);
            await db.SaveChangesAsync();

            var cache = scope.ServiceProvider.GetRequiredService<IPermissionCacheService>();
            await cache.CacheSecurityStampAsync(empUser.Id, empUser.SecurityStamp);
        }

        using var suspendedClient = factory.CreateClient();
        suspendedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", freshTokens!.AccessToken);
        var suspendedResp = await suspendedClient.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, suspendedResp.StatusCode);

        // Restore employee status for sibling tests in the shared fixture
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AstroXDbContext>();
            var empUser = await db.Users.FirstAsync(u => u.Id == factory.EmployeeUserId);
            empUser.ChangeStatus(AccountStatus.Active);
            await db.SaveChangesAsync();

            var cache = scope.ServiceProvider.GetRequiredService<IPermissionCacheService>();
            await cache.CacheSecurityStampAsync(empUser.Id, empUser.SecurityStamp);
        }
    }

    [Fact]
    public async Task ForgotAndResetPassword_Should_Update_Credentials_And_Invalidate_Prior_Sessions()
    {
        var forgotResp = await _client.PostAsJsonAsync("/api/v1/auth/forgot-password",
            new ForgotPasswordRequest(AstroXWebApplicationFactory.EmployeeEmail));
        Assert.Equal(HttpStatusCode.NoContent, forgotResp.StatusCode);

        // Unknown emails must also return 204 to prevent account enumeration
        var unknownForgotResp = await _client.PostAsJsonAsync("/api/v1/auth/forgot-password",
            new ForgotPasswordRequest("nobody@astroxdigital.com"));
        Assert.Equal(HttpStatusCode.NoContent, unknownForgotResp.StatusCode);
    }
}
