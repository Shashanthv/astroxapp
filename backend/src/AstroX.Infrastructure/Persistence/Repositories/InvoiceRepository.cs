using AstroX.Application.Common;
using AstroX.Application.Invoices.Contracts;
using AstroX.Domain.Entities.Commercial;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class InvoiceRepository(AstroXDbContext db) : IInvoiceRepository
{
    public async Task<PagedResult<InvoiceSummaryDto>> SearchAsync(
        InvoiceListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken)
    {
        var q = db.Invoices
            .AsNoTracking()
            .Include(i => i.Client)
            .AsQueryable();

        if (!canViewAll)
        {
            var empId = currentEmployeeId ?? Guid.Empty;
            q = q.Where(i => i.Client.AssignedAccountManagerId == empId);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{query.Search.Trim()}%";
            q = q.Where(i =>
                EF.Functions.ILike(i.InvoiceNumber, term) ||
                EF.Functions.ILike(i.ClientNameSnapshot, term));
        }

        if (query.Status.HasValue) q = q.Where(i => i.Status == query.Status.Value);
        if (query.ClientId.HasValue) q = q.Where(i => i.ClientId == query.ClientId.Value);

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .OrderByDescending(i => i.InvoiceDate)
            .ThenByDescending(i => i.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(i => new InvoiceSummaryDto(
                i.Id,
                i.InvoiceNumber,
                i.InvoiceDate,
                i.DueDate,
                i.ClientId,
                i.ClientNameSnapshot,
                i.Status.ToString(),
                i.TotalAmount,
                i.AmountPaid,
                i.BalanceDue,
                i.IsInterState,
                i.CreatedAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<InvoiceSummaryDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<InvoiceDetailDto?> GetDetailByIdAsync(Guid invoiceId, CancellationToken cancellationToken)
    {
        var inv = await db.Invoices
            .AsNoTracking()
            .Include(i => i.Items)
            .Include(i => i.Payments).ThenInclude(p => p.RecordedByEmployee)
            .FirstOrDefaultAsync(i => i.Id == invoiceId, cancellationToken);

        if (inv is null) return null;

        return new InvoiceDetailDto(
            inv.Id,
            inv.InvoiceNumber,
            inv.InvoiceDate,
            inv.DueDate,
            inv.ClientId,
            inv.QuotationId,
            inv.ClientNameSnapshot,
            inv.BillingAddressSnapshot,
            inv.ClientGstSnapshot,
            inv.PlaceOfSupplyStateCode,
            inv.IsInterState,
            inv.Status.ToString(),
            inv.Subtotal,
            inv.DiscountTotal,
            inv.TaxableAmount,
            inv.CgstTotal,
            inv.SgstTotal,
            inv.IgstTotal,
            inv.TotalAmount,
            inv.AmountPaid,
            inv.BalanceDue,
            inv.PaymentInstructions,
            inv.BankDetailsSnapshot,
            inv.UpiIdSnapshot,
            inv.Notes,
            inv.TermsAndConditions,
            inv.IssuedAt,
            inv.CancelledAt,
            inv.CancellationReason,
            inv.SupersededByInvoiceId,
            inv.Items
                .OrderBy(x => x.DisplayOrder)
                .Select(x => new InvoiceItemDto(
                    x.Id,
                    x.ServiceId,
                    x.ItemName,
                    x.Description,
                    x.HsnSacCode,
                    x.Quantity,
                    x.UnitPrice,
                    x.DiscountAmount,
                    x.TaxableAmount,
                    x.GstPercentage,
                    x.CgstAmount,
                    x.SgstAmount,
                    x.IgstAmount,
                    x.LineTotal,
                    x.DisplayOrder))
                .ToList(),
            inv.Payments
                .OrderByDescending(p => p.PaymentDate)
                .Select(p => new PaymentDto(
                    p.Id,
                    p.PaymentReference,
                    p.PaymentDate,
                    p.Amount,
                    p.PaymentMethod.ToString(),
                    p.TransactionId,
                    p.Notes,
                    p.RecordedByEmployee.FullName))
                .ToList(),
            inv.CreatedAt,
            inv.UpdatedAt);
    }

    public Task<Invoice?> GetTrackedWithItemsAndClientAsync(Guid invoiceId, CancellationToken cancellationToken) =>
        db.Invoices
            .Include(i => i.Client)
            .Include(i => i.Items)
            .FirstOrDefaultAsync(i => i.Id == invoiceId, cancellationToken);

    public Task<Client?> GetClientAsync(Guid clientId, CancellationToken cancellationToken) =>
        db.Clients.AsNoTracking().FirstOrDefaultAsync(c => c.Id == clientId, cancellationToken);

    public Task<Quotation?> GetQuotationWithItemsAsync(Guid quotationId, CancellationToken cancellationToken) =>
        db.Quotations.AsNoTracking().Include(q => q.Items).FirstOrDefaultAsync(q => q.Id == quotationId, cancellationToken);

    public async Task<CompanyBillingProfileDto?> GetCompanyBillingProfileAsync(CancellationToken cancellationToken)
    {
        var s = await db.CompanySettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        if (s is null) return null;

        return new CompanyBillingProfileDto(
            s.CompanyName,
            s.LegalName,
            s.GstNumber,
            s.PanNumber,
            s.StateCode,
            s.Address,
            s.Email,
            s.Phone,
            s.BankName,
            s.BankAccountNumber,
            s.IfscCode,
            s.UpiId,
            s.QuotationPrefix,
            s.InvoicePrefix,
            s.DefaultInvoiceTerms,
            s.BrandPrimaryColor,
            s.BrandAccentColor);
    }

    public async Task<IReadOnlyList<TaxSettingDto>> GetTaxSettingsAsync(CancellationToken cancellationToken) =>
        await db.TaxSettings
            .AsNoTracking()
            .Where(t => t.IsActive)
            .OrderByDescending(t => t.IsDefault)
            .ThenBy(t => t.RatePercentage)
            .Select(t => new TaxSettingDto(
                t.Id,
                t.TaxName,
                t.RatePercentage,
                t.CgstPercentage,
                t.SgstPercentage,
                t.IgstPercentage,
                t.HsnSacCode,
                t.IsDefault,
                t.IsActive))
            .ToListAsync(cancellationToken);

    public async Task<string> GenerateNextInvoiceNumberAsync(CancellationToken cancellationToken)
    {
        var settings = await db.CompanySettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        var prefix = string.IsNullOrWhiteSpace(settings?.InvoicePrefix) ? "AX-INV" : settings.InvoicePrefix.Trim();
        var yearPrefix = $"{prefix}-{DateTime.UtcNow:yyyy}-";

        var numbers = await db.Invoices
            .IgnoreQueryFilters()
            .Where(i => i.InvoiceNumber.StartsWith(yearPrefix))
            .Select(i => i.InvoiceNumber)
            .ToListAsync(cancellationToken);

        var max = 0;
        foreach (var nStr in numbers)
        {
            if (int.TryParse(nStr[yearPrefix.Length..], out var n) && n > max)
                max = n;
        }

        return $"{yearPrefix}{(max + 1):D4}";
    }

    public async Task<string> GenerateNextPaymentReferenceAsync(CancellationToken cancellationToken)
    {
        var yearPrefix = $"PAY-{DateTime.UtcNow:yyyy}-";
        var refs = await db.Payments
            .Where(p => p.PaymentReference.StartsWith(yearPrefix))
            .Select(p => p.PaymentReference)
            .ToListAsync(cancellationToken);

        var max = 0;
        foreach (var rStr in refs)
        {
            if (int.TryParse(rStr[yearPrefix.Length..], out var n) && n > max)
                max = n;
        }

        return $"{yearPrefix}{(max + 1):D4}";
    }

    public async Task AddAsync(Invoice invoice, CancellationToken cancellationToken) =>
        await db.Invoices.AddAsync(invoice, cancellationToken);

    public async Task ReplaceItemsAsync(
        Guid invoiceId,
        IReadOnlyList<InvoiceItem> items,
        CancellationToken cancellationToken)
    {
        var existing = await db.InvoiceItems.Where(i => i.InvoiceId == invoiceId).ToListAsync(cancellationToken);
        db.InvoiceItems.RemoveRange(existing);
        await db.InvoiceItems.AddRangeAsync(items, cancellationToken);
    }

    public async Task AddPaymentAsync(Payment payment, CancellationToken cancellationToken) =>
        await db.Payments.AddAsync(payment, cancellationToken);

    public async Task AddNotificationAsync(Notification notification, CancellationToken cancellationToken) =>
        await db.Notifications.AddAsync(notification, cancellationToken);

    public async Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken) =>
        await db.Employees.AsNoTracking()
            .Where(e => e.Id == employeeId)
            .Select(e => (Guid?)e.UserId)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<Guid>> GetAdminUserIdsAsync(CancellationToken cancellationToken) =>
        await db.UserRoles
            .AsNoTracking()
            .Where(ur => ur.Role.NormalizedName == RoleNames.Admin.ToUpperInvariant())
            .Select(ur => ur.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);

    public async Task<int> MarkOverdueInvoicesAsync(DateOnly today, DateTime utcNow, CancellationToken cancellationToken)
    {
        var overdueCandidates = await db.Invoices
            .Include(i => i.Client)
            .Where(i => (i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid) &&
                        i.DueDate < today &&
                        i.BalanceDue > 0)
            .ToListAsync(cancellationToken);

        if (overdueCandidates.Count == 0)
            return 0;

        var adminIds = await GetAdminUserIdsAsync(cancellationToken);

        foreach (var inv in overdueCandidates)
        {
            db.Entry(inv).Property(x => x.Status).CurrentValue = InvoiceStatus.Overdue;
            inv.UpdatedAt = utcNow;

            var recipients = new HashSet<Guid>(adminIds);
            if (inv.Client.AssignedAccountManagerId.HasValue)
            {
                var mgrUserId = await GetUserIdByEmployeeIdAsync(inv.Client.AssignedAccountManagerId.Value, cancellationToken);
                if (mgrUserId.HasValue)
                    recipients.Add(mgrUserId.Value);
            }

            foreach (var uid in recipients)
            {
                await db.Notifications.AddAsync(new Notification
                {
                    RecipientUserId = uid,
                    Type = NotificationType.PaymentOverdue,
                    Title = "Invoice Overdue",
                    Message = $"Invoice {inv.InvoiceNumber} ({inv.ClientNameSnapshot}) is overdue. Balance due: ₹{inv.BalanceDue:N2}.",
                    RelatedEntityType = "Invoice",
                    RelatedEntityId = inv.Id,
                    CreatedAt = utcNow,
                    UpdatedAt = utcNow
                }, cancellationToken);
            }
        }

        await db.SaveChangesAsync(cancellationToken);
        return overdueCandidates.Count;
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
