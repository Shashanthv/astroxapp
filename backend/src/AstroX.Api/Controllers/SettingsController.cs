using AstroX.Api.Security;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Invoices.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Security;
using AstroX.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Api.Controllers;

public sealed record UpdateCompanySettingsRequest(
    string CompanyName,
    string LegalName,
    string? GstNumber,
    string? PanNumber,
    string? StateCode,
    string? Address,
    string? Email,
    string? Phone,
    string? BankName,
    string? BankAccountNumber,
    string? IfscCode,
    string? UpiId,
    string QuotationPrefix,
    string InvoicePrefix,
    string? DefaultInvoiceTerms,
    string BrandPrimaryColor,
    string BrandAccentColor);

[Route("api/v1/settings")]
[Authorize]
public sealed class SettingsController(
    AstroXDbContext db,
    IInvoiceService invoiceService,
    IAuditLogger auditLogger) : ApiControllerBase
{
    [HttpGet("company")]
    public async Task<IActionResult> GetCompany(CancellationToken cancellationToken) =>
        ToActionResult(await invoiceService.GetCompanyProfileAsync(cancellationToken));

    [HttpPut("company")]
    [RequirePermission(PermissionCodes.SettingsManage)]
    public async Task<IActionResult> UpdateCompany(
        [FromBody] UpdateCompanySettingsRequest request,
        CancellationToken cancellationToken)
    {
        var setting = await db.CompanySettings.FirstOrDefaultAsync(cancellationToken);
        if (setting is null)
        {
            setting = new CompanySetting();
            await db.CompanySettings.AddAsync(setting, cancellationToken);
        }

        setting.CompanyName = request.CompanyName.Trim();
        setting.LegalName = request.LegalName.Trim();
        setting.GstNumber = request.GstNumber?.Trim().ToUpperInvariant();
        setting.PanNumber = request.PanNumber?.Trim().ToUpperInvariant();
        setting.StateCode = request.StateCode?.Trim();
        setting.Address = request.Address?.Trim();
        setting.Email = request.Email?.Trim();
        setting.Phone = request.Phone?.Trim();
        setting.BankName = request.BankName?.Trim();
        setting.BankAccountNumber = request.BankAccountNumber?.Trim();
        setting.IfscCode = request.IfscCode?.Trim().ToUpperInvariant();
        setting.UpiId = request.UpiId?.Trim();
        setting.QuotationPrefix = string.IsNullOrWhiteSpace(request.QuotationPrefix) ? "AX-QT" : request.QuotationPrefix.Trim();
        setting.InvoicePrefix = string.IsNullOrWhiteSpace(request.InvoicePrefix) ? "AX-INV" : request.InvoicePrefix.Trim();
        setting.DefaultInvoiceTerms = request.DefaultInvoiceTerms?.Trim();
        setting.BrandPrimaryColor = string.IsNullOrWhiteSpace(request.BrandPrimaryColor) ? "#6C47FF" : request.BrandPrimaryColor.Trim();
        setting.BrandAccentColor = string.IsNullOrWhiteSpace(request.BrandAccentColor) ? "#00D2FF" : request.BrandAccentColor.Trim();

        await db.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Settings.CompanyUpdated",
            "CompanySetting",
            setting.Id,
            $"Updated company billing & branding settings for '{setting.CompanyName}'.",
            cancellationToken: cancellationToken);

        return ToActionResult(await invoiceService.GetCompanyProfileAsync(cancellationToken));
    }

    [HttpGet("tax")]
    public async Task<IActionResult> GetTaxSettings(CancellationToken cancellationToken) =>
        ToActionResult(await invoiceService.GetTaxSettingsAsync(cancellationToken));

    [HttpGet("activity-logs")]
    [RequirePermission(PermissionCodes.ActivityLogsView)]
    public async Task<IActionResult> GetActivityLogs(
        [FromQuery] string? entityType = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 200);

        var logs = db.ActivityLogs.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(entityType))
            logs = logs.Where(x => x.EntityType == entityType.Trim());

        var totalCount = await logs.CountAsync(cancellationToken);
        var items = await logs
            .OrderByDescending(x => x.OccurredAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new
            {
                x.Id,
                x.Action,
                x.EntityType,
                x.EntityId,
                x.Summary,
                ActorName = x.Employee != null ? x.Employee.FullName : (x.User != null ? x.User.Email : "System"),
                x.OccurredAt
            })
            .ToListAsync(cancellationToken);

        return Ok(new { items, page, pageSize, totalCount });
    }
}
