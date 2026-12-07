using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Employees.Contracts;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class EmployeeRepository(
    AstroXDbContext db,
    IRbacRepository rbacRepository) : IEmployeeRepository
{
    public async Task<PagedResult<EmployeeSummaryDto>> SearchAsync(
        EmployeeListQuery query,
        bool includeAccountStatus,
        CancellationToken cancellationToken)
    {
        var q = db.Employees
            .AsNoTracking()
            .Include(e => e.User).ThenInclude(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Include(e => e.ReportingManager)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = $"%{query.Search.Trim()}%";
            q = q.Where(e =>
                EF.Functions.ILike(e.FullName, term) ||
                EF.Functions.ILike(e.Email, term) ||
                EF.Functions.ILike(e.EmployeeCode, term) ||
                EF.Functions.ILike(e.Designation, term) ||
                EF.Functions.ILike(e.Department, term));
        }

        if (query.Status.HasValue)
        {
            q = q.Where(e => e.Status == query.Status.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Department))
        {
            var dept = query.Department.Trim();
            q = q.Where(e => EF.Functions.ILike(e.Department, dept));
        }

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .OrderBy(e => e.EmployeeCode)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(e => new EmployeeSummaryDto(
                e.Id,
                e.UserId,
                e.EmployeeCode,
                e.FullName,
                e.Email,
                e.MobileNumber,
                e.Designation,
                e.Department,
                e.JoiningDate,
                e.Status.ToString(),
                includeAccountStatus ? e.User.AccountStatus.ToString() : "Protected",
                e.ProfilePhotoUrl,
                e.ReportingManagerId,
                e.ReportingManager != null ? e.ReportingManager.FullName : null,
                e.User.UserRoles.Select(ur => ur.Role.Name).ToArray()))
            .ToListAsync(cancellationToken);

        return new PagedResult<EmployeeSummaryDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<EmployeeDetailDto?> GetDetailByIdAsync(
        Guid employeeId,
        bool includeConfidentialDetails,
        CancellationToken cancellationToken)
    {
        var emp = await db.Employees
            .AsNoTracking()
            .Include(e => e.User).ThenInclude(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .Include(e => e.ReportingManager)
            .FirstOrDefaultAsync(e => e.Id == employeeId, cancellationToken);

        if (emp is null) return null;

        var effectivePerms = includeConfidentialDetails
            ? (await rbacRepository.ComputeEffectivePermissionsAsync(emp.UserId, cancellationToken))
                .OrderBy(p => p)
                .ToArray()
            : [];

        return new EmployeeDetailDto(
            emp.Id,
            emp.UserId,
            emp.EmployeeCode,
            emp.FullName,
            emp.Email,
            emp.MobileNumber,
            emp.Designation,
            emp.Department,
            emp.JoiningDate,
            emp.Status.ToString(),
            includeConfidentialDetails ? emp.User.AccountStatus.ToString() : "Protected",
            emp.ProfilePhotoUrl,
            emp.ReportingManagerId,
            emp.ReportingManager?.FullName,
            includeConfidentialDetails ? emp.User.LastLoginAt : null,
            emp.User.UserRoles.Select(ur => ur.Role.Name).ToArray(),
            effectivePerms,
            emp.CreatedAt);
    }

    public Task<Employee?> GetTrackedEmployeeWithUserAsync(Guid employeeId, CancellationToken cancellationToken) =>
        db.Employees
            .Include(e => e.User).ThenInclude(u => u.UserRoles).ThenInclude(ur => ur.Role)
            .FirstOrDefaultAsync(e => e.Id == employeeId, cancellationToken);

    public Task<bool> EmailExistsAsync(string normalizedEmail, CancellationToken cancellationToken) =>
        db.Users.IgnoreQueryFilters().AnyAsync(u => u.NormalizedEmail == normalizedEmail, cancellationToken);

    public Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken) =>
        db.Employees.AnyAsync(e => e.Id == employeeId, cancellationToken);

    public Task<Role?> GetRoleByNameAsync(string normalizedRoleName, CancellationToken cancellationToken) =>
        db.Roles.FirstOrDefaultAsync(r => r.NormalizedName == normalizedRoleName, cancellationToken);

    public async Task<string> GenerateNextEmployeeCodeAsync(CancellationToken cancellationToken)
    {
        var codes = await db.Employees
            .IgnoreQueryFilters()
            .Select(e => e.EmployeeCode)
            .ToListAsync(cancellationToken);

        var maxNum = 0;
        foreach (var code in codes)
        {
            if (code.StartsWith("AX-EMP-", StringComparison.OrdinalIgnoreCase) &&
                int.TryParse(code["AX-EMP-".Length..], out var num) &&
                num > maxNum)
            {
                maxNum = num;
            }
        }

        return $"AX-EMP-{(maxNum + 1):D4}";
    }

    public async Task AddEmployeeAsync(
        User user,
        UserRole userRole,
        Employee employee,
        CancellationToken cancellationToken)
    {
        await db.Users.AddAsync(user, cancellationToken);
        await db.UserRoles.AddAsync(userRole, cancellationToken);
        await db.Employees.AddAsync(employee, cancellationToken);
    }

    public async Task ReplaceUserRoleAsync(
        Guid userId,
        Guid roleId,
        Guid actorUserId,
        CancellationToken cancellationToken)
    {
        var existing = await db.UserRoles.Where(ur => ur.UserId == userId).ToListAsync(cancellationToken);
        if (existing.Count == 1 && existing[0].RoleId == roleId)
            return;

        db.UserRoles.RemoveRange(existing);
        var now = DateTime.UtcNow;
        await db.UserRoles.AddAsync(new UserRole
        {
            UserId = userId,
            RoleId = roleId,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = actorUserId,
            UpdatedBy = actorUserId
        }, cancellationToken);
    }

    public async Task RevokeAllUserSessionsAsync(
        Guid userId,
        string reason,
        Guid actorUserId,
        CancellationToken cancellationToken)
    {
        var active = await db.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAt == null)
            .ToListAsync(cancellationToken);

        foreach (var token in active)
        {
            token.Revoke(reason, actorUserId: actorUserId);
        }
    }

    public async Task<EmployeeActivityDashboardDto?> GetActivityDashboardAsync(
        Guid employeeId,
        bool includeConfidentialAuditLogs,
        CancellationToken cancellationToken)
    {
        var emp = await db.Employees
            .AsNoTracking()
            .Where(e => e.Id == employeeId)
            .Select(e => new { e.Id, e.UserId, e.EmployeeCode, e.FullName })
            .FirstOrDefaultAsync(cancellationToken);

        if (emp is null) return null;

        var leadsQuery = db.Leads.AsNoTracking().Where(l => l.AssignedEmployeeId == employeeId);
        var assignedLeadsCount = await leadsQuery.CountAsync(cancellationToken);
        var convertedLeadsCount = await leadsQuery.CountAsync(l => l.Status == LeadStatus.Won, cancellationToken);
        var assignedLeads = await leadsQuery
            .OrderByDescending(l => l.UpdatedAt)
            .Take(15)
            .Select(l => new EmployeeLeadItemDto(
                l.Id,
                l.LeadCode,
                l.BusinessName,
                l.Status.ToString(),
                l.Priority.ToString(),
                l.EstimatedBudget,
                l.NextFollowUpAt))
            .ToListAsync(cancellationToken);

        var clientsQuery = db.Clients.AsNoTracking().Where(c => c.AssignedAccountManagerId == employeeId);
        var assignedClientsCount = await clientsQuery.CountAsync(cancellationToken);
        var assignedClients = await clientsQuery
            .OrderBy(c => c.BusinessName)
            .Take(15)
            .Select(c => new EmployeeClientItemDto(
                c.Id,
                c.ClientCode,
                c.BusinessName,
                c.Status.ToString(),
                c.ClientSince))
            .ToListAsync(cancellationToken);

        var tasksQuery = db.Tasks.AsNoTracking().Where(t => t.AssignedEmployeeId == employeeId);
        var completedTasksCount = await tasksQuery.CountAsync(t => t.Status == TaskItemStatus.Completed, cancellationToken);
        var pendingTasksCount = await tasksQuery.CountAsync(
            t => t.Status == TaskItemStatus.Pending ||
                 t.Status == TaskItemStatus.InProgress ||
                 t.Status == TaskItemStatus.UnderReview,
            cancellationToken);
        var tasks = await tasksQuery
            .OrderByDescending(t => t.UpdatedAt)
            .Take(15)
            .Select(t => new EmployeeTaskItemDto(
                t.Id,
                t.Title,
                t.Priority.ToString(),
                t.Status.ToString(),
                t.DueDate,
                t.CompletedAt))
            .ToListAsync(cancellationToken);

        var meetingsQuery = db.Meetings
            .AsNoTracking()
            .Where(m => m.AssignedEmployeeId == employeeId ||
                        m.Participants.Any(p => p.EmployeeId == employeeId));
        var meetingsCount = await meetingsQuery.CountAsync(cancellationToken);
        var meetings = await meetingsQuery
            .OrderByDescending(m => m.MeetingDate)
            .ThenByDescending(m => m.StartTime)
            .Take(15)
            .Select(m => new EmployeeMeetingItemDto(
                m.Id,
                m.Title,
                m.MeetingType.ToString(),
                m.Status.ToString(),
                m.MeetingDate,
                m.StartTime,
                m.EndTime))
            .ToListAsync(cancellationToken);

        List<EmployeeAuditItemDto> recentActivities = [];
        if (includeConfidentialAuditLogs)
        {
            recentActivities = await db.ActivityLogs
                .AsNoTracking()
                .Where(a => a.EmployeeId == employeeId || a.UserId == emp.UserId)
                .OrderByDescending(a => a.OccurredAt)
                .Take(20)
                .Select(a => new EmployeeAuditItemDto(
                    a.Id,
                    a.Action,
                    a.EntityType,
                    a.Summary,
                    a.OccurredAt))
                .ToListAsync(cancellationToken);
        }

        return new EmployeeActivityDashboardDto(
            emp.Id,
            emp.EmployeeCode,
            emp.FullName,
            assignedLeadsCount,
            convertedLeadsCount,
            assignedClientsCount,
            completedTasksCount,
            pendingTasksCount,
            meetingsCount,
            assignedLeads,
            assignedClients,
            tasks,
            meetings,
            recentActivities);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
