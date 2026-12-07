using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AstroX.Application.Notifications.Contracts;
using AstroX.Application.Tasks.Contracts;
using AstroX.Domain.Enums;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class TaskAndNotificationIntegrationTests(AstroXWebApplicationFactory factory)
    : IClassFixture<AstroXWebApplicationFactory>
{
    [Fact]
    public async Task Tasks_And_NotificationCenter_Enforce_Rbac_And_Review_Flow()
    {
        using var adminClient = factory.CreateClient();
        var adminToken = await LoginAsync(
            adminClient,
            AstroXWebApplicationFactory.AdminEmail,
            AstroXWebApplicationFactory.AdminPassword);
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        using var empClient = factory.CreateClient();
        var empToken = await LoginAsync(
            empClient,
            AstroXWebApplicationFactory.EmployeeEmail,
            AstroXWebApplicationFactory.EmployeePassword);
        empClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", empToken);

        // Fetch employee record ID
        var meRes = await empClient.GetAsync("/api/v1/auth/me");
        meRes.EnsureSuccessStatusCode();
        using var meJson = JsonDocument.Parse(await meRes.Content.ReadAsStringAsync());
        var empId = meJson.RootElement.GetProperty("employeeId").GetGuid();

        // Employee without tasks.assign cannot create/assign tasks
        var forbiddenCreate = await empClient.PostAsJsonAsync("/api/v1/tasks", new
        {
            title = "Unauthorized task",
            priority = TaskPriority.Medium,
            assignedEmployeeId = empId
        });
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenCreate.StatusCode);

        // Admin creates task assigned to employee with due date (auto-creates notification + deadline reminder)
        var dueAt = DateTime.UtcNow.AddDays(2);
        var createRes = await adminClient.PostAsJsonAsync("/api/v1/tasks", new
        {
            title = "Launch Meta Retargeting Campaign",
            description = "Configure pixel & upload creatives",
            priority = TaskPriority.High,
            assignedEmployeeId = empId,
            startDateUtc = DateTime.UtcNow,
            dueDateUtc = dueAt
        });
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var createdTask = await createRes.Content.ReadFromJsonAsync<TaskDetailDto>();
        Assert.NotNull(createdTask);
        Assert.Equal("Pending", createdTask!.Status);

        // Employee verifies unread notification arrived for TaskAssigned
        var unreadBefore = await empClient.GetFromJsonAsync<UnreadCountDto>("/api/v1/notifications/unread-count");
        Assert.NotNull(unreadBefore);
        Assert.True(unreadBefore!.UnreadCount >= 1);

        // Employee updates status to InProgress and adds a review comment
        var statusRes = await empClient.PatchAsJsonAsync($"/api/v1/tasks/{createdTask.Id}/status", new
        {
            status = TaskItemStatus.InProgress,
            comment = "Started ad creative assembly"
        });
        statusRes.EnsureSuccessStatusCode();
        var inProgressTask = await statusRes.Content.ReadFromJsonAsync<TaskDetailDto>();
        Assert.Equal("InProgress", inProgressTask!.Status);
        Assert.Single(inProgressTask.Comments);

        var submitReviewRes = await empClient.PostAsJsonAsync($"/api/v1/tasks/{createdTask.Id}/comments", new
        {
            content = "All creatives uploaded — ready for QA review",
            isReviewRequest = true
        });
        Assert.Equal(HttpStatusCode.Created, submitReviewRes.StatusCode);

        var afterCommentDetail = await empClient.GetFromJsonAsync<TaskDetailDto>($"/api/v1/tasks/{createdTask.Id}");
        Assert.Equal("UnderReview", afterCommentDetail!.Status);

        // Employee cannot approve their own review without tasks.assign
        var forbiddenReview = await empClient.PostAsJsonAsync($"/api/v1/tasks/{createdTask.Id}/review", new
        {
            approved = true,
            comment = "Self-approve attempt"
        });
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenReview.StatusCode);

        // Admin approves review -> Completed
        var approveRes = await adminClient.PostAsJsonAsync($"/api/v1/tasks/{createdTask.Id}/review", new
        {
            approved = true,
            comment = "Approved for campaign launch"
        });
        approveRes.EnsureSuccessStatusCode();
        var completedTask = await approveRes.Content.ReadFromJsonAsync<TaskDetailDto>();
        Assert.Equal("Completed", completedTask!.Status);
        Assert.NotNull(completedTask.CompletedAtUtc);

        // Admin sends company-wide announcement
        var annRes = await adminClient.PostAsJsonAsync("/api/v1/notifications/announcements", new
        {
            title = "Q4 Creative Guidelines Updated",
            message = "Please review the new AstroX brand deck before client pitch calls."
        });
        Assert.Equal(HttpStatusCode.Created, annRes.StatusCode);
        var annResult = await annRes.Content.ReadFromJsonAsync<AnnouncementDispatchResultDto>();
        Assert.True(annResult!.RecipientCount >= 2);

        // Employee cannot broadcast announcement
        var forbiddenAnn = await empClient.PostAsJsonAsync("/api/v1/notifications/announcements", new
        {
            title = "Fake broadcast",
            message = "Should fail"
        });
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenAnn.StatusCode);

        // Employee reads notifications, updates preferences, and marks all read
        var prefsRes = await empClient.PutAsJsonAsync("/api/v1/notifications/preferences", new
        {
            pushEnabled = true,
            leadAlerts = true,
            meetingAlerts = true,
            taskAlerts = true,
            billingAlerts = false,
            announcementAlerts = true,
            quietHoursStart = "22:00:00",
            quietHoursEnd = "07:00:00"
        });
        prefsRes.EnsureSuccessStatusCode();
        var updatedPrefs = await prefsRes.Content.ReadFromJsonAsync<NotificationPreferenceDto>();
        Assert.False(updatedPrefs!.BillingAlerts);

        var fetchedPrefs = await empClient.GetFromJsonAsync<NotificationPreferenceDto>("/api/v1/notifications/preferences");
        Assert.False(fetchedPrefs!.BillingAlerts);

        var markAllRes = await empClient.PostAsync("/api/v1/notifications/read-all", null);
        markAllRes.EnsureSuccessStatusCode();
        var afterReadAll = await markAllRes.Content.ReadFromJsonAsync<UnreadCountDto>();
        Assert.Equal(0, afterReadAll!.UnreadCount);
    }

    private static async Task<string> LoginAsync(HttpClient client, string email, string password)
    {
        var res = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password });
        res.EnsureSuccessStatusCode();
        using var json = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("accessToken").GetString()!;
    }
}
