using AstroX.Application.Common;
using AstroX.Application.Reminders.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class ReminderRepository(AstroXDbContext db) : IReminderRepository
{
    public async Task<PagedResult<ReminderDto>> SearchAsync(
        ReminderListQuery query,
        bool canManageAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken)
    {
        var q = db.Reminders
            .AsNoTracking()
            .Include(r => r.AssignedEmployee)
            .AsQueryable();

        if (!canManageAll)
        {
            var empId = currentEmployeeId ?? Guid.Empty;
            q = q.Where(r => r.AssignedEmployeeId == empId);
        }

        if (!query.IncludeCompleted)
            q = q.Where(r => r.Status != ReminderStatus.Completed && r.Status != ReminderStatus.Cancelled);

        if (query.Status.HasValue) q = q.Where(r => r.Status == query.Status.Value);
        if (query.Category.HasValue) q = q.Where(r => r.Category == query.Category.Value);

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .OrderBy(r => r.Status == ReminderStatus.Completed ? 1 : 0)
            .ThenBy(r => r.SnoozedUntil ?? r.RemindAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(r => new ReminderDto(
                r.Id,
                r.Title,
                r.Description,
                r.Category.ToString(),
                r.RemindAt,
                r.RepeatFrequency.ToString(),
                r.Status.ToString(),
                r.SnoozedUntil,
                r.AssignedEmployeeId,
                r.AssignedEmployee.FullName,
                r.RelatedEntityType,
                r.RelatedEntityId,
                r.IsDispatched,
                r.DispatchedAt,
                r.CreatedAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<ReminderDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<ReminderDto?> GetDtoByIdAsync(Guid reminderId, CancellationToken cancellationToken) =>
        await db.Reminders
            .AsNoTracking()
            .Include(r => r.AssignedEmployee)
            .Where(r => r.Id == reminderId)
            .Select(r => new ReminderDto(
                r.Id,
                r.Title,
                r.Description,
                r.Category.ToString(),
                r.RemindAt,
                r.RepeatFrequency.ToString(),
                r.Status.ToString(),
                r.SnoozedUntil,
                r.AssignedEmployeeId,
                r.AssignedEmployee.FullName,
                r.RelatedEntityType,
                r.RelatedEntityId,
                r.IsDispatched,
                r.DispatchedAt,
                r.CreatedAt))
            .FirstOrDefaultAsync(cancellationToken);

    public Task<Reminder?> GetTrackedByIdAsync(Guid reminderId, CancellationToken cancellationToken) =>
        db.Reminders.FirstOrDefaultAsync(r => r.Id == reminderId, cancellationToken);

    public async Task AddAsync(Reminder reminder, CancellationToken cancellationToken) =>
        await db.Reminders.AddAsync(reminder, cancellationToken);

    public async Task<int> DispatchDueRemindersAsync(DateTime utcNow, CancellationToken cancellationToken)
    {
        var due = await db.Reminders
            .Include(r => r.AssignedEmployee)
            .Where(r => !r.IsDispatched &&
                        ((r.Status == ReminderStatus.Pending && r.RemindAt <= utcNow) ||
                         (r.Status == ReminderStatus.Snoozed && r.SnoozedUntil != null && r.SnoozedUntil <= utcNow)))
            .ToListAsync(cancellationToken);

        if (due.Count == 0) return 0;

        foreach (var r in due)
        {
            r.IsDispatched = true;
            r.DispatchedAt = utcNow;
            r.UpdatedAt = utcNow;

            var notifType = r.Category switch
            {
                ReminderCategory.LeadFollowUp => NotificationType.LeadFollowUp,
                ReminderCategory.MeetingReminder => NotificationType.NewMeeting,
                ReminderCategory.TaskDeadline => NotificationType.TaskDeadline,
                ReminderCategory.InvoiceDue or ReminderCategory.PaymentFollowUp => NotificationType.PaymentOverdue,
                _ => NotificationType.LeadFollowUp
            };

            await db.Notifications.AddAsync(new Notification
            {
                RecipientUserId = r.AssignedEmployee.UserId,
                Type = notifType,
                Title = r.Title,
                Message = string.IsNullOrWhiteSpace(r.Description)
                    ? $"Reminder ({r.Category}) scheduled for {r.RemindAt:yyyy-MM-dd HH:mm} UTC."
                    : r.Description,
                RelatedEntityType = r.RelatedEntityType ?? "Reminder",
                RelatedEntityId = r.RelatedEntityId ?? r.Id,
                CreatedAt = utcNow,
                UpdatedAt = utcNow
            }, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
        return due.Count;
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
