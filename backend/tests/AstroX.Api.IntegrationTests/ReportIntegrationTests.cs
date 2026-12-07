using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using AstroX.Application.Reports.Contracts;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class ReportIntegrationTests(AstroXWebApplicationFactory factory)
    : IClassFixture<AstroXWebApplicationFactory>
{
    [Fact]
    public async Task All_Eleven_Reports_And_Pdf_Excel_Exports_Work_And_Enforce_Rbac()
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

        // Employee without reports.view.* permissions gets 403 Forbidden
        var forbiddenSales = await empClient.GetAsync($"/api/v1/reports/{BusinessReportType.RevenueSummary}");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenSales.StatusCode);

        var forbiddenPerf = await empClient.GetAsync($"/api/v1/reports/{BusinessReportType.EmployeePerformance}");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenPerf.StatusCode);

        var forbiddenAudit = await empClient.GetAsync("/api/v1/settings/activity-logs");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenAudit.StatusCode);

        // Verify all 11 report types execute cleanly against PostgreSQL
        foreach (var reportType in Enum.GetValues<BusinessReportType>())
        {
            var res = await adminClient.GetAsync($"/api/v1/reports/{reportType}");
            res.EnsureSuccessStatusCode();
            var dto = await res.Content.ReadFromJsonAsync<ReportResponseDto>();
            Assert.NotNull(dto);
            Assert.Equal(reportType.ToString(), dto!.ReportType);
            Assert.NotEmpty(dto.Columns);
        }

        // Verify PDF export produces valid PDF header
        var pdfRes = await adminClient.GetAsync($"/api/v1/reports/{BusinessReportType.EmployeePerformance}/export?format=pdf");
        pdfRes.EnsureSuccessStatusCode();
        Assert.Equal("application/pdf", pdfRes.Content.Headers.ContentType?.MediaType);
        var pdfBytes = await pdfRes.Content.ReadAsByteArrayAsync();
        Assert.True(pdfBytes.Length > 500);
        Assert.Equal((byte)'%', pdfBytes[0]);
        Assert.Equal((byte)'P', pdfBytes[1]);
        Assert.Equal((byte)'D', pdfBytes[2]);
        Assert.Equal((byte)'F', pdfBytes[3]);

        // Verify Excel (.xlsx) export produces valid OpenXML zip signature ('PK')
        var xlsxRes = await adminClient.GetAsync($"/api/v1/reports/{BusinessReportType.RevenueSummary}/export?format=xlsx");
        xlsxRes.EnsureSuccessStatusCode();
        Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsxRes.Content.Headers.ContentType?.MediaType);
        var xlsxBytes = await xlsxRes.Content.ReadAsByteArrayAsync();
        Assert.True(xlsxBytes.Length > 1000);
        Assert.Equal((byte)'P', xlsxBytes[0]);
        Assert.Equal((byte)'K', xlsxBytes[1]);

        // Verify Admin activity logs endpoint returns recent audit trail entries
        var logsRes = await adminClient.GetAsync("/api/v1/settings/activity-logs");
        logsRes.EnsureSuccessStatusCode();
        using var logsJson = JsonDocument.Parse(await logsRes.Content.ReadAsStringAsync());
        Assert.True(logsJson.RootElement.GetProperty("items").GetArrayLength() >= 2);
    }

    private static async Task<string> LoginAsync(HttpClient client, string email, string password)
    {
        var res = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password });
        res.EnsureSuccessStatusCode();
        using var json = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("accessToken").GetString()!;
    }
}
