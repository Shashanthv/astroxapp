using AstroX.Application.Common;
using AstroX.Application.Quotations.Contracts;
using AstroX.Domain.Entities.Commercial;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class QuotationRepository(AstroXDbContext db) : IQuotationRepository
{
    public async Task<PagedResult<QuotationSummaryDto>> SearchAsync(
        QuotationListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken)
    {
        var q = db.Quotations
            .AsNoTracking()
            .Include(x => x.AssignedEmployee)
            .AsQueryable();

        if (!canViewAll)
        {
            var empId = currentEmployeeId ?? Guid.Empty;
            q = q.Where(x => x.AssignedEmployeeId == empId);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{query.Search.Trim()}%";
            q = q.Where(x =>
                EF.Functions.ILike(x.QuotationNumber, term) ||
                EF.Functions.ILike(x.ClientNameSnapshot, term));
        }

        if (query.Status.HasValue) q = q.Where(x => x.Status == query.Status.Value);
        if (query.ClientId.HasValue) q = q.Where(x => x.ClientId == query.ClientId.Value);
        if (query.LeadId.HasValue) q = q.Where(x => x.LeadId == query.LeadId.Value);

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .OrderByDescending(x => x.QuotationDate)
            .ThenByDescending(x => x.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(x => new QuotationSummaryDto(
                x.Id,
                x.QuotationNumber,
                x.QuotationDate,
                x.ExpiryDate,
                x.ClientId,
                x.LeadId,
                x.ClientNameSnapshot,
                x.Status.ToString(),
                x.Subtotal,
                x.DiscountTotal,
                x.TaxTotal,
                x.CustomCharges,
                x.GrandTotal,
                x.AssignedEmployeeId,
                x.AssignedEmployee != null ? x.AssignedEmployee.FullName : null,
                x.CreatedAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<QuotationSummaryDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<QuotationDetailDto?> GetDetailByIdAsync(Guid quotationId, CancellationToken cancellationToken)
    {
        var q = await db.Quotations
            .AsNoTracking()
            .Include(x => x.AssignedEmployee)
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == quotationId, cancellationToken);

        if (q is null) return null;

        return new QuotationDetailDto(
            q.Id,
            q.QuotationNumber,
            q.QuotationDate,
            q.ExpiryDate,
            q.ClientId,
            q.LeadId,
            q.ClientNameSnapshot,
            q.ClientAddressSnapshot,
            q.ClientGstSnapshot,
            q.Status.ToString(),
            q.Subtotal,
            q.DiscountTotal,
            q.TaxTotal,
            q.CustomCharges,
            q.GrandTotal,
            q.PaymentTerms,
            q.ProjectTimeline,
            q.AdditionalNotes,
            q.TermsAndConditions,
            q.AssignedEmployeeId,
            q.AssignedEmployee?.FullName,
            q.Items
                .OrderBy(i => i.DisplayOrder)
                .Select(i => new QuotationItemDto(
                    i.Id,
                    i.ServiceId,
                    i.ServicePackageId,
                    i.ItemName,
                    i.Description,
                    i.Quantity,
                    i.UnitPrice,
                    i.DiscountPercentage,
                    i.DiscountAmount,
                    i.GstPercentage,
                    i.TaxAmount,
                    i.LineTotal,
                    i.DisplayOrder))
                .ToList(),
            q.CreatedAt,
            q.UpdatedAt);
    }

    public Task<Quotation?> GetTrackedWithItemsAsync(Guid quotationId, CancellationToken cancellationToken) =>
        db.Quotations
            .Include(x => x.Items)
            .FirstOrDefaultAsync(x => x.Id == quotationId, cancellationToken);

    public async Task<string> GenerateNextQuotationNumberAsync(CancellationToken cancellationToken)
    {
        var settings = await db.CompanySettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        var prefix = string.IsNullOrWhiteSpace(settings?.QuotationPrefix) ? "AX-QT" : settings.QuotationPrefix.Trim();
        var yearPrefix = $"{prefix}-{DateTime.UtcNow:yyyy}-";

        var numbers = await db.Quotations
            .IgnoreQueryFilters()
            .Where(q => q.QuotationNumber.StartsWith(yearPrefix))
            .Select(q => q.QuotationNumber)
            .ToListAsync(cancellationToken);

        var max = 0;
        foreach (var numStr in numbers)
        {
            if (int.TryParse(numStr[yearPrefix.Length..], out var n) && n > max)
                max = n;
        }

        return $"{yearPrefix}{(max + 1):D4}";
    }

    public async Task<(string Name, string? Address, string? Gst)?> GetClientSnapshotAsync(
        Guid clientId,
        CancellationToken cancellationToken)
    {
        var client = await db.Clients
            .AsNoTracking()
            .Where(c => c.Id == clientId)
            .Select(c => new { c.BusinessName, c.BusinessAddress, c.GstNumber })
            .FirstOrDefaultAsync(cancellationToken);

        return client is null ? null : (client.BusinessName, client.BusinessAddress, client.GstNumber);
    }

    public async Task<(string Name, string? Address, string? Gst)?> GetLeadSnapshotAsync(
        Guid leadId,
        CancellationToken cancellationToken)
    {
        var lead = await db.Leads
            .AsNoTracking()
            .Where(l => l.Id == leadId)
            .Select(l => new { l.BusinessName, l.BusinessAddress })
            .FirstOrDefaultAsync(cancellationToken);

        return lead is null ? null : (lead.BusinessName, lead.BusinessAddress, null);
    }

    public async Task AddAsync(Quotation quotation, CancellationToken cancellationToken) =>
        await db.Quotations.AddAsync(quotation, cancellationToken);

    public async Task ReplaceItemsAsync(
        Guid quotationId,
        IReadOnlyList<QuotationItem> items,
        CancellationToken cancellationToken)
    {
        var existing = await db.QuotationItems
            .Where(i => i.QuotationId == quotationId)
            .ToListAsync(cancellationToken);
        db.QuotationItems.RemoveRange(existing);
        await db.QuotationItems.AddRangeAsync(items, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
