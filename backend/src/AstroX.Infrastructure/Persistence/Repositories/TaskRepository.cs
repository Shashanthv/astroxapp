using AstroX.Application.Common;
using AstroX.Application.Tasks.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class TaskRepository(AstroXDbContext dbContext) : ITaskRepository
{
    public async Task<PagedResult<TaskSummaryDto>> SearchAsync(
        TaskListQuery query,
        bool canViewAll,
        Guid? employeeId,
        DateTime utcNow,
        CancellationToken cancellationToken)
    {
        var tasks = dbContext.Tasks.AsNoTracking().AsQueryable();

        if (!canViewAll)
        {
            tasks = employeeId.HasValue
                ? tasks.Where(t => t.AssignedEmployeeId == employeeId.Value || t.CreatedByEmployeeId == employeeId.Value)
                : tasks.Where(_ => false);
        }

        if (query.Status.HasValue)
            tasks = tasks.Where(t => t.Status == query.Status.Value);

        if (query.Priority.HasValue)
            tasks = tasks.Where(t => t.Priority == query.Priority.Value);

        if (query.AssignedEmployeeId.HasValue)
            tasks = tasks.Where(t => t.AssignedEmployeeId == query.AssignedEmployeeId.Value);

        if (query.ClientId.HasValue)
            tasks = tasks.Where(t => t.RelatedClientId == query.ClientId.Value);

        if (query.LeadId.HasValue)
            tasks = tasks.Where(t => t.RelatedLeadId == query.LeadId.Value);

        if (query.OverdueOnly)
        {
            tasks = tasks.Where(t =>
                t.DueDate.HasValue &&
                t.DueDate.Value < utcNow &&
                t.Status != TaskItemStatus.Completed &&
                t.Status != TaskItemStatus.Cancelled);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            tasks = tasks.Where(t =>
                EF.Functions.ILike(t.Title, $"%{term}%") ||
                (t.Description != null && EF.Functions.ILike(t.Description, $"%{term}%")));
        }

        var totalCount = await tasks.CountAsync(cancellationToken);

        var items = await tasks
            .OrderBy(t => t.Status == TaskItemStatus.Completed || t.Status == TaskItemStatus.Cancelled ? 1 : 0)
            .ThenByDescending(t => t.Priority)
            .ThenBy(t => t.DueDate ?? DateTime.MaxValue)
            .ThenByDescending(t => t.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(t => new TaskSummaryDto(
                t.Id,
                t.Title,
                t.Priority.ToString(),
                t.Status.ToString(),
                t.StartDate,
                t.DueDate,
                t.CompletedAt,
                t.AssignedEmployeeId,
                t.AssignedEmployee.FullName,
                t.CreatedByEmployeeId,
                t.CreatedByEmployee.FullName,
                t.RelatedClientId,
                t.RelatedClient != null ? t.RelatedClient.BusinessName : null,
                t.RelatedLeadId,
                t.RelatedLead != null ? t.RelatedLead.BusinessName : null,
                t.Comments.Count(c => c.DeletedAt == null),
                t.DueDate.HasValue && t.DueDate.Value < utcNow && t.Status != TaskItemStatus.Completed && t.Status != TaskItemStatus.Cancelled,
                t.CreatedAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<TaskSummaryDto>(items, query.Page, query.PageSize, totalCount);
    }

    public Task<TaskItem?> GetByIdAsync(Guid taskId, CancellationToken cancellationToken) =>
        dbContext.Tasks.FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);

    public async Task<TaskDetailDto?> GetDetailByIdAsync(Guid taskId, DateTime utcNow, CancellationToken cancellationToken)
    {
        var detail = await dbContext.Tasks.AsNoTracking()
            .Where(t => t.Id == taskId)
            .Select(t => new
            {
                t.Id,
                t.Title,
                t.Description,
                Priority = t.Priority.ToString(),
                Status = t.Status.ToString(),
                t.StartDate,
                t.DueDate,
                t.CompletedAt,
                t.AssignedEmployeeId,
                AssignedEmployeeName = t.AssignedEmployee.FullName,
                t.CreatedByEmployeeId,
                CreatedByEmployeeName = t.CreatedByEmployee.FullName,
                t.RelatedClientId,
                RelatedClientName = t.RelatedClient != null ? t.RelatedClient.BusinessName : null,
                t.RelatedLeadId,
                RelatedLeadName = t.RelatedLead != null ? t.RelatedLead.BusinessName : null,
                t.RelatedProjectId,
                t.SourceMeetingNoteId,
                IsOverdue = t.DueDate.HasValue && t.DueDate.Value < utcNow && t.Status != TaskItemStatus.Completed && t.Status != TaskItemStatus.Cancelled,
                Comments = t.Comments
                    .OrderByDescending(c => c.CreatedAt)
                    .Select(c => new TaskCommentDto(
                        c.Id,
                        c.TaskId,
                        c.AuthorEmployeeId,
                        c.AuthorEmployee.FullName,
                        c.Content,
                        c.IsReviewRequest,
                        c.CreatedAt))
                    .ToList(),
                t.CreatedAt,
                t.UpdatedAt
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (detail is null) return null;

        return new TaskDetailDto(
            detail.Id,
            detail.Title,
            detail.Description,
            detail.Priority,
            detail.Status,
            detail.StartDate,
            detail.DueDate,
            detail.CompletedAt,
            detail.AssignedEmployeeId,
            detail.AssignedEmployeeName,
            detail.CreatedByEmployeeId,
            detail.CreatedByEmployeeName,
            detail.RelatedClientId,
            detail.RelatedClientName,
            detail.RelatedLeadId,
            detail.RelatedLeadName,
            detail.RelatedProjectId,
            detail.SourceMeetingNoteId,
            detail.IsOverdue,
            detail.Comments,
            detail.CreatedAt,
            detail.UpdatedAt);
    }

    public Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken) =>
        dbContext.Employees.AsNoTracking().AnyAsync(e => e.Id == employeeId, cancellationToken);

    public async Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken)
    {
        return await dbContext.Employees.AsNoTracking()
            .Where(e => e.Id == employeeId)
            .Select(e => (Guid?)e.UserId)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public async Task AddTaskAsync(TaskItem task, CancellationToken cancellationToken) =>
        await dbContext.Tasks.AddAsync(task, cancellationToken);

    public async Task AddCommentAsync(TaskComment comment, CancellationToken cancellationToken) =>
        await dbContext.TaskComments.AddAsync(comment, cancellationToken);

    public async Task AddReminderAsync(Reminder reminder, CancellationToken cancellationToken) =>
        await dbContext.Reminders.AddAsync(reminder, cancellationToken);

    public async Task AddNotificationAsync(Notification notification, CancellationToken cancellationToken) =>
        await dbContext.Notifications.AddAsync(notification, cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        dbContext.SaveChangesAsync(cancellationToken);
}
