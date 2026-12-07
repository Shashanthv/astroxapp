using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Notifications.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Notifications.Services;

public sealed class NotificationService(
    INotificationRepository repository,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : INotificationService
{
    public async Task<Result<PagedResult<NotificationDto>>> ListMineAsync(
        NotificationListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<NotificationDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 200)
        };

        return Result<PagedResult<NotificationDto>>.Success(
            await repository.ListByUserAsync(userId.Value, normalized, cancellationToken));
    }

    public async Task<Result<UnreadCountDto>> GetUnreadCountAsync(CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<UnreadCountDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var count = await repository.GetUnreadCountAsync(userId.Value, cancellationToken);
        return Result<UnreadCountDto>.Success(new UnreadCountDto(count));
    }

    public async Task<Result<NotificationDto>> MarkAsReadAsync(Guid notificationId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<NotificationDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var entity = await repository.GetByIdForUserAsync(notificationId, userId.Value, cancellationToken);
        if (entity is null)
            return Result<NotificationDto>.Failure("notifications.not_found", "Notification not found.", 404);

        var now = dateTimeProvider.UtcNow;
        if (!entity.IsRead)
        {
            entity.IsRead = true;
            entity.ReadAt = now;
            entity.UpdatedAt = now;
            await repository.SaveChangesAsync(cancellationToken);
        }

        return Result<NotificationDto>.Success(new NotificationDto(
            entity.Id,
            entity.Type.ToString(),
            entity.Title,
            entity.Message,
            entity.RelatedEntityType,
            entity.RelatedEntityId,
            entity.IsRead,
            entity.ReadAt,
            entity.CreatedAt));
    }

    public async Task<Result<UnreadCountDto>> MarkAllAsReadAsync(CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<UnreadCountDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        await repository.MarkAllAsReadAsync(userId.Value, dateTimeProvider.UtcNow, cancellationToken);
        return Result<UnreadCountDto>.Success(new UnreadCountDto(0));
    }

    public async Task<Result<NotificationPreferenceDto>> GetPreferencesAsync(CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<NotificationPreferenceDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var pref = await repository.GetPreferenceByUserAsync(userId.Value, cancellationToken);
        if (pref is null)
        {
            return Result<NotificationPreferenceDto>.Success(
                new NotificationPreferenceDto(true, true, true, true, true, true, null, null));
        }

        return Result<NotificationPreferenceDto>.Success(MapPreference(pref));
    }

    public async Task<Result<NotificationPreferenceDto>> UpdatePreferencesAsync(
        UpdateNotificationPreferenceRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<NotificationPreferenceDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var now = dateTimeProvider.UtcNow;
        var pref = await repository.GetPreferenceByUserAsync(userId.Value, cancellationToken);
        if (pref is null)
        {
            pref = new NotificationPreference
            {
                UserId = userId.Value,
                CreatedAt = now,
                CreatedBy = userId.Value
            };
            await repository.AddPreferenceAsync(pref, cancellationToken);
        }

        pref.PushEnabled = request.PushEnabled;
        pref.LeadAlerts = request.LeadAlerts;
        pref.MeetingAlerts = request.MeetingAlerts;
        pref.TaskAlerts = request.TaskAlerts;
        pref.BillingAlerts = request.BillingAlerts;
        pref.AnnouncementAlerts = request.AnnouncementAlerts;
        pref.QuietHoursStart = request.QuietHoursStart;
        pref.QuietHoursEnd = request.QuietHoursEnd;
        pref.UpdatedAt = now;
        pref.UpdatedBy = userId.Value;

        await repository.SaveChangesAsync(cancellationToken);
        return Result<NotificationPreferenceDto>.Success(MapPreference(pref));
    }

    public async Task<Result<AnnouncementDispatchResultDto>> SendAnnouncementAsync(
        SendAnnouncementRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<AnnouncementDispatchResultDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.NotificationsManage))
            return Result<AnnouncementDispatchResultDto>.Failure("notifications.forbidden", "You do not have permission to send company announcements.", 403);

        var recipientUserIds = await repository.GetActiveTargetUserIdsAsync(request.TargetEmployeeIds, cancellationToken);
        var now = dateTimeProvider.UtcNow;

        var rows = recipientUserIds.Select(uid => new Notification
        {
            RecipientUserId = uid,
            Type = NotificationType.AdminAnnouncement,
            Title = request.Title.Trim(),
            Message = request.Message.Trim(),
            RelatedEntityType = "Announcement",
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        }).ToList();

        if (rows.Count > 0)
        {
            await repository.AddNotificationsRangeAsync(rows, cancellationToken);
            await repository.SaveChangesAsync(cancellationToken);
        }

        await auditLogger.LogAsync(
            "notifications.announcement_sent",
            "Notification",
            null,
            $"Announcement '{request.Title.Trim()}' sent to {rows.Count} active users",
            cancellationToken: cancellationToken);

        return Result<AnnouncementDispatchResultDto>.Success(new AnnouncementDispatchResultDto(rows.Count));
    }

    private static NotificationPreferenceDto MapPreference(NotificationPreference pref) =>
        new(
            pref.PushEnabled,
            pref.LeadAlerts,
            pref.MeetingAlerts,
            pref.TaskAlerts,
            pref.BillingAlerts,
            pref.AnnouncementAlerts,
            pref.QuietHoursStart,
            pref.QuietHoursEnd);
}
