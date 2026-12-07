using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Tasks.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Tasks.Services;

public sealed class TaskService(
    ITaskRepository repository,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : ITaskService
{
    public async Task<Result<PagedResult<TaskSummaryDto>>> ListAsync(
        TaskListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<TaskSummaryDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewAll = perms.Contains(PermissionCodes.TasksViewAll);
        var canViewAssigned = perms.Contains(PermissionCodes.TasksViewAssigned);

        if (!canViewAll && !canViewAssigned)
            return Result<PagedResult<TaskSummaryDto>>.Failure("tasks.forbidden", "You do not have permission to view tasks.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 200)
        };

        return Result<PagedResult<TaskSummaryDto>>.Success(
            await repository.SearchAsync(normalized, canViewAll, currentUserService.EmployeeId, dateTimeProvider.UtcNow, cancellationToken));
    }

    public async Task<Result<TaskDetailDto>> GetByIdAsync(Guid taskId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(taskId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<TaskDetailDto>.Failure(auth.Error!);

        var detail = await repository.GetDetailByIdAsync(taskId, dateTimeProvider.UtcNow, cancellationToken);
        return detail is null
            ? Result<TaskDetailDto>.Failure("tasks.not_found", "Task not found.", 404)
            : Result<TaskDetailDto>.Success(detail);
    }

    public async Task<Result<TaskDetailDto>> CreateAsync(
        CreateTaskRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        var actorEmployeeId = currentUserService.EmployeeId;
        if (!userId.HasValue || !actorEmployeeId.HasValue)
            return Result<TaskDetailDto>.Failure("auth.unauthorized", "Employee profile is required.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.TasksAssign))
            return Result<TaskDetailDto>.Failure("tasks.forbidden", "You do not have permission to create or assign tasks.", 403);

        var assigneeId = request.AssignedEmployeeId ?? actorEmployeeId.Value;
        if (!await repository.EmployeeExistsAsync(assigneeId, cancellationToken))
            return Result<TaskDetailDto>.Failure("tasks.invalid_assignee", "Assigned employee does not exist.", 400);

        var now = dateTimeProvider.UtcNow;
        var task = new TaskItem
        {
            Title = request.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            Priority = request.Priority,
            Status = TaskItemStatus.Pending,
            AssignedEmployeeId = assigneeId,
            CreatedByEmployeeId = actorEmployeeId.Value,
            StartDate = request.StartDateUtc,
            DueDate = request.DueDateUtc,
            RelatedClientId = request.RelatedClientId,
            RelatedLeadId = request.RelatedLeadId,
            RelatedProjectId = request.RelatedProjectId,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        await repository.AddTaskAsync(task, cancellationToken);

        if (task.DueDate.HasValue && task.DueDate.Value > now)
        {
            await repository.AddReminderAsync(new Reminder
            {
                Title = $"Task Deadline: {task.Title}",
                Description = task.Description,
                Category = ReminderCategory.TaskDeadline,
                RemindAt = task.DueDate.Value.AddHours(-2) > now ? task.DueDate.Value.AddHours(-2) : task.DueDate.Value,
                RepeatFrequency = RepeatFrequency.None,
                Status = ReminderStatus.Pending,
                AssignedEmployeeId = assigneeId,
                RelatedEntityType = "Task",
                RelatedEntityId = task.Id,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId.Value,
                UpdatedBy = userId.Value
            }, cancellationToken);
        }

        var assigneeUserId = await repository.GetUserIdByEmployeeIdAsync(assigneeId, cancellationToken);
        if (assigneeUserId.HasValue)
        {
            await repository.AddNotificationAsync(new Notification
            {
                RecipientUserId = assigneeUserId.Value,
                Type = NotificationType.TaskAssigned,
                Title = "New Task Assigned",
                Message = $"You have been assigned \"{task.Title}\" ({task.Priority} priority).",
                RelatedEntityType = "Task",
                RelatedEntityId = task.Id,
                CreatedAt = now,
                UpdatedAt = now
            }, cancellationToken);
        }

        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "tasks.created",
            "Task",
            task.Id,
            $"Task '{task.Title}' assigned to employee {assigneeId}",
            cancellationToken: cancellationToken);

        return Result<TaskDetailDto>.Success((await repository.GetDetailByIdAsync(task.Id, now, cancellationToken))!);
    }

    public async Task<Result<TaskDetailDto>> UpdateAsync(
        Guid taskId,
        UpdateTaskRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<TaskDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.TasksAssign))
            return Result<TaskDetailDto>.Failure("tasks.forbidden", "You do not have permission to edit task assignments.", 403);

        var task = await repository.GetByIdAsync(taskId, cancellationToken);
        if (task is null)
            return Result<TaskDetailDto>.Failure("tasks.not_found", "Task not found.", 404);

        var previousAssigneeId = task.AssignedEmployeeId;
        var nextAssigneeId = request.AssignedEmployeeId ?? previousAssigneeId;
        if (!await repository.EmployeeExistsAsync(nextAssigneeId, cancellationToken))
            return Result<TaskDetailDto>.Failure("tasks.invalid_assignee", "Assigned employee does not exist.", 400);

        var now = dateTimeProvider.UtcNow;
        task.Title = request.Title.Trim();
        task.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        task.Priority = request.Priority;
        task.AssignedEmployeeId = nextAssigneeId;
        task.StartDate = request.StartDateUtc;
        task.DueDate = request.DueDateUtc;
        task.RelatedClientId = request.RelatedClientId;
        task.RelatedLeadId = request.RelatedLeadId;
        task.RelatedProjectId = request.RelatedProjectId;
        task.UpdatedAt = now;
        task.UpdatedBy = userId.Value;

        if (nextAssigneeId != previousAssigneeId)
        {
            var nextUserId = await repository.GetUserIdByEmployeeIdAsync(nextAssigneeId, cancellationToken);
            if (nextUserId.HasValue)
            {
                await repository.AddNotificationAsync(new Notification
                {
                    RecipientUserId = nextUserId.Value,
                    Type = NotificationType.TaskAssigned,
                    Title = "Task Reassigned",
                    Message = $"Task \"{task.Title}\" has been assigned to you.",
                    RelatedEntityType = "Task",
                    RelatedEntityId = task.Id,
                    CreatedAt = now,
                    UpdatedAt = now
                }, cancellationToken);
            }
        }

        await repository.SaveChangesAsync(cancellationToken);
        await auditLogger.LogAsync("tasks.updated", "Task", task.Id, $"Task '{task.Title}' updated", cancellationToken: cancellationToken);

        return Result<TaskDetailDto>.Success((await repository.GetDetailByIdAsync(task.Id, now, cancellationToken))!);
    }

    public async Task<Result<TaskDetailDto>> UpdateStatusAsync(
        Guid taskId,
        UpdateTaskStatusRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(taskId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<TaskDetailDto>.Failure(auth.Error!);

        var (task, perms) = auth.Value;
        if (!perms.Contains(PermissionCodes.TasksUpdateStatus) && !perms.Contains(PermissionCodes.TasksAssign))
            return Result<TaskDetailDto>.Failure("tasks.forbidden", "You do not have permission to update task status.", 403);

        var now = dateTimeProvider.UtcNow;
        var previousStatus = task.Status;
        task.Status = request.Status;
        task.CompletedAt = request.Status == TaskItemStatus.Completed ? now : null;
        task.UpdatedAt = now;
        task.UpdatedBy = currentUserService.UserId;

        if (!string.IsNullOrWhiteSpace(request.Comment) && currentUserService.EmployeeId.HasValue)
        {
            await repository.AddCommentAsync(new TaskComment
            {
                TaskId = task.Id,
                AuthorEmployeeId = currentUserService.EmployeeId.Value,
                Content = request.Comment.Trim(),
                IsReviewRequest = request.Status == TaskItemStatus.UnderReview,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = currentUserService.UserId,
                UpdatedBy = currentUserService.UserId
            }, cancellationToken);
        }

        if (request.Status == TaskItemStatus.UnderReview && task.CreatedByEmployeeId != task.AssignedEmployeeId)
        {
            var creatorUserId = await repository.GetUserIdByEmployeeIdAsync(task.CreatedByEmployeeId, cancellationToken);
            if (creatorUserId.HasValue)
            {
                await repository.AddNotificationAsync(new Notification
                {
                    RecipientUserId = creatorUserId.Value,
                    Type = NotificationType.TaskDeadline,
                    Title = "Task Ready for Review",
                    Message = $"Task \"{task.Title}\" was submitted for review.",
                    RelatedEntityType = "Task",
                    RelatedEntityId = task.Id,
                    CreatedAt = now,
                    UpdatedAt = now
                }, cancellationToken);
            }
        }

        await repository.SaveChangesAsync(cancellationToken);
        await auditLogger.LogAsync(
            "tasks.status_changed",
            "Task",
            task.Id,
            $"Task '{task.Title}' status changed from {previousStatus} to {request.Status}",
            cancellationToken: cancellationToken);

        return Result<TaskDetailDto>.Success((await repository.GetDetailByIdAsync(task.Id, now, cancellationToken))!);
    }

    public async Task<Result<TaskCommentDto>> AddCommentAsync(
        Guid taskId,
        AddTaskCommentRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(taskId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<TaskCommentDto>.Failure(auth.Error!);

        var (task, perms) = auth.Value;
        if (!perms.Contains(PermissionCodes.TasksUpdateStatus) && !perms.Contains(PermissionCodes.TasksAssign))
            return Result<TaskCommentDto>.Failure("tasks.forbidden", "You do not have permission to comment on tasks.", 403);

        var actorEmployeeId = currentUserService.EmployeeId;
        if (!actorEmployeeId.HasValue)
            return Result<TaskCommentDto>.Failure("tasks.employee_required", "Employee profile is required.", 400);

        var now = dateTimeProvider.UtcNow;
        var comment = new TaskComment
        {
            TaskId = task.Id,
            AuthorEmployeeId = actorEmployeeId.Value,
            Content = request.Content.Trim(),
            IsReviewRequest = request.IsReviewRequest,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = currentUserService.UserId,
            UpdatedBy = currentUserService.UserId
        };

        if (request.IsReviewRequest && task.Status is TaskItemStatus.Pending or TaskItemStatus.InProgress)
        {
            task.Status = TaskItemStatus.UnderReview;
            task.UpdatedAt = now;
            task.UpdatedBy = currentUserService.UserId;
        }

        await repository.AddCommentAsync(comment, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        var detail = await repository.GetDetailByIdAsync(task.Id, now, cancellationToken);
        var dto = detail?.Comments.FirstOrDefault(c => c.Id == comment.Id);
        return dto is null
            ? Result<TaskCommentDto>.Failure("tasks.comment_error", "Comment saved but could not load detail.", 500)
            : Result<TaskCommentDto>.Success(dto);
    }

    public async Task<Result<TaskDetailDto>> ReviewAsync(
        Guid taskId,
        ReviewTaskRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        var actorEmployeeId = currentUserService.EmployeeId;
        if (!userId.HasValue || !actorEmployeeId.HasValue)
            return Result<TaskDetailDto>.Failure("auth.unauthorized", "Employee profile is required.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.TasksAssign))
            return Result<TaskDetailDto>.Failure("tasks.forbidden", "Only task managers/admins can approve or reject task reviews.", 403);

        var task = await repository.GetByIdAsync(taskId, cancellationToken);
        if (task is null)
            return Result<TaskDetailDto>.Failure("tasks.not_found", "Task not found.", 404);

        var now = dateTimeProvider.UtcNow;
        task.Status = request.Approved ? TaskItemStatus.Completed : TaskItemStatus.InProgress;
        task.CompletedAt = request.Approved ? now : null;
        task.UpdatedAt = now;
        task.UpdatedBy = userId.Value;

        if (!string.IsNullOrWhiteSpace(request.Comment))
        {
            await repository.AddCommentAsync(new TaskComment
            {
                TaskId = task.Id,
                AuthorEmployeeId = actorEmployeeId.Value,
                Content = (request.Approved ? "[Review Approved] " : "[Changes Requested] ") + request.Comment.Trim(),
                IsReviewRequest = false,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId.Value,
                UpdatedBy = userId.Value
            }, cancellationToken);
        }

        var assigneeUserId = await repository.GetUserIdByEmployeeIdAsync(task.AssignedEmployeeId, cancellationToken);
        if (assigneeUserId.HasValue)
        {
            await repository.AddNotificationAsync(new Notification
            {
                RecipientUserId = assigneeUserId.Value,
                Type = NotificationType.TaskDeadline,
                Title = request.Approved ? "Task Approved & Completed" : "Task Changes Requested",
                Message = request.Approved
                    ? $"\"{task.Title}\" has been approved."
                    : $"Changes requested on \"{task.Title}\"{(string.IsNullOrWhiteSpace(request.Comment) ? "." : $": {request.Comment.Trim()}")}",
                RelatedEntityType = "Task",
                RelatedEntityId = task.Id,
                CreatedAt = now,
                UpdatedAt = now
            }, cancellationToken);
        }

        await repository.SaveChangesAsync(cancellationToken);
        await auditLogger.LogAsync(
            request.Approved ? "tasks.review_approved" : "tasks.review_rejected",
            "Task",
            task.Id,
            $"Task '{task.Title}' {(request.Approved ? "approved" : "sent back to InProgress")}",
            cancellationToken: cancellationToken);

        return Result<TaskDetailDto>.Success((await repository.GetDetailByIdAsync(task.Id, now, cancellationToken))!);
    }

    public async Task<Result> DeleteAsync(Guid taskId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (!perms.Contains(PermissionCodes.TasksAssign))
            return Result.Failure("tasks.forbidden", "You do not have permission to delete tasks.", 403);

        var task = await repository.GetByIdAsync(taskId, cancellationToken);
        if (task is null)
            return Result.Failure("tasks.not_found", "Task not found.", 404);

        var now = dateTimeProvider.UtcNow;
        task.DeletedAt = now;
        task.UpdatedAt = now;
        task.UpdatedBy = userId.Value;

        await repository.SaveChangesAsync(cancellationToken);
        await auditLogger.LogAsync("tasks.deleted", "Task", task.Id, $"Task '{task.Title}' soft-deleted", cancellationToken: cancellationToken);

        return Result.Success();
    }

    private async Task<Result<(TaskItem Task, IReadOnlySet<string> Permissions)>> AuthorizeReadAsync(
        Guid taskId,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<(TaskItem, IReadOnlySet<string>)>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewAll = perms.Contains(PermissionCodes.TasksViewAll);
        var canViewAssigned = perms.Contains(PermissionCodes.TasksViewAssigned);

        if (!canViewAll && !canViewAssigned)
            return Result<(TaskItem, IReadOnlySet<string>)>.Failure("tasks.forbidden", "You do not have permission to view tasks.", 403);

        var task = await repository.GetByIdAsync(taskId, cancellationToken);
        if (task is null)
            return Result<(TaskItem, IReadOnlySet<string>)>.Failure("tasks.not_found", "Task not found.", 404);

        if (!canViewAll &&
            task.AssignedEmployeeId != currentUserService.EmployeeId &&
            task.CreatedByEmployeeId != currentUserService.EmployeeId)
        {
            return Result<(TaskItem, IReadOnlySet<string>)>.Failure("tasks.forbidden", "You can only access tasks assigned to or created by you.", 403);
        }

        return Result<(TaskItem, IReadOnlySet<string>)>.Success((task, perms));
    }
}
