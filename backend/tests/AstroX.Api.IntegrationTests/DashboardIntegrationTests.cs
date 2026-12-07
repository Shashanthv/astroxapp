using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Dashboard.Contracts;
using AstroX.Domain.Entities.Commercial;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Enums;
using AstroX.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AstroX.Api.IntegrationTests;

[Collection("AstroXIntegration")]
public sealed class DashboardIntegrationTests(AstroXWebApplicationFactory factory)
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task DashboardSummary_Should_Return_Live_Scoped_Metrics_For_Admin_And_Employee()
    {
        // Seed real domain records directly in PostgreSQL to validate live query calculations
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AstroXDbContext>();
            var adminEmp = await db.Employees.FirstAsync(e => e.EmployeeCode == "AX-EMP-0001");
            var emp = await db.Employees.FirstAsync(e => e.EmployeeCode == "AX-EMP-0002");
            var websiteSource = await db.LeadSources.FirstAsync(s => s.Code == "WEBSITE");

            var leadAdmin = new Lead
            {
                LeadCode = $"AX-LD-{Guid.NewGuid():N}"[..16],
                BusinessName = "Alpha Retail",
                ContactPerson = "Rohan",
                PhoneNumber = "+919800000001",
                LeadSourceId = websiteSource.Id,
                Status = LeadStatus.New,
                EstimatedBudget = 50000m,
                AssignedEmployeeId = adminEmp.Id
            };
            var leadEmp = new Lead
            {
                LeadCode = $"AX-LD-{Guid.NewGuid():N}"[..16],
                BusinessName = "Beta Wellness",
                ContactPerson = "Meera",
                PhoneNumber = "+919800000002",
                LeadSourceId = websiteSource.Id,
                Status = LeadStatus.Won,
                EstimatedBudget = 75000m,
                AssignedEmployeeId = emp.Id
            };
            await db.Leads.AddRangeAsync(leadAdmin, leadEmp);

            var client = new Client
            {
                ClientCode = $"AX-CL-{Guid.NewGuid():N}"[..16],
                BusinessName = "Beta Wellness",
                ContactPerson = "Meera",
                MobileNumber = "+919800000002",
                AssignedAccountManagerId = emp.Id,
                Status = ClientStatus.Active
            };
            await db.Clients.AddAsync(client);

            var invoice = new Invoice
            {
                InvoiceNumber = $"AX-INV-{Guid.NewGuid():N}"[..18],
                InvoiceDate = DateOnly.FromDateTime(DateTime.UtcNow),
                DueDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(10)),
                ClientId = client.Id,
                ClientNameSnapshot = client.BusinessName
            };
            invoice.Items.Add(new InvoiceItem
            {
                InvoiceId = invoice.Id,
                ItemName = "Performance Marketing",
                Quantity = 1,
                UnitPrice = 20000m,
                TaxableAmount = 20000m,
                GstPercentage = 18m,
                CgstAmount = 1800m,
                SgstAmount = 1800m,
                LineTotal = 23600m
            });
            invoice.Issue(adminEmp.UserId);
            invoice.ApplyPayment(10000m, emp.UserId);
            await db.Invoices.AddAsync(invoice);

            await db.Payments.AddAsync(new Payment
            {
                InvoiceId = invoice.Id,
                ClientId = client.Id,
                PaymentReference = $"PAY-{Guid.NewGuid():N}"[..16],
                Amount = 10000m,
                PaymentMethod = PaymentMethod.Upi,
                RecordedByEmployeeId = emp.Id,
                PaymentDate = DateTime.UtcNow
            });

            await db.SaveChangesAsync();
        }

        // Admin view
        var adminLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.AdminEmail, AstroXWebApplicationFactory.AdminPassword));
        var adminTokens = await adminLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();

        using var adminClient = factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminTokens!.AccessToken);

        var adminDashResp = await adminClient.GetAsync("/api/v1/dashboard/summary?preset=ThisMonth");
        Assert.Equal(HttpStatusCode.OK, adminDashResp.StatusCode);
        var adminSummary = await adminDashResp.Content.ReadFromJsonAsync<DashboardSummaryDto>();
        Assert.NotNull(adminSummary);
        Assert.Equal("Admin", adminSummary!.Scope);
        Assert.True(adminSummary.Kpis.TotalLeads >= 2);
        Assert.True(adminSummary.Kpis.MonthlyRevenue >= 10000m);
        Assert.True(adminSummary.Kpis.OutstandingPayments >= 13600m);
        Assert.NotEmpty(adminSummary.EmployeePerformance);

        // Employee personal view
        var empLogin = await _client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest(AstroXWebApplicationFactory.EmployeeEmail, AstroXWebApplicationFactory.EmployeePassword));
        var empTokens = await empLogin.Content.ReadFromJsonAsync<AuthTokenResponse>();

        using var empClient = factory.CreateClient();
        empClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", empTokens!.AccessToken);

        var empDashResp = await empClient.GetAsync("/api/v1/dashboard/summary?preset=ThisMonth");
        Assert.Equal(HttpStatusCode.OK, empDashResp.StatusCode);
        var empSummary = await empDashResp.Content.ReadFromJsonAsync<DashboardSummaryDto>();
        Assert.NotNull(empSummary);
        Assert.Equal("Personal", empSummary!.Scope);
        Assert.Equal(1, empSummary.Kpis.TotalLeads);
        Assert.Equal(1, empSummary.Kpis.ConvertedLeads);
        Assert.Empty(empSummary.EmployeePerformance);
    }
}
