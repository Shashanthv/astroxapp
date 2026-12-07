using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AstroX.Api.Controllers;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Clients.Contracts;
using AstroX.Application.Invoices.Contracts;
using AstroX.Domain.Enums;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class InvoiceAndPaymentIntegrationTests(AstroXWebApplicationFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task GstInvoice_Immutability_Payments_Supersede_And_Pdf_Should_Work()
    {
        var adminLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword));
        var adminTokens = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(adminTokens);

        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminTokens!.AccessToken);

        // 1. Configure Company GST & Bank settings (StateCode 29 = Karnataka)
        var settingsResp = await adminClient.PutAsJsonAsync("/api/v1/settings/company", new UpdateCompanySettingsRequest(
            "AstroX Digital Marketing",
            "AstroX Digital Marketing Pvt Ltd",
            "29ABCDE1234F1Z5",
            "ABCDE1234F",
            "29",
            "HSR Layout, Bengaluru",
            "billing@astroxdigital.com",
            "+91 8000000000",
            "HDFC Bank",
            "50200012345678",
            "HDFC0001234",
            "astrox@okhdfcbank",
            "AX-QT",
            "AX-INV",
            "Net 15 days",
            "#6C47FF",
            "#00D2FF"));
        Assert.Equal(HttpStatusCode.OK, settingsResp.StatusCode);

        // 2. Create an inter-state client (StateCode 27 = Maharashtra -> IGST)
        var clientResp = await adminClient.PostAsJsonAsync("/api/v1/clients", new CreateClientRequest(
            "Mumbai Growth Labs",
            "Riya Kapoor",
            "+919820012345",
            null,
            "finance@mumbaigrowth.in",
            null,
            "Andheri West, Mumbai",
            "27XYZAB5678C1Z2",
            "E-Commerce",
            adminTokens.User.EmployeeId,
            null,
            ClientStatus.Active,
            null));
        Assert.Equal(HttpStatusCode.Created, clientResp.StatusCode);
        var client = await clientResp.Content.ReadFromJsonAsync<ClientDetailDto>();

        // 3. Create Draft Invoice
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var draftReq = new SaveInvoiceRequest(
            today,
            today.AddDays(15),
            client!.Id,
            null,
            "27",
            null,
            "NEFT / UPI",
            "Campaign retainer",
            null,
            [
                new SaveInvoiceItemRequest(null, "Google Ads Retainer", "Monthly search & shopping", "998361", 1m, 30000m, 0m, 18m)
            ]);

        var createResp = await adminClient.PostAsJsonAsync("/api/v1/invoices", draftReq);
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var draft = await createResp.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        Assert.NotNull(draft);
        Assert.True(draft!.IsInterState);
        Assert.Equal(5400m, draft.IgstTotal);
        Assert.Equal(0m, draft.CgstTotal);
        Assert.Equal(35400m, draft.TotalAmount);

        // 4. Issue invoice -> becomes immutable
        var issueResp = await adminClient.PostAsync($"/api/v1/invoices/{draft.Id}/issue", null);
        Assert.Equal(HttpStatusCode.OK, issueResp.StatusCode);
        var issued = await issueResp.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        Assert.Equal("Issued", issued!.Status);

        var silentEditResp = await adminClient.PutAsJsonAsync($"/api/v1/invoices/{draft.Id}", draftReq);
        Assert.Equal(HttpStatusCode.BadRequest, silentEditResp.StatusCode);

        // 5. Partial payment then full payment
        var partPay = await adminClient.PostAsJsonAsync(
            $"/api/v1/invoices/{draft.Id}/payments",
            new RecordPaymentRequest(15400m, PaymentMethod.Upi, TransactionId: "UPI-112233"));
        Assert.Equal(HttpStatusCode.OK, partPay.StatusCode);
        var partialInv = await partPay.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        Assert.Equal("PartiallyPaid", partialInv!.Status);
        Assert.Equal(20000m, partialInv.BalanceDue);

        var fullPay = await adminClient.PostAsJsonAsync(
            $"/api/v1/invoices/{draft.Id}/payments",
            new RecordPaymentRequest(20000m, PaymentMethod.BankTransfer, TransactionId: "NEFT-998877"));
        Assert.Equal(HttpStatusCode.OK, fullPay.StatusCode);
        var paidInv = await fullPay.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        Assert.Equal("Paid", paidInv!.Status);
        Assert.Equal(0m, paidInv.BalanceDue);
        Assert.Equal(2, paidInv.Payments.Count);

        // 6. Generate Tax Invoice PDF
        var pdfResp = await adminClient.GetAsync($"/api/v1/invoices/{draft.Id}/pdf");
        Assert.Equal(HttpStatusCode.OK, pdfResp.StatusCode);
        var pdfBytes = await pdfResp.Content.ReadAsByteArrayAsync();
        Assert.True(pdfBytes.Length > 1000);
        Assert.Equal((byte)'%', pdfBytes[0]);

        // 7. Create another issued invoice and supersede it (immutable audit trail)
        var draft2Resp = await adminClient.PostAsJsonAsync("/api/v1/invoices", draftReq);
        var draft2 = await draft2Resp.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        await adminClient.PostAsync($"/api/v1/invoices/{draft2!.Id}/issue", null);

        var supersedeResp = await adminClient.PostAsJsonAsync(
            $"/api/v1/invoices/{draft2.Id}/supersede",
            new SupersedeInvoiceRequest("Updated billing address requested"));
        Assert.Equal(HttpStatusCode.Created, supersedeResp.StatusCode);
        var replacement = await supersedeResp.Content.ReadFromJsonAsync<InvoiceDetailDto>();
        Assert.Equal("Draft", replacement!.Status);

        var originalAfterSupersede = await adminClient.GetFromJsonAsync<InvoiceDetailDto>($"/api/v1/invoices/{draft2.Id}");
        Assert.Equal("Cancelled", originalAfterSupersede!.Status);
        Assert.Equal(replacement.Id, originalAfterSupersede.SupersededByInvoiceId);
    }
}
