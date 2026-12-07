using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Meetings.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/meetings")]
[Authorize]
public sealed class MeetingsController(IMeetingService meetingService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<MeetingSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] MeetingStatus? status = null,
        [FromQuery] MeetingType? type = null,
        [FromQuery] Guid? clientId = null,
        [FromQuery] Guid? leadId = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await meetingService.ListAsync(
            new MeetingListQuery(fromDate, toDate, status, type, clientId, leadId, page, pageSize),
            cancellationToken));

    [HttpGet("{meetingId:guid}")]
    [ProducesResponseType(typeof(MeetingDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid meetingId, CancellationToken cancellationToken) =>
        ToActionResult(await meetingService.GetByIdAsync(meetingId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.MeetingsSchedule)]
    [ProducesResponseType(typeof(MeetingDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] SaveMeetingRequest request,
        [FromServices] IValidator<SaveMeetingRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await meetingService.CreateAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { meetingId = result.Value!.Id }, result.Value);
    }

    [HttpPatch("{meetingId:guid}/reschedule")]
    [RequirePermission(PermissionCodes.MeetingsSchedule)]
    [ProducesResponseType(typeof(MeetingDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Reschedule(
        Guid meetingId,
        [FromBody] RescheduleMeetingRequest request,
        [FromServices] IValidator<RescheduleMeetingRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await meetingService.RescheduleAsync(meetingId, request, cancellationToken));
    }

    [HttpPost("{meetingId:guid}/cancel")]
    [RequirePermission(PermissionCodes.MeetingsSchedule)]
    [ProducesResponseType(typeof(MeetingDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Cancel(Guid meetingId, CancellationToken cancellationToken) =>
        ToActionResult(await meetingService.CancelAsync(meetingId, cancellationToken));

    [HttpPost("{meetingId:guid}/complete")]
    [RequirePermission(PermissionCodes.MeetingsSchedule)]
    [ProducesResponseType(typeof(MeetingDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Complete(Guid meetingId, CancellationToken cancellationToken) =>
        ToActionResult(await meetingService.CompleteAsync(meetingId, cancellationToken));

    [HttpGet("{meetingId:guid}/notes")]
    [ProducesResponseType(typeof(IReadOnlyList<MeetingNoteDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetNotes(Guid meetingId, CancellationToken cancellationToken) =>
        ToActionResult(await meetingService.GetNotesHistoryAsync(meetingId, cancellationToken));

    [HttpPost("{meetingId:guid}/notes")]
    [RequirePermission(PermissionCodes.MeetingNotesCreate)]
    [ProducesResponseType(typeof(MeetingNoteDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> AddNoteVersion(
        Guid meetingId,
        [FromBody] AddMeetingNoteRequest request,
        [FromServices] IValidator<AddMeetingNoteRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await meetingService.AddNoteVersionAsync(meetingId, request, cancellationToken);
        return result.IsSuccess ? StatusCode(StatusCodes.Status201Created, result.Value) : ToActionResult(result);
    }

    [HttpPost("{meetingId:guid}/notes/{noteId:guid}/convert-to-task")]
    [RequirePermission(PermissionCodes.MeetingNotesCreate)]
    [ProducesResponseType(typeof(object), StatusCodes.Status201Created)]
    public async Task<IActionResult> ConvertNoteToTask(
        Guid meetingId,
        Guid noteId,
        [FromBody] ConvertMeetingNoteToTaskRequest request,
        [FromServices] IValidator<ConvertMeetingNoteToTaskRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await meetingService.ConvertNoteToTaskAsync(meetingId, noteId, request, cancellationToken);
        return result.IsSuccess ? StatusCode(StatusCodes.Status201Created, new { taskId = result.Value }) : ToActionResult(result);
    }
}
