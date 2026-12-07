using AstroX.Application.Common;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;

namespace AstroX.Application.Notifications.Contracts;

public sealed record NotificationListQuery(
    bool UnreadOnly = false,
    NotificationType? Type = null,
    int Page = 1,
    int PageSize = 50);

public sealed record NotificationDto(
    Guid Id,
    string Type,
    string Title,
    string Message,
    string? RelatedEntityType,
    Guid? RelatedEntityId,
    bool IsRead,
    DateTime? ReadAtUtc,
    DateTime CreatedAtUtc);

public sealed record UnreadCountDto(int UnreadCount);

public sealed record NotificationPreferenceDto(
    bool PushEnabled,
    bool LeadAlerts,
    bool MeetingAlerts,
    bool TaskAlerts,
    bool BillingAlerts,
    bool AnnouncementAlerts,
    TimeOnly? QuietHoursStart,
    TimeOnly? QuietHoursEnd);

public sealed record UpdateNotificationPreferenceRequest(
    bool PushEnabled,
    bool LeadAlerts,
    bool MeetingAlerts,
    bool TaskAlerts,
    bool BillingAlerts,
    bool AnnouncementAlerts,
    TimeOnly? QuietHoursStart,
    TimeOnly? QuietHoursEnd);

public sealed record SendAnnouncementRequest(
    string Title,
    string Message,
    IReadOnlyCollection<Guid>? TargetEmployeeIds = null);

public sealed record AnnouncementDispatchResultDto(int RecipientCount);

public interface INotificationRepository
{
    Task<PagedResult<NotificationDto>> ListByUserAsync(
        Guid userId,
        NotificationListQuery query,
        CancellationToken cancellationToken);

    Task<int> GetUnreadCountAsync(Guid userId, CancellationToken cancellationToken);
    Task<Notification?> GetByIdForUserAsync(Guid notificationId, Guid userId, CancellationToken cancellationToken);
    Task<int> MarkAllAsReadAsync(Guid userId, DateTime readAtUtc, CancellationToken cancellationToken);
    Task<NotificationPreference?> GetPreferenceByUserAsync(Guid userId, CancellationToken cancellationToken);
    Task AddPreferenceAsync(NotificationPreference preference, CancellationToken cancellationToken);
    Task<IReadOnlyList<Guid>> GetActiveTargetUserIdsAsync(
        IReadOnlyCollection<Guid>? targetEmployeeIds,
        CancellationToken cancellationToken);
    Task AddNotificationsRangeAsync(IEnumerable<Notification> notifications, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface INotificationService
{
    Task<Result<PagedResult<NotificationDto>>> ListMineAsync(NotificationListQuery query, CancellationToken cancellationToken);
    Task<Result<UnreadCountDto>> GetUnreadCountAsync(CancellationToken cancellationToken);
    Task<Result<NotificationDto>> MarkAsReadAsync(Guid notificationId, CancellationToken cancellationToken);
    Task<Result<UnreadCountDto>> MarkAllAsReadAsync(CancellationToken cancellationToken);
    Task<Result<NotificationPreferenceDto>> GetPreferencesAsync(CancellationToken cancellationToken);
    Task<Result<NotificationPreferenceDto>> UpdatePreferencesAsync(UpdateNotificationPreferenceRequest request, CancellationToken cancellationToken);
    Task<Result<AnnouncementDispatchResultDto>> SendAnnouncementAsync(SendAnnouncementRequest request, CancellationToken cancellationToken);
}
