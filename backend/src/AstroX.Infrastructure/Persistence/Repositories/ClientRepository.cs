using AstroX.Application.Clients.Contracts;
using AstroX.Application.Common;
using AstroX.Domain.Entities.Crm;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class ClientRepository(AstroXDbContext db) : IClientRepository
{
    public async Task<PagedResult<ClientSummaryDto>> SearchAsync(
        ClientListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken)
    {
        var q = db.Clients
            .AsNoTracking()
            .Include(c => c.AssignedAccountManager)
            .AsQueryable();

        if (!canViewAll)
        {
            var empId = currentEmployeeId ?? Guid.Empty;
            q = q.Where(c => c.AssignedAccountManagerId == empId);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{query.Search.Trim()}%";
            q = q.Where(c =>
                EF.Functions.ILike(c.BusinessName, term) ||
                EF.Functions.ILike(c.ContactPerson, term) ||
                EF.Functions.ILike(c.MobileNumber, term) ||
                EF.Functions.ILike(c.ClientCode, term) ||
                (c.Email != null && EF.Functions.ILike(c.Email, term)) ||
                (c.Industry != null && EF.Functions.ILike(c.Industry, term)));
        }

        if (query.Status.HasValue) q = q.Where(c => c.Status == query.Status.Value);
        if (query.AssignedAccountManagerId.HasValue && canViewAll)
            q = q.Where(c => c.AssignedAccountManagerId == query.AssignedAccountManagerId.Value);

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .OrderByDescending(c => c.UpdatedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(c => new ClientSummaryDto(
                c.Id,
                c.ClientCode,
                c.BusinessName,
                c.ContactPerson,
                c.MobileNumber,
                c.WhatsAppNumber,
                c.Email,
                c.Industry,
                c.Status.ToString(),
                c.ClientSince,
                c.AssignedAccountManagerId,
                c.AssignedAccountManager != null ? c.AssignedAccountManager.FullName : null))
            .ToListAsync(cancellationToken);

        return new PagedResult<ClientSummaryDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<ClientDetailDto?> GetDetailByIdAsync(Guid clientId, CancellationToken cancellationToken)
    {
        var client = await db.Clients
            .AsNoTracking()
            .Include(c => c.AssignedAccountManager)
            .Include(c => c.Contacts)
            .Include(c => c.ClientServices).ThenInclude(cs => cs.Service)
            .FirstOrDefaultAsync(c => c.Id == clientId, cancellationToken);

        if (client is null) return null;

        var quotations = await db.Quotations
            .AsNoTracking()
            .Where(q => q.ClientId == clientId)
            .OrderByDescending(q => q.QuotationDate)
            .Select(q => new ClientQuotationItemDto(
                q.Id,
                q.QuotationNumber,
                q.QuotationDate,
                q.ExpiryDate,
                q.Status.ToString(),
                q.GrandTotal))
            .ToListAsync(cancellationToken);

        var invoices = await db.Invoices
            .AsNoTracking()
            .Where(i => i.ClientId == clientId)
            .OrderByDescending(i => i.InvoiceDate)
            .Select(i => new ClientInvoiceItemDto(
                i.Id,
                i.InvoiceNumber,
                i.InvoiceDate,
                i.DueDate,
                i.Status.ToString(),
                i.TotalAmount,
                i.BalanceDue))
            .ToListAsync(cancellationToken);

        var payments = await db.Payments
            .AsNoTracking()
            .Include(p => p.Invoice)
            .Where(p => p.ClientId == clientId)
            .OrderByDescending(p => p.PaymentDate)
            .Select(p => new ClientPaymentItemDto(
                p.Id,
                p.PaymentReference,
                p.PaymentDate,
                p.Amount,
                p.PaymentMethod.ToString(),
                p.Invoice.InvoiceNumber))
            .ToListAsync(cancellationToken);

        var meetings = await db.Meetings
            .AsNoTracking()
            .Where(m => m.ClientId == clientId)
            .OrderByDescending(m => m.MeetingDate)
            .ThenByDescending(m => m.StartTime)
            .Select(m => new ClientMeetingItemDto(
                m.Id,
                m.Title,
                m.MeetingType.ToString(),
                m.Status.ToString(),
                m.MeetingDate,
                m.StartTime,
                m.EndTime))
            .ToListAsync(cancellationToken);

        return new ClientDetailDto(
            client.Id,
            client.ClientCode,
            client.BusinessName,
            client.ContactPerson,
            client.MobileNumber,
            client.WhatsAppNumber,
            client.Email,
            client.Website,
            client.BusinessAddress,
            client.GstNumber,
            client.Industry,
            client.AssignedAccountManagerId,
            client.AssignedAccountManager?.FullName,
            client.ClientSince,
            client.Status.ToString(),
            client.Notes,
            client.OriginLeadId,
            client.Contacts
                .OrderByDescending(x => x.IsPrimary)
                .ThenBy(x => x.FullName)
                .Select(x => new ClientContactDto(
                    x.Id,
                    x.FullName,
                    x.Designation,
                    x.Email,
                    x.PhoneNumber,
                    x.WhatsAppNumber,
                    x.IsPrimary))
                .ToList(),
            client.ClientServices
                .OrderByDescending(cs => cs.StartDate)
                .Select(cs => new ClientPurchasedServiceDto(
                    cs.Id,
                    cs.ServiceId,
                    cs.Service.Name,
                    cs.Status.ToString(),
                    cs.StartDate,
                    cs.EndDate,
                    cs.AgreedPrice,
                    cs.BillingFrequency.ToString()))
                .ToList(),
            quotations,
            invoices,
            payments,
            meetings,
            client.CreatedAt);
    }

    public Task<Client?> GetTrackedByIdAsync(Guid clientId, CancellationToken cancellationToken) =>
        db.Clients.FirstOrDefaultAsync(c => c.Id == clientId, cancellationToken);

    public async Task<IReadOnlyList<ClientTimelineEntryDto>> GetTimelineAsync(
        Guid clientId,
        CancellationToken cancellationToken)
    {
        var entries = new List<ClientTimelineEntryDto>();

        var clientInfo = await db.Clients
            .AsNoTracking()
            .Where(c => c.Id == clientId)
            .Select(c => new { c.OriginLeadId })
            .FirstOrDefaultAsync(cancellationToken);

        if (clientInfo is null) return entries;

        var auditEntries = await db.ActivityLogs
            .AsNoTracking()
            .Include(a => a.Employee)
            .Where(a => a.EntityType == "Client" && a.EntityId == clientId)
            .Select(a => new ClientTimelineEntryDto(
                a.Id,
                a.Action == "Clients.NoteAdded" ? "Note" : "Audit",
                a.Action,
                a.Summary,
                a.Employee != null ? a.Employee.FullName : null,
                a.OccurredAt))
            .ToListAsync(cancellationToken);
        entries.AddRange(auditEntries);

        if (clientInfo.OriginLeadId.HasValue)
        {
            var leadEntries = await db.LeadActivities
                .AsNoTracking()
                .Include(a => a.PerformedByEmployee)
                .Where(a => a.LeadId == clientInfo.OriginLeadId.Value)
                .Select(a => new ClientTimelineEntryDto(
                    a.Id,
                    "LeadHistory",
                    a.Title,
                    a.Description,
                    a.PerformedByEmployee != null ? a.PerformedByEmployee.FullName : null,
                    a.OccurredAt))
                .ToListAsync(cancellationToken);
            entries.AddRange(leadEntries);
        }

        var meetingEntries = await db.Meetings
            .AsNoTracking()
            .Include(m => m.AssignedEmployee)
            .Where(m => m.ClientId == clientId)
            .Select(m => new ClientTimelineEntryDto(
                m.Id,
                "Meeting",
                m.Title,
                $"{m.MeetingType} ({m.Status}) on {m.MeetingDate:yyyy-MM-dd} {m.StartTime}",
                m.AssignedEmployee.FullName,
                m.MeetingDate.ToDateTime(m.StartTime, DateTimeKind.Utc)))
            .ToListAsync(cancellationToken);
        entries.AddRange(meetingEntries);

        var quotationEntries = await db.Quotations
            .AsNoTracking()
            .Include(q => q.AssignedEmployee)
            .Where(q => q.ClientId == clientId)
            .Select(q => new ClientTimelineEntryDto(
                q.Id,
                "Quotation",
                $"Quotation {q.QuotationNumber}",
                $"Status: {q.Status} • Total: ₹{q.GrandTotal:N2}",
                q.AssignedEmployee != null ? q.AssignedEmployee.FullName : null,
                q.CreatedAt))
            .ToListAsync(cancellationToken);
        entries.AddRange(quotationEntries);

        var invoiceEntries = await db.Invoices
            .AsNoTracking()
            .Where(i => i.ClientId == clientId)
            .Select(i => new ClientTimelineEntryDto(
                i.Id,
                "Invoice",
                $"Invoice {i.InvoiceNumber}",
                $"Status: {i.Status} • Amount: ₹{i.TotalAmount:N2} • Due: ₹{i.BalanceDue:N2}",
                null,
                i.CreatedAt))
            .ToListAsync(cancellationToken);
        entries.AddRange(invoiceEntries);

        var paymentEntries = await db.Payments
            .AsNoTracking()
            .Include(p => p.RecordedByEmployee)
            .Where(p => p.ClientId == clientId)
            .Select(p => new ClientTimelineEntryDto(
                p.Id,
                "Payment",
                $"Payment {p.PaymentReference}",
                $"₹{p.Amount:N2} via {p.PaymentMethod}",
                p.RecordedByEmployee.FullName,
                p.PaymentDate))
            .ToListAsync(cancellationToken);
        entries.AddRange(paymentEntries);

        var docEntries = await db.Documents
            .AsNoTracking()
            .Include(d => d.UploadedByEmployee)
            .Where(d => d.EntityType == "Client" && d.EntityId == clientId)
            .Select(d => new ClientTimelineEntryDto(
                d.Id,
                "Document",
                d.FileName,
                $"Uploaded ({d.MimeType})",
                d.UploadedByEmployee.FullName,
                d.CreatedAt))
            .ToListAsync(cancellationToken);
        entries.AddRange(docEntries);

        return entries.OrderByDescending(e => e.OccurredAtUtc).ToList();
    }

    public Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken) =>
        db.Employees.AnyAsync(e => e.Id == employeeId, cancellationToken);

    public async Task<string> GenerateNextClientCodeAsync(CancellationToken cancellationToken)
    {
        var codes = await db.Clients.IgnoreQueryFilters().Select(c => c.ClientCode).ToListAsync(cancellationToken);
        var maxNum = 0;
        foreach (var code in codes)
        {
            if (code.StartsWith("AX-CL-", StringComparison.OrdinalIgnoreCase) &&
                int.TryParse(code["AX-CL-".Length..], out var num) &&
                num > maxNum)
            {
                maxNum = num;
            }
        }
        return $"AX-CL-{(maxNum + 1):D4}";
    }

    public async Task AddClientAsync(Client client, ClientContact primaryContact, CancellationToken cancellationToken)
    {
        await db.Clients.AddAsync(client, cancellationToken);
        await db.ClientContacts.AddAsync(primaryContact, cancellationToken);
    }

    public async Task AddContactAsync(ClientContact contact, CancellationToken cancellationToken) =>
        await db.ClientContacts.AddAsync(contact, cancellationToken);

    public Task<ClientContact?> GetContactAsync(Guid clientId, Guid contactId, CancellationToken cancellationToken) =>
        db.ClientContacts.FirstOrDefaultAsync(c => c.ClientId == clientId && c.Id == contactId, cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
