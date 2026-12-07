using AstroX.Application.Common;
using AstroX.Application.Leads.Contracts;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Entities.Operations;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class LeadRepository(AstroXDbContext db) : ILeadRepository
{
    public async Task<IReadOnlyList<LeadSourceDto>> GetLeadSourcesAsync(CancellationToken cancellationToken) =>
        await db.LeadSources
            .AsNoTracking()
            .Where(s => s.IsActive)
            .OrderBy(s => s.DisplayOrder)
            .Select(s => new LeadSourceDto(s.Id, s.Code, s.Name))
            .ToListAsync(cancellationToken);

    public async Task<PagedResult<LeadSummaryDto>> SearchAsync(
        LeadListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken)
    {
        var q = db.Leads
            .AsNoTracking()
            .Include(l => l.LeadSource)
            .Include(l => l.AssignedEmployee)
            .AsQueryable();

        if (!canViewAll)
        {
            var empId = currentEmployeeId ?? Guid.Empty;
            q = q.Where(l => l.AssignedEmployeeId == empId);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{query.Search.Trim()}%";
            q = q.Where(l =>
                EF.Functions.ILike(l.BusinessName, term) ||
                EF.Functions.ILike(l.ContactPerson, term) ||
                EF.Functions.ILike(l.PhoneNumber, term) ||
                EF.Functions.ILike(l.LeadCode, term) ||
                (l.Email != null && EF.Functions.ILike(l.Email, term)) ||
                (l.City != null && EF.Functions.ILike(l.City, term)));
        }

        if (query.Status.HasValue) q = q.Where(l => l.Status == query.Status.Value);
        if (query.Priority.HasValue) q = q.Where(l => l.Priority == query.Priority.Value);
        if (query.LeadSourceId.HasValue) q = q.Where(l => l.LeadSourceId == query.LeadSourceId.Value);
        if (query.AssignedEmployeeId.HasValue && canViewAll)
            q = q.Where(l => l.AssignedEmployeeId == query.AssignedEmployeeId.Value);

        q = query.SortBy.ToLowerInvariant() switch
        {
            "oldest" => q.OrderBy(l => l.CreatedAt),
            "budget_desc" => q.OrderByDescending(l => l.EstimatedBudget ?? 0m),
            "budget_asc" => q.OrderBy(l => l.EstimatedBudget ?? 0m),
            "followup" => q.OrderBy(l => l.NextFollowUpAt ?? DateTime.MaxValue),
            _ => q.OrderByDescending(l => l.UpdatedAt)
        };

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(l => new LeadSummaryDto(
                l.Id,
                l.LeadCode,
                l.BusinessName,
                l.ContactPerson,
                l.PhoneNumber,
                l.WhatsAppNumber,
                l.Email,
                l.City,
                l.LeadSource.Name,
                l.EstimatedBudget,
                l.Currency,
                l.Priority.ToString(),
                l.Status.ToString(),
                l.AssignedEmployeeId,
                l.AssignedEmployee != null ? l.AssignedEmployee.FullName : null,
                l.NextFollowUpAt,
                l.ConvertedClientId,
                l.CreatedAt,
                l.UpdatedAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<LeadSummaryDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<IReadOnlyList<DuplicateLeadMatchDto>> FindDuplicatesAsync(
        string? phoneNumber,
        string? whatsAppNumber,
        string? email,
        string? businessName,
        Guid? excludeLeadId,
        CancellationToken cancellationToken)
    {
        var phone = phoneNumber?.Trim();
        var wa = whatsAppNumber?.Trim();
        var mail = email?.Trim().ToLowerInvariant();
        var biz = businessName?.Trim();

        if (string.IsNullOrEmpty(phone) && string.IsNullOrEmpty(wa) &&
            string.IsNullOrEmpty(mail) && string.IsNullOrEmpty(biz))
        {
            return [];
        }

        var q = db.Leads.AsNoTracking();
        if (excludeLeadId.HasValue)
            q = q.Where(l => l.Id != excludeLeadId.Value);

        var candidates = await q
            .Where(l =>
                (!string.IsNullOrEmpty(phone) && (l.PhoneNumber == phone || l.WhatsAppNumber == phone)) ||
                (!string.IsNullOrEmpty(wa) && (l.PhoneNumber == wa || l.WhatsAppNumber == wa)) ||
                (!string.IsNullOrEmpty(mail) && l.Email == mail) ||
                (!string.IsNullOrEmpty(biz) && EF.Functions.ILike(l.BusinessName, biz)))
            .Take(10)
            .ToListAsync(cancellationToken);

        return candidates.Select(l =>
        {
            var reasons = new List<string>();
            if (!string.IsNullOrEmpty(phone) && (l.PhoneNumber == phone || l.WhatsAppNumber == phone))
                reasons.Add("Phone");
            if (!string.IsNullOrEmpty(wa) && (l.PhoneNumber == wa || l.WhatsAppNumber == wa))
                reasons.Add("WhatsApp");
            if (!string.IsNullOrEmpty(mail) && string.Equals(l.Email, mail, StringComparison.OrdinalIgnoreCase))
                reasons.Add("Email");
            if (!string.IsNullOrEmpty(biz) && string.Equals(l.BusinessName, biz, StringComparison.OrdinalIgnoreCase))
                reasons.Add("Business Name");

            return new DuplicateLeadMatchDto(
                l.Id,
                l.LeadCode,
                l.BusinessName,
                l.ContactPerson,
                l.PhoneNumber,
                l.Email,
                l.Status.ToString(),
                string.Join(", ", reasons));
        }).ToList();
    }

    public async Task<LeadDetailDto?> GetDetailByIdAsync(Guid leadId, CancellationToken cancellationToken)
    {
        var lead = await db.Leads
            .AsNoTracking()
            .Include(l => l.LeadSource)
            .Include(l => l.AssignedEmployee)
            .Include(l => l.InterestedServices)
            .Include(l => l.Activities).ThenInclude(a => a.PerformedByEmployee)
            .FirstOrDefaultAsync(l => l.Id == leadId, cancellationToken);

        if (lead is null) return null;

        return new LeadDetailDto(
            lead.Id,
            lead.LeadCode,
            lead.BusinessName,
            lead.ContactPerson,
            lead.PhoneNumber,
            lead.WhatsAppNumber,
            lead.Email,
            lead.BusinessCategory,
            lead.Website,
            lead.BusinessAddress,
            lead.City,
            lead.LeadSourceId,
            lead.LeadSource.Name,
            lead.EstimatedBudget,
            lead.Currency,
            lead.Priority.ToString(),
            lead.Status.ToString(),
            lead.AssignedEmployeeId,
            lead.AssignedEmployee?.FullName,
            lead.NextFollowUpAt,
            lead.AdditionalNotes,
            lead.ConvertedClientId,
            lead.ConvertedAt,
            lead.InterestedServices.Select(s => s.ServiceId).ToList(),
            lead.Activities
                .OrderByDescending(a => a.OccurredAt)
                .Select(a => new LeadActivityDto(
                    a.Id,
                    a.ActivityType.ToString(),
                    a.Title,
                    a.Description,
                    a.PreviousStatus?.ToString(),
                    a.NewStatus?.ToString(),
                    a.PerformedByEmployeeId,
                    a.PerformedByEmployee?.FullName,
                    a.OccurredAt))
                .ToList(),
            lead.CreatedAt,
            lead.UpdatedAt);
    }

    public Task<Lead?> GetTrackedByIdAsync(Guid leadId, CancellationToken cancellationToken) =>
        db.Leads.FirstOrDefaultAsync(l => l.Id == leadId, cancellationToken);

    public Task<bool> LeadSourceExistsAsync(Guid leadSourceId, CancellationToken cancellationToken) =>
        db.LeadSources.AnyAsync(s => s.Id == leadSourceId, cancellationToken);

    public Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken) =>
        db.Employees.AnyAsync(e => e.Id == employeeId, cancellationToken);

    public async Task<string> GenerateNextLeadCodeAsync(CancellationToken cancellationToken)
    {
        var codes = await db.Leads.IgnoreQueryFilters().Select(l => l.LeadCode).ToListAsync(cancellationToken);
        var maxNum = 0;
        foreach (var code in codes)
        {
            if (code.StartsWith("AX-LD-", StringComparison.OrdinalIgnoreCase) &&
                int.TryParse(code["AX-LD-".Length..], out var num) &&
                num > maxNum)
            {
                maxNum = num;
            }
        }
        return $"AX-LD-{(maxNum + 1):D4}";
    }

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

    public async Task AddLeadAsync(Lead lead, CancellationToken cancellationToken) =>
        await db.Leads.AddAsync(lead, cancellationToken);

    public async Task AddActivityAsync(LeadActivity activity, CancellationToken cancellationToken) =>
        await db.LeadActivities.AddAsync(activity, cancellationToken);

    public async Task ReplaceInterestedServicesAsync(
        Guid leadId,
        IReadOnlyCollection<Guid> serviceIds,
        Guid actorUserId,
        CancellationToken cancellationToken)
    {
        var existing = await db.LeadInterestedServices.Where(x => x.LeadId == leadId).ToListAsync(cancellationToken);
        db.LeadInterestedServices.RemoveRange(existing);

        var now = DateTime.UtcNow;
        var next = serviceIds.Distinct().Select(sid => new LeadInterestedService
        {
            LeadId = leadId,
            ServiceId = sid,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = actorUserId,
            UpdatedBy = actorUserId
        });
        await db.LeadInterestedServices.AddRangeAsync(next, cancellationToken);
    }

    public async Task AddClientFromConversionAsync(
        Client client,
        ClientContact primaryContact,
        CancellationToken cancellationToken)
    {
        await db.Clients.AddAsync(client, cancellationToken);
        await db.ClientContacts.AddAsync(primaryContact, cancellationToken);
    }

    public async Task AddNotificationAsync(Notification notification, CancellationToken cancellationToken) =>
        await db.Notifications.AddAsync(notification, cancellationToken);

    public async Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken) =>
        await db.Employees.AsNoTracking()
            .Where(e => e.Id == employeeId)
            .Select(e => (Guid?)e.UserId)
            .FirstOrDefaultAsync(cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
