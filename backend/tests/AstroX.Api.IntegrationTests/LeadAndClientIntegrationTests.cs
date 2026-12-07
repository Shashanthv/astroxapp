using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Clients.Contracts;
using AstroX.Application.Common;
using AstroX.Application.Leads.Contracts;
using AstroX.Domain.Enums;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class LeadAndClientIntegrationTests(AstroXWebApplicationFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Lead_Lifecycle_DuplicateDetection_Conversion_And_ClientTimeline_Should_Work()
    {
        var adminLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword));
        var adminTokens = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(adminTokens);

        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminTokens!.AccessToken);

        // 1. Fetch lead sources
        var sources = await adminClient.GetFromJsonAsync<IReadOnlyList<LeadSourceDto>>("/api/v1/leads/sources");
        Assert.NotNull(sources);
        Assert.True(sources!.Count >= 9);
        var igSource = sources.First(s => s.Code == "INSTAGRAM");

        // 2. Create lead
        var uniquePhone = $"+9197{Random.Shared.Next(10000000, 99999999)}";
        var createResp = await adminClient.PostAsJsonAsync("/api/v1/leads", new CreateLeadRequest(
            "Nova Aesthetics Studio",
            "Kavya Menon",
            uniquePhone,
            uniquePhone,
            "kavya@novaaesthetics.in",
            "Healthcare & Beauty",
            "https://novaaesthetics.in",
            "Indiranagar, Bengaluru",
            "Bengaluru",
            igSource.Id,
            120000m,
            LeadPriority.High,
            adminTokens.User.EmployeeId,
            LeadStatus.New,
            DateTime.UtcNow.AddDays(2),
            "Interested in Meta Ads & Instagram Reels package"));

        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var lead = await createResp.Content.ReadFromJsonAsync<LeadDetailDto>();
        Assert.NotNull(lead);
        Assert.StartsWith("AX-LD-", lead!.LeadCode);

        // 3. Duplicate detection returns 409 unless IgnoreDuplicateWarning = true
        var dupCheck = await adminClient.GetFromJsonAsync<IReadOnlyList<DuplicateLeadMatchDto>>(
            $"/api/v1/leads/check-duplicates?phoneNumber={Uri.EscapeDataString(uniquePhone)}");
        Assert.NotNull(dupCheck);
        Assert.Single(dupCheck!);

        var dupCreate = await adminClient.PostAsJsonAsync("/api/v1/leads", new CreateLeadRequest(
            "Nova Aesthetics Studio",
            "Kavya Menon",
            uniquePhone,
            null,
            null,
            null,
            null,
            null,
            null,
            igSource.Id,
            null,
            LeadPriority.Medium,
            null,
            LeadStatus.New,
            null,
            null));
        Assert.Equal(HttpStatusCode.Conflict, dupCreate.StatusCode);

        // 4. Add follow-up and move Kanban status
        var followUpResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/leads/{lead.Id}/follow-up",
            new AddLeadFollowUpRequest("Discovery Call Completed", "Client requested proposal for 3 months.", DateTime.UtcNow.AddDays(1)));
        Assert.Equal(HttpStatusCode.OK, followUpResp.StatusCode);

        var statusResp = await adminClient.PatchAsJsonAsync(
            $"/api/v1/leads/{lead.Id}/status",
            new ChangeLeadStatusRequest(LeadStatus.ProposalSent, "Sent deck via WhatsApp"));
        Assert.Equal(HttpStatusCode.OK, statusResp.StatusCode);
        var updatedLead = await statusResp.Content.ReadFromJsonAsync<LeadDetailDto>();
        Assert.Equal("ProposalSent", updatedLead!.Status);
        Assert.True(updatedLead.Activities.Count >= 3);

        // 5. Convert lead to client
        var convertResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/leads/{lead.Id}/convert",
            new ConvertLeadToClientRequest("29ABCDE1234F1Z5", "Aesthetics & Wellness"));
        Assert.Equal(HttpStatusCode.OK, convertResp.StatusCode);
        var convertPayload = await convertResp.Content.ReadFromJsonAsync<Dictionary<string, Guid>>();
        var clientId = convertPayload!["clientId"];

        // 6. Client profile, additional contact, note, and timeline aggregation
        var clientDetail = await adminClient.GetFromJsonAsync<ClientDetailDto>($"/api/v1/clients/{clientId}");
        Assert.NotNull(clientDetail);
        Assert.StartsWith("AX-CL-", clientDetail!.ClientCode);
        Assert.Single(clientDetail.Contacts);
        Assert.Equal(lead.Id, clientDetail.OriginLeadId);

        var addContactResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/clients/{clientId}/contacts",
            new AddClientContactRequest("Arjun Menon", "Co-Founder", "arjun@novaaesthetics.in", "+919800112233", null, false));
        Assert.Equal(HttpStatusCode.Created, addContactResp.StatusCode);

        var addNoteResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/clients/{clientId}/notes",
            new AddClientNoteRequest("Onboarding Kickoff", "Brand guidelines received."));
        Assert.Equal(HttpStatusCode.NoContent, addNoteResp.StatusCode);

        var timeline = await adminClient.GetFromJsonAsync<IReadOnlyList<ClientTimelineEntryDto>>(
            $"/api/v1/clients/{clientId}/timeline");
        Assert.NotNull(timeline);
        Assert.Contains(timeline!, t => t.Category == "LeadHistory");
        Assert.Contains(timeline!, t => t.Category == "Note" && t.Description!.Contains("Onboarding Kickoff"));

        // Verify list endpoint
        var clientsPage = await adminClient.GetFromJsonAsync<PagedResult<ClientSummaryDto>>("/api/v1/clients?search=Nova");
        Assert.NotNull(clientsPage);
        Assert.Contains(clientsPage!.Items, c => c.Id == clientId);
    }
}
