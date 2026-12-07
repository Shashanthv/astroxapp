using AstroX.Application.Common;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;

namespace AstroX.Application.Tasks.Contracts;

public sealed record TaskListQuery(
    TaskItemStatus? Status = null,
    TaskPriority? Priority = null,
    Guid? AssignedEmployeeId = null,
    Guid? ClientId = null,
    Guid? LeadId = null,
    bool OverdueOnly = false,
    string? Search = null,
    int Page = 1,
    int PageSize = 50);

public sealed record TaskSummaryDto(
    Guid Id,
    string Title,
    string Priority,
    string Status,
    DateTime? StartDateUtc,
    DateTime? DueDateUtc,
    DateTime? CompletedAtUtc,
    Guid AssignedEmployeeId,
    string AssignedEmployeeName,
    Guid CreatedByEmployeeId,
    string CreatedByEmployeeName,
    Guid? RelatedClientId,
    string? RelatedClientName,
    Guid? RelatedLeadId,
    string? RelatedLeadName,
    int CommentCount,
    bool IsOverdue,
    DateTime CreatedAtUtc);

public sealed record TaskCommentDto(
    Guid Id,
    Guid TaskId,
    Guid AuthorEmployeeId,
    string AuthorEmployeeName,
    string Content,
    bool IsReviewRequest,
    DateTime CreatedAtUtc);

public sealed record TaskDetailDto(
    Guid Id,
    string Title,
    string? Description,
    string Priority,
    string Status,
    DateTime? StartDateUtc,
    DateTime? DueDateUtc,
    DateTime? CompletedAtUtc,
    Guid AssignedEmployeeId,
    string AssignedEmployeeName,
    Guid CreatedByEmployeeId,
    string CreatedByEmployeeName,
    Guid? RelatedClientId,
    string? RelatedClientName,
    Guid? RelatedLeadId,
    string? RelatedLeadName,
    Guid? RelatedProjectId,
    Guid? SourceMeetingNoteId,
    bool IsOverdue,
    IReadOnlyList<TaskCommentDto> Comments,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record CreateTaskRequest(
    string Title,
    string? Description,
    TaskPriority Priority,
    Guid? AssignedEmployeeId,
    DateTime? StartDateUtc,
    DateTime? DueDateUtc,
    Guid? RelatedClientId,
    Guid? RelatedLeadId,
    Guid? RelatedProjectId);

public sealed record UpdateTaskRequest(
    string Title,
    string? Description,
    TaskPriority Priority,
    Guid? AssignedEmployeeId,
    DateTime? StartDateUtc,
    DateTime? DueDateUtc,
    Guid? RelatedClientId,
    Guid? RelatedLeadId,
    Guid? RelatedProjectId);

public sealed record UpdateTaskStatusRequest(
    TaskItemStatus Status,
    string? Comment);

public sealed record AddTaskCommentRequest(
    string Content,
    bool IsReviewRequest);

public sealed record ReviewTaskRequest(
    bool Approved,
    string? Comment);

public interface ITaskRepository
{
    Task<PagedResult<TaskSummaryDto>> SearchAsync(
        TaskListQuery query,
        bool canViewAll,
        Guid? employeeId,
        DateTime utcNow,
        CancellationToken cancellationToken);

    Task<TaskItem?> GetByIdAsync(Guid taskId, CancellationToken cancellationToken);
    Task<TaskDetailDto?> GetDetailByIdAsync(Guid taskId, DateTime utcNow, CancellationToken cancellationToken);
    Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken);
    Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken);
    Task AddTaskAsync(TaskItem task, CancellationToken cancellationToken);
    Task AddCommentAsync(TaskComment comment, CancellationToken cancellationToken);
    Task AddReminderAsync(Reminder reminder, CancellationToken cancellationToken);
    Task AddNotificationAsync(Notification notification, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface ITaskService
{
    Task<Result<PagedResult<TaskSummaryDto>>> ListAsync(TaskListQuery query, CancellationToken cancellationToken);
    Task<Result<TaskDetailDto>> GetByIdAsync(Guid taskId, CancellationToken cancellationToken);
    Task<Result<TaskDetailDto>> CreateAsync(CreateTaskRequest request, CancellationToken cancellationToken);
    Task<Result<TaskDetailDto>> UpdateAsync(Guid taskId, UpdateTaskRequest request, CancellationToken cancellationToken);
    Task<Result<TaskDetailDto>> UpdateStatusAsync(Guid taskId, UpdateTaskStatusRequest request, CancellationToken cancellationToken);
    Task<Result<TaskCommentDto>> AddCommentAsync(Guid taskId, AddTaskCommentRequest request, CancellationToken cancellationToken);
    Task<Result<TaskDetailDto>> ReviewAsync(Guid taskId, ReviewTaskRequest request, CancellationToken cancellationToken);
    Task<Result> DeleteAsync(Guid taskId, CancellationToken cancellationToken);
}
