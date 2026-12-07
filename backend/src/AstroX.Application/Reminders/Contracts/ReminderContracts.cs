using AstroX.Application.Common;
using AstroX.Domain.Enums;

namespace AstroX.Application.Reminders.Contracts;

public sealed record ReminderListQuery(
    ReminderStatus? Status = null,
    ReminderCategory? Category = null,
    bool IncludeCompleted = false,
    int Page = 1,
    int PageSize = 50);

public sealed record ReminderDto(
    Guid Id,
    string Title,
    string? Description,
    string Category,
    DateTime RemindAtUtc,
    string RepeatFrequency,
    string Status,
    DateTime? SnoozedUntilUtc,
    Guid AssignedEmployeeId,
    string AssignedEmployeeName,
    string? RelatedEntityType,
    Guid? RelatedEntityId,
    bool IsDispatched,
    DateTime? DispatchedAtUtc,
    DateTime CreatedAtUtc);

public sealed record SaveReminderRequest(
    string Title,
    string? Description,
    ReminderCategory Category,
    DateTime RemindAtUtc,
    RepeatFrequency RepeatFrequency = RepeatFrequency.None,
    Guid? AssignedEmployeeId = null,
    string? RelatedEntityType = null,
    Guid? RelatedEntityId = null);

public sealed record SnoozeReminderRequest(int SnoozeMinutes = 15);

public interface IReminderRepository
{
    Task<PagedResult<ReminderDto>> SearchAsync(
        ReminderListQuery query,
        bool canManageAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken);

    Task<ReminderDto?> GetDtoByIdAsync(Guid reminderId, CancellationToken cancellationToken);
    Task<Domain.Entities.Operations.Reminder?> GetTrackedByIdAsync(Guid reminderId, CancellationToken cancellationToken);
    Task AddAsync(Domain.Entities.Operations.Reminder reminder, CancellationToken cancellationToken);
    Task<int> DispatchDueRemindersAsync(DateTime utcNow, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IReminderService
{
    Task<Result<PagedResult<ReminderDto>>> ListAsync(ReminderListQuery query, CancellationToken cancellationToken);
    Task<Result<ReminderDto>> CreateAsync(SaveReminderRequest request, CancellationToken cancellationToken);
    Task<Result<ReminderDto>> UpdateAsync(Guid reminderId, SaveReminderRequest request, CancellationToken cancellationToken);
    Task<Result<ReminderDto>> CompleteAsync(Guid reminderId, CancellationToken cancellationToken);
    Task<Result<ReminderDto>> SnoozeAsync(Guid reminderId, int snoozeMinutes, CancellationToken cancellationToken);
    Task<Result> DeleteAsync(Guid reminderId, CancellationToken cancellationToken);
}
