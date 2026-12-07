using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Common;
using AstroX.Application.Meetings.Contracts;
using AstroX.Application.Reminders.Contracts;
using AstroX.Domain.Enums;
using AstroX.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class MeetingAndReminderIntegrationTests(AstroXWebApplicationFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Meeting_VersionedNotes_TaskConversion_And_ReminderLifecycle_Should_Work()
    {
        var adminLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword));
        var adminTokens = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(adminTokens);

        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminTokens!.AccessToken);

        // 1. Schedule meeting
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var createMeetingResp = await adminClient.PostAsJsonAsync("/api/v1/meetings", new SaveMeetingRequest(
            "Q1 Performance Strategy Kickoff",
            "Align on Meta Ads & Google Ads budget",
            null,
            null,
            null,
            today.AddDays(1),
            new TimeOnly(10, 30),
            new TimeOnly(11, 30),
            "Google Meet",
            MeetingType.OnlineMeeting,
            adminTokens.User.EmployeeId,
            "Review KPIs and creative calendar",
            "https://meet.google.com/abc-defg-hij",
            30));

        Assert.Equal(HttpStatusCode.Created, createMeetingResp.StatusCode);
        var meeting = await createMeetingResp.Content.ReadFromJsonAsync<MeetingDetailDto>();
        Assert.NotNull(meeting);
        Assert.Equal("Scheduled", meeting!.Status);

        // 2. Reschedule meeting
        var reschedResp = await adminClient.PatchAsJsonAsync(
            $"/api/v1/meetings/{meeting.Id}/reschedule",
            new RescheduleMeetingRequest(today.AddDays(2), new TimeOnly(14, 0), new TimeOnly(15, 0)));
        Assert.Equal(HttpStatusCode.OK, reschedResp.StatusCode);
        var resched = await reschedResp.Content.ReadFromJsonAsync<MeetingDetailDto>();
        Assert.Equal("Rescheduled", resched!.Status);

        // 3. Add two versions of meeting notes
        var noteV1Resp = await adminClient.PostAsJsonAsync(
            $"/api/v1/meetings/{meeting.Id}/notes",
            new AddMeetingNoteRequest(
                "Initial summary",
                "Discussed funnel strategy",
                "Client wants 3x ROAS",
                "Approve ₹50k test budget",
                "Landing page + 6 creatives",
                "Prepare creative brief by Friday",
                adminTokens.User.EmployeeId,
                today.AddDays(9)));
        Assert.Equal(HttpStatusCode.Created, noteV1Resp.StatusCode);
        var noteV1 = await noteV1Resp.Content.ReadFromJsonAsync<MeetingNoteDto>();
        Assert.Equal(1, noteV1!.VersionNumber);
        Assert.True(noteV1.IsLatest);

        var noteV2Resp = await adminClient.PostAsJsonAsync(
            $"/api/v1/meetings/{meeting.Id}/notes",
            new AddMeetingNoteRequest(
                "Updated summary with approved scope",
                "Finalized funnel strategy",
                "Client wants 3x ROAS + WhatsApp automation",
                "Approve ₹75k test budget",
                "Landing page + 10 creatives",
                "Build landing page wireframe",
                adminTokens.User.EmployeeId,
                today.AddDays(9)));
        Assert.Equal(HttpStatusCode.Created, noteV2Resp.StatusCode);
        var noteV2 = await noteV2Resp.Content.ReadFromJsonAsync<MeetingNoteDto>();
        Assert.Equal(2, noteV2!.VersionNumber);
        Assert.True(noteV2.IsLatest);

        var history = await adminClient.GetFromJsonAsync<IReadOnlyList<MeetingNoteDto>>($"/api/v1/meetings/{meeting.Id}/notes");
        Assert.Equal(2, history!.Count);
        Assert.False(history.First(n => n.VersionNumber == 1).IsLatest);

        // 4. Convert meeting note action item into a real Task
        var convResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/meetings/{meeting.Id}/notes/{noteV2.Id}/convert-to-task",
            new ConvertMeetingNoteToTaskRequest(
                "Build landing page wireframe",
                null,
                adminTokens.User.EmployeeId,
                TaskPriority.High,
                DateTime.UtcNow.AddDays(3)));
        Assert.Equal(HttpStatusCode.Created, convResp.StatusCode);
        var convPayload = await convResp.Content.ReadFromJsonAsync<Dictionary<string, Guid>>();
        var taskId = convPayload!["taskId"];

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AstroXDbContext>();
            var savedTask = await db.Tasks.FirstOrDefaultAsync(t => t.Id == taskId);
            Assert.NotNull(savedTask);
            Assert.Equal(noteV2.Id, savedTask!.SourceMeetingNoteId);
        }

        // 5. Reminder creation, snooze, repeating completion, and backend dispatch
        var createRemResp = await adminClient.PostAsJsonAsync("/api/v1/reminders", new SaveReminderRequest(
            "Call client for creative approval",
            "Confirm reel hooks",
            ReminderCategory.ClientFollowUp,
            DateTime.UtcNow.AddMinutes(-5),
            RepeatFrequency.Weekly));
        Assert.Equal(HttpStatusCode.Created, createRemResp.StatusCode);
        var rem = await createRemResp.Content.ReadFromJsonAsync<ReminderDto>();
        Assert.NotNull(rem);

        // Run backend dispatch method directly and verify Notification persisted
        using (var scope = factory.Services.CreateScope())
        {
            var remRepo = scope.ServiceProvider.GetRequiredService<IReminderRepository>();
            var count = await remRepo.DispatchDueRemindersAsync(DateTime.UtcNow, CancellationToken.None);
            Assert.True(count >= 1);
        }

        var snoozeResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/reminders/{rem!.Id}/snooze",
            new SnoozeReminderRequest(30));
        Assert.Equal(HttpStatusCode.OK, snoozeResp.StatusCode);
        var snoozed = await snoozeResp.Content.ReadFromJsonAsync<ReminderDto>();
        Assert.Equal("Snoozed", snoozed!.Status);

        var completeResp = await adminClient.PostAsync($"/api/v1/reminders/{rem.Id}/complete", null);
        Assert.Equal(HttpStatusCode.OK, completeResp.StatusCode);
        var completed = await completeResp.Content.ReadFromJsonAsync<ReminderDto>();
        Assert.Equal("Completed", completed!.Status);

        // Weekly repeat should have created the next pending occurrence
        var remList = await adminClient.GetFromJsonAsync<PagedResult<ReminderDto>>("/api/v1/reminders");
        Assert.Contains(remList!.Items, r => r.Title == "Call client for creative approval" && r.Status == "Pending");
    }
}
