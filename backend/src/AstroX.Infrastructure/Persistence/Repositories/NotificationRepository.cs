using AstroX.Application.Common;
using AstroX.Application.Notifications.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class NotificationRepository(AstroXDbContext dbContext) : INotificationRepository
{
    public async Task<PagedResult<NotificationDto>> ListByUserAsync(
        Guid userId,
        NotificationListQuery query,
        CancellationToken cancellationToken)
    {
        var notifications = dbContext.Notifications.AsNoTracking()
            .Where(n => n.RecipientUserId == userId);

        if (query.UnreadOnly)
            notifications = notifications.Where(n => !n.IsRead);

        if (query.Type.HasValue)
            notifications = notifications.Where(n => n.Type == query.Type.Value);

        var totalCount = await notifications.CountAsync(cancellationToken);

        var items = await notifications
            .OrderByDescending(n => n.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(n => new NotificationDto(
                n.Id,
                n.Type.ToString(),
                n.Title,
                n.Message,
                n.RelatedEntityType,
                n.RelatedEntityId,
                n.IsRead,
                n.ReadAt,
                n.CreatedAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<NotificationDto>(items, query.Page, query.PageSize, totalCount);
    }

    public Task<int> GetUnreadCountAsync(Guid userId, CancellationToken cancellationToken) =>
        dbContext.Notifications.AsNoTracking()
            .CountAsync(n => n.RecipientUserId == userId && !n.IsRead, cancellationToken);

    public Task<Notification?> GetByIdForUserAsync(Guid notificationId, Guid userId, CancellationToken cancellationToken) =>
        dbContext.Notifications.FirstOrDefaultAsync(
            n => n.Id == notificationId && n.RecipientUserId == userId,
            cancellationToken);

    public async Task<int> MarkAllAsReadAsync(Guid userId, DateTime readAtUtc, CancellationToken cancellationToken)
    {
        return await dbContext.Notifications
            .Where(n => n.RecipientUserId == userId && !n.IsRead)
            .ExecuteUpdateAsync(setters => setters
                .SetProperty(n => n.IsRead, true)
                .SetProperty(n => n.ReadAt, readAtUtc)
                .SetProperty(n => n.UpdatedAt, readAtUtc),
                cancellationToken);
    }

    public Task<NotificationPreference?> GetPreferenceByUserAsync(Guid userId, CancellationToken cancellationToken) =>
        dbContext.NotificationPreferences.FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

    public async Task AddPreferenceAsync(NotificationPreference preference, CancellationToken cancellationToken) =>
        await dbContext.NotificationPreferences.AddAsync(preference, cancellationToken);

    public async Task<IReadOnlyList<Guid>> GetActiveTargetUserIdsAsync(
        IReadOnlyCollection<Guid>? targetEmployeeIds,
        CancellationToken cancellationToken)
    {
        var query = dbContext.Users.AsNoTracking()
            .Where(u => u.AccountStatus == AccountStatus.Active && u.DeletedAt == null);

        if (targetEmployeeIds is { Count: > 0 })
        {
            var employeeIds = targetEmployeeIds.ToArray();
            return await dbContext.Employees.AsNoTracking()
                .Where(e => employeeIds.Contains(e.Id) && e.User.AccountStatus == AccountStatus.Active && e.User.DeletedAt == null)
                .Select(e => e.UserId)
                .Distinct()
                .ToListAsync(cancellationToken);
        }

        return await query.Select(u => u.Id).ToListAsync(cancellationToken);
    }

    public async Task AddNotificationsRangeAsync(IEnumerable<Notification> notifications, CancellationToken cancellationToken) =>
        await dbContext.Notifications.AddRangeAsync(notifications, cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        dbContext.SaveChangesAsync(cancellationToken);
}
