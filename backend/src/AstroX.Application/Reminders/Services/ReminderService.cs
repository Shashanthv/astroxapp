using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Reminders.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Reminders.Services;

public sealed class ReminderService(
    IReminderRepository repository,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider) : IReminderService
{
    public async Task<Result<PagedResult<ReminderDto>>> ListAsync(
        ReminderListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<ReminderDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canManageAll = perms.Contains(PermissionCodes.RemindersManageAll);
        var canManagePersonal = perms.Contains(PermissionCodes.RemindersManagePersonal);

        if (!canManageAll && !canManagePersonal)
            return Result<PagedResult<ReminderDto>>.Failure("reminders.forbidden", "You do not have permission to access reminders.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100)
        };

        return Result<PagedResult<ReminderDto>>.Success(
            await repository.SearchAsync(normalized, canManageAll, currentUserService.EmployeeId, cancellationToken));
    }

    public async Task<Result<ReminderDto>> CreateAsync(
        SaveReminderRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<ReminderDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canManageAll = perms.Contains(PermissionCodes.RemindersManageAll);
        var assignedEmpId = request.AssignedEmployeeId ?? currentUserService.EmployeeId;

        if (!assignedEmpId.HasValue)
            return Result<ReminderDto>.Failure("reminders.assignee_required", "Assigned employee is required.", 400);

        if (!canManageAll && assignedEmpId != currentUserService.EmployeeId)
            return Result<ReminderDto>.Failure("reminders.assign_forbidden", "You can only create personal reminders for yourself.", 403);

        var now = dateTimeProvider.UtcNow;
        var reminder = new Reminder
        {
            Title = request.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            Category = request.Category,
            RemindAt = DateTime.SpecifyKind(request.RemindAtUtc, DateTimeKind.Utc),
            RepeatFrequency = request.RepeatFrequency,
            Status = ReminderStatus.Pending,
            AssignedEmployeeId = assignedEmpId.Value,
            RelatedEntityType = string.IsNullOrWhiteSpace(request.RelatedEntityType) ? null : request.RelatedEntityType.Trim(),
            RelatedEntityId = request.RelatedEntityId,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        await repository.AddAsync(reminder, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        return Result<ReminderDto>.Success((await repository.GetDtoByIdAsync(reminder.Id, cancellationToken))!);
    }

    public async Task<Result<ReminderDto>> UpdateAsync(
        Guid reminderId,
        SaveReminderRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeAccessAsync(reminderId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ReminderDto>.Failure(auth.Error!);

        var reminder = auth.Value!;
        reminder.Title = request.Title.Trim();
        reminder.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        reminder.Category = request.Category;
        reminder.RemindAt = DateTime.SpecifyKind(request.RemindAtUtc, DateTimeKind.Utc);
        reminder.RepeatFrequency = request.RepeatFrequency;
        reminder.IsDispatched = false;
        reminder.SnoozedUntil = null;
        reminder.Status = ReminderStatus.Pending;
        reminder.UpdatedAt = dateTimeProvider.UtcNow;
        reminder.UpdatedBy = currentUserService.UserId;

        await repository.SaveChangesAsync(cancellationToken);
        return Result<ReminderDto>.Success((await repository.GetDtoByIdAsync(reminder.Id, cancellationToken))!);
    }

    public async Task<Result<ReminderDto>> CompleteAsync(Guid reminderId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeAccessAsync(reminderId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ReminderDto>.Failure(auth.Error!);

        var reminder = auth.Value!;
        var now = dateTimeProvider.UtcNow;

        if (reminder.RepeatFrequency != RepeatFrequency.None)
        {
            var nextRemindAt = reminder.RepeatFrequency switch
            {
                RepeatFrequency.Daily => reminder.RemindAt.AddDays(1),
                RepeatFrequency.Weekly => reminder.RemindAt.AddDays(7),
                RepeatFrequency.Monthly => reminder.RemindAt.AddMonths(1),
                _ => reminder.RemindAt
            };

            // Create next occurrence and mark current completed so full history is preserved
            await repository.AddAsync(new Reminder
            {
                Title = reminder.Title,
                Description = reminder.Description,
                Category = reminder.Category,
                RemindAt = nextRemindAt,
                RepeatFrequency = reminder.RepeatFrequency,
                Status = ReminderStatus.Pending,
                AssignedEmployeeId = reminder.AssignedEmployeeId,
                RelatedEntityType = reminder.RelatedEntityType,
                RelatedEntityId = reminder.RelatedEntityId,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = currentUserService.UserId,
                UpdatedBy = currentUserService.UserId
            }, cancellationToken);
        }

        reminder.Status = ReminderStatus.Completed;
        reminder.UpdatedAt = now;
        reminder.UpdatedBy = currentUserService.UserId;
        await repository.SaveChangesAsync(cancellationToken);

        return Result<ReminderDto>.Success((await repository.GetDtoByIdAsync(reminder.Id, cancellationToken))!);
    }

    public async Task<Result<ReminderDto>> SnoozeAsync(
        Guid reminderId,
        int snoozeMinutes,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeAccessAsync(reminderId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ReminderDto>.Failure(auth.Error!);

        var reminder = auth.Value!;
        var now = dateTimeProvider.UtcNow;
        reminder.Status = ReminderStatus.Snoozed;
        reminder.SnoozedUntil = now.AddMinutes(snoozeMinutes);
        reminder.IsDispatched = false;
        reminder.UpdatedAt = now;
        reminder.UpdatedBy = currentUserService.UserId;
        await repository.SaveChangesAsync(cancellationToken);

        return Result<ReminderDto>.Success((await repository.GetDtoByIdAsync(reminder.Id, cancellationToken))!);
    }

    public async Task<Result> DeleteAsync(Guid reminderId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeAccessAsync(reminderId, cancellationToken);
        if (!auth.IsSuccess)
            return Result.Failure(auth.Error!);

        auth.Value!.SoftDelete(currentUserService.UserId);
        await repository.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    private async Task<Result<Reminder>> AuthorizeAccessAsync(Guid reminderId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Reminder>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var reminder = await repository.GetTrackedByIdAsync(reminderId, cancellationToken);
        if (reminder is null)
            return Result<Reminder>.Failure("reminders.not_found", "Reminder not found.", 404);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (perms.Contains(PermissionCodes.RemindersManageAll))
            return Result<Reminder>.Success(reminder);

        if (perms.Contains(PermissionCodes.RemindersManagePersonal) &&
            reminder.AssignedEmployeeId == currentUserService.EmployeeId)
            return Result<Reminder>.Success(reminder);

        return Result<Reminder>.Failure("reminders.forbidden", "You are not authorized to access this reminder.", 403);
    }
}
