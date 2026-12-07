using AstroX.Application.Common;
using AstroX.Application.Reminders.Contracts;
using AstroX.Domain.Enums;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/reminders")]
[Authorize]
public sealed class RemindersController(IReminderService reminderService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<ReminderDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] ReminderStatus? status = null,
        [FromQuery] ReminderCategory? category = null,
        [FromQuery] bool includeCompleted = false,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await reminderService.ListAsync(
            new ReminderListQuery(status, category, includeCompleted, page, pageSize),
            cancellationToken));

    [HttpPost]
    [ProducesResponseType(typeof(ReminderDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] SaveReminderRequest request,
        [FromServices] IValidator<SaveReminderRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await reminderService.CreateAsync(request, cancellationToken);
        return result.IsSuccess ? StatusCode(StatusCodes.Status201Created, result.Value) : ToActionResult(result);
    }

    [HttpPut("{reminderId:guid}")]
    [ProducesResponseType(typeof(ReminderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        Guid reminderId,
        [FromBody] SaveReminderRequest request,
        [FromServices] IValidator<SaveReminderRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await reminderService.UpdateAsync(reminderId, request, cancellationToken));
    }

    [HttpPost("{reminderId:guid}/complete")]
    [ProducesResponseType(typeof(ReminderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Complete(Guid reminderId, CancellationToken cancellationToken) =>
        ToActionResult(await reminderService.CompleteAsync(reminderId, cancellationToken));

    [HttpPost("{reminderId:guid}/snooze")]
    [ProducesResponseType(typeof(ReminderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Snooze(
        Guid reminderId,
        [FromBody] SnoozeReminderRequest request,
        [FromServices] IValidator<SnoozeReminderRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await reminderService.SnoozeAsync(reminderId, request.SnoozeMinutes, cancellationToken));
    }

    [HttpDelete("{reminderId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid reminderId, CancellationToken cancellationToken) =>
        ToActionResult(await reminderService.DeleteAsync(reminderId, cancellationToken));
}
