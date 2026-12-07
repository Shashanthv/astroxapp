using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Common;
using AstroX.Application.Employees.Contracts;
using AstroX.Application.Rbac.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class EmployeeIntegrationTests(AstroXWebApplicationFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Admin_Employee_Lifecycle_Permissions_ResetAccess_And_ActivityDashboard_Should_Work()
    {
        // 1. Admin login
        var adminLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword));
        var adminTokens = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(adminTokens);

        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminTokens!.AccessToken);

        // 2. Create new employee
        var newEmpEmail = $"maya.{Guid.NewGuid():N}"[..13] + "@astroxdigital.com";
        var createResp = await adminClient.PostAsJsonAsync("/api/v1/employees", new CreateEmployeeRequest(
            "Maya Nair",
            newEmpEmail,
            "+919811112222",
            "Performance Marketer",
            "Paid Media",
            new DateOnly(2026, 12, 1),
            RoleNames.Employee,
            "Maya@AstroX2026!"));

        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<EmployeeDetailDto>();
        Assert.NotNull(created);
        Assert.StartsWith("AX-EMP-", created!.EmployeeCode);
        Assert.Equal("Active", created.AccountStatus);

        // 3. New employee logs in with initial password
        var empLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(newEmpEmail, "Maya@AstroX2026!"));
        Assert.Equal(HttpStatusCode.OK, empLogin.StatusCode);
        var empTokens = await empLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(empTokens);

        using var empClient = factory.CreateClient();
        empClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", empTokens!.AccessToken);

        // 4. Employee cannot list employees without employees.view permission -> 403
        var listDenied = await empClient.GetAsync("/api/v1/employees");
        Assert.Equal(HttpStatusCode.Forbidden, listDenied.StatusCode);

        // 5. Employee can view own activity dashboard, but cannot view another employee's activity dashboard
        var ownActivity = await empClient.GetAsync($"/api/v1/employees/{created.Id}/activity");
        Assert.Equal(HttpStatusCode.OK, ownActivity.StatusCode);

        var adminActivityDenied = await empClient.GetAsync($"/api/v1/employees/{adminTokens.User.EmployeeId}/activity");
        Assert.Equal(HttpStatusCode.Forbidden, adminActivityDenied.StatusCode);

        // 6. Admin can list employees, view activity dashboard, and customize per-employee permissions
        var listOk = await adminClient.GetFromJsonAsync<PagedResult<EmployeeSummaryDto>>("/api/v1/employees?search=Maya");
        Assert.NotNull(listOk);
        Assert.Contains(listOk!.Items, e => e.Id == created.Id);

        var adminActivityOk = await adminClient.GetAsync($"/api/v1/employees/{created.Id}/activity");
        Assert.Equal(HttpStatusCode.OK, adminActivityOk.StatusCode);

        var permUpdate = await adminClient.PutAsJsonAsync(
            $"/api/v1/rbac/users/{created.UserId}/permissions",
            new UpdateUserPermissionsRequest([new PermissionOverrideDto(PermissionCodes.QuotationsCreate, true)]));
        Assert.Equal(HttpStatusCode.OK, permUpdate.StatusCode);
        var permBody = await permUpdate.Content.ReadFromJsonAsync<UserEffectivePermissionsDto>();
        Assert.Contains(PermissionCodes.QuotationsCreate, permBody!.EffectivePermissions);

        // 7. Admin resets employee access -> revokes prior sessions, new password works
        var resetResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/employees/{created.Id}/reset-access",
            new ResetEmployeeAccessRequest("Maya@Reset2026!", RevokeActiveSessions: true));
        Assert.Equal(HttpStatusCode.NoContent, resetResp.StatusCode);

        var oldJwtCheck = await empClient.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, oldJwtCheck.StatusCode);

        var newLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(newEmpEmail, "Maya@Reset2026!"));
        Assert.Equal(HttpStatusCode.OK, newLogin.StatusCode);
        var newTokens = await newLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();

        // 8. Admin deactivates employee -> immediate token invalidation & login rejection
        var deactivateResp = await adminClient.PatchAsJsonAsync(
            $"/api/v1/employees/{created.Id}/status",
            new ChangeEmployeeStatusRequest(AccountStatus.Deactivated, EmployeeStatus.Deactivated, "Offboarded"));
        Assert.Equal(HttpStatusCode.OK, deactivateResp.StatusCode);

        using var deactivatedClient = factory.CreateClient();
        deactivatedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", newTokens!.AccessToken);
        var afterDeactivate = await deactivatedClient.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, afterDeactivate.StatusCode);

        var reloginAfterDeactivate = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(newEmpEmail, "Maya@Reset2026!"));
        Assert.Equal(HttpStatusCode.Forbidden, reloginAfterDeactivate.StatusCode);
    }
}
