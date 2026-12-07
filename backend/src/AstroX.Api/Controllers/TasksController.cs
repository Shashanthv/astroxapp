using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Tasks.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/tasks")]
[Authorize]
public sealed class TasksController(ITaskService taskService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<TaskSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] TaskItemStatus? status = null,
        [FromQuery] TaskPriority? priority = null,
        [FromQuery] Guid? assignedEmployeeId = null,
        [FromQuery] Guid? clientId = null,
        [FromQuery] Guid? leadId = null,
        [FromQuery] bool overdueOnly = false,
        [FromQuery] string? search = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await taskService.ListAsync(
            new TaskListQuery(status, priority, assignedEmployeeId, clientId, leadId, overdueOnly, search, page, pageSize),
            cancellationToken));

    [HttpGet("{taskId:guid}")]
    [ProducesResponseType(typeof(TaskDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid taskId, CancellationToken cancellationToken) =>
        ToActionResult(await taskService.GetByIdAsync(taskId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.TasksAssign)]
    [ProducesResponseType(typeof(TaskDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] CreateTaskRequest request,
        [FromServices] IValidator<CreateTaskRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await taskService.CreateAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { taskId = result.Value!.Id }, result.Value);
    }

    [HttpPut("{taskId:guid}")]
    [RequirePermission(PermissionCodes.TasksAssign)]
    [ProducesResponseType(typeof(TaskDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        Guid taskId,
        [FromBody] UpdateTaskRequest request,
        [FromServices] IValidator<UpdateTaskRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await taskService.UpdateAsync(taskId, request, cancellationToken));
    }

    [HttpPatch("{taskId:guid}/status")]
    [RequirePermission(PermissionCodes.TasksUpdateStatus)]
    [ProducesResponseType(typeof(TaskDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateStatus(
        Guid taskId,
        [FromBody] UpdateTaskStatusRequest request,
        [FromServices] IValidator<UpdateTaskStatusRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await taskService.UpdateStatusAsync(taskId, request, cancellationToken));
    }

    [HttpPost("{taskId:guid}/comments")]
    [RequirePermission(PermissionCodes.TasksUpdateStatus)]
    [ProducesResponseType(typeof(TaskCommentDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> AddComment(
        Guid taskId,
        [FromBody] AddTaskCommentRequest request,
        [FromServices] IValidator<AddTaskCommentRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await taskService.AddCommentAsync(taskId, request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);
        return StatusCode(StatusCodes.Status201Created, result.Value);
    }

    [HttpPost("{taskId:guid}/review")]
    [RequirePermission(PermissionCodes.TasksAssign)]
    [ProducesResponseType(typeof(TaskDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Review(
        Guid taskId,
        [FromBody] ReviewTaskRequest request,
        [FromServices] IValidator<ReviewTaskRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await taskService.ReviewAsync(taskId, request, cancellationToken));
    }

    [HttpDelete("{taskId:guid}")]
    [RequirePermission(PermissionCodes.TasksAssign)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid taskId, CancellationToken cancellationToken)
    {
        var result = await taskService.DeleteAsync(taskId, cancellationToken);
        return result.IsSuccess ? NoContent() : ToActionResult(result);
    }
}
