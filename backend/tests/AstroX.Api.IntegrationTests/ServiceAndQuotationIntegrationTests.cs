using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Quotations.Contracts;
using AstroX.Application.Services.Contracts;
using AstroX.Domain.Enums;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class ServiceAndQuotationIntegrationTests(AstroXWebApplicationFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task DynamicService_Packages_QuotationCalculation_Duplicate_And_Pdf_Should_Work()
    {
        var adminLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword));
        var adminTokens = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();
        Assert.NotNull(adminTokens);

        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminTokens!.AccessToken);

        // 1. Create dynamic service with 2 pricing packages
        var createServiceResp = await adminClient.PostAsJsonAsync("/api/v1/services", new SaveServiceRequest(
            "Meta Ads Management",
            "Performance Marketing",
            "Full-funnel Instagram & Facebook ad management",
            "Includes creatives, audience testing, pixel tracking, and weekly optimization.",
            PricingModel.Monthly,
            25000m,
            0m,
            18m,
            BillingFrequency.Monthly,
            "Monthly Retainer",
            "12 Ad Creatives, A/B Testing, Weekly Reporting",
            "50% advance, 50% on campaign launch",
            null,
            true,
            [
                new SaveServicePackageRequest("Starter Growth", "Up to ₹50k ad spend", 25000m, 0m, BillingFrequency.Monthly, "1 Month", "6 creatives", true, 1),
                new SaveServicePackageRequest("Scale Pro", "Unlimited ad spend scaling", 45000m, 10m, BillingFrequency.Monthly, "1 Month", "18 creatives + UGC", true, 2)
            ]));

        Assert.Equal(HttpStatusCode.Created, createServiceResp.StatusCode);
        var service = await createServiceResp.Content.ReadFromJsonAsync<ServiceDto>();
        Assert.NotNull(service);
        Assert.Equal(2, service!.Packages.Count);

        // 2. Create quotation using catalogue package + custom line item
        var scalePkg = service.Packages.First(p => p.PackageName == "Scale Pro");
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        var createQuotResp = await adminClient.PostAsJsonAsync("/api/v1/quotations", new SaveQuotationRequest(
            today,
            today.AddDays(15),
            null,
            null,
            "Apex Fitness Studio",
            "Koramangala, Bengaluru",
            "29AAAAA0000A1Z5",
            2000m,
            "50% advance, 50% on delivery",
            "4 weeks",
            "Includes onboarding workshop",
            "Validity 15 days",
            SaveAsDraft: true,
            Items:
            [
                new SaveQuotationItemRequest(service.Id, scalePkg.Id, "Meta Ads — Scale Pro", "Monthly retainer", 1m, 45000m, 10m, 18m),
                new SaveQuotationItemRequest(null, null, "Custom Landing Page Funnel", "High-converting React landing page", 1m, 15000m, 0m, 18m)
            ]));

        Assert.Equal(HttpStatusCode.Created, createQuotResp.StatusCode);
        var quot = await createQuotResp.Content.ReadFromJsonAsync<QuotationDetailDto>();
        Assert.NotNull(quot);
        Assert.StartsWith("AX-QT-", quot!.QuotationNumber);
        // Scale Pro: 45000 - 4500 (10%) = 40500 + 7290 GST = 47790
        // Custom: 15000 + 2700 GST = 17700
        // CustomCharges: 2000 -> GrandTotal = 67490
        Assert.Equal(60000m, quot.Subtotal);
        Assert.Equal(4500m, quot.DiscountTotal);
        Assert.Equal(9990m, quot.TaxTotal);
        Assert.Equal(67490m, quot.GrandTotal);

        // 3. Duplicate quotation
        var dupResp = await adminClient.PostAsync($"/api/v1/quotations/{quot.Id}/duplicate", null);
        Assert.Equal(HttpStatusCode.Created, dupResp.StatusCode);
        var dupQuot = await dupResp.Content.ReadFromJsonAsync<QuotationDetailDto>();
        Assert.NotNull(dupQuot);
        Assert.NotEqual(quot.QuotationNumber, dupQuot!.QuotationNumber);
        Assert.Equal("Draft", dupQuot.Status);

        // 4. Transition status to Sent & generate real PDF
        var statusResp = await adminClient.PatchAsJsonAsync(
            $"/api/v1/quotations/{quot.Id}/status",
            new ChangeQuotationStatusRequest(QuotationStatus.Sent));
        Assert.Equal(HttpStatusCode.OK, statusResp.StatusCode);

        var pdfResp = await adminClient.GetAsync($"/api/v1/quotations/{quot.Id}/pdf");
        Assert.Equal(HttpStatusCode.OK, pdfResp.StatusCode);
        Assert.Equal("application/pdf", pdfResp.Content.Headers.ContentType?.MediaType);
        var pdfBytes = await pdfResp.Content.ReadAsByteArrayAsync();
        Assert.True(pdfBytes.Length > 1000);
        // Valid PDF header "%PDF-"
        Assert.Equal((byte)'%', pdfBytes[0]);
        Assert.Equal((byte)'P', pdfBytes[1]);
        Assert.Equal((byte)'D', pdfBytes[2]);
        Assert.Equal((byte)'F', pdfBytes[3]);
    }
}
