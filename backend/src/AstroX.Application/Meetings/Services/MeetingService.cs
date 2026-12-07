using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Meetings.Contracts;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Meetings.Services;

public sealed class MeetingService(
    IMeetingRepository repository,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : IMeetingService
{
    public async Task<Result<PagedResult<MeetingSummaryDto>>> ListAsync(
        MeetingListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<MeetingSummaryDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewAll = perms.Contains(PermissionCodes.MeetingsViewAll);
        var canViewAssigned = perms.Contains(PermissionCodes.MeetingsViewAssigned);

        if (!canViewAll && !canViewAssigned)
            return Result<PagedResult<MeetingSummaryDto>>.Failure("meetings.forbidden", "You do not have permission to view meetings.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 200)
        };

        return Result<PagedResult<MeetingSummaryDto>>.Success(
            await repository.SearchAsync(normalized, canViewAll, currentUserService.EmployeeId, cancellationToken));
    }

    public async Task<Result<MeetingDetailDto>> GetByIdAsync(Guid meetingId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(meetingId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<MeetingDetailDto>.Failure(auth.Error!);

        var detail = await repository.GetDetailByIdAsync(meetingId, cancellationToken);
        return detail is null
            ? Result<MeetingDetailDto>.Failure("meetings.not_found", "Meeting not found.", 404)
            : Result<MeetingDetailDto>.Success(detail);
    }

    public async Task<Result<MeetingDetailDto>> CreateAsync(
        SaveMeetingRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<MeetingDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var assignedEmpId = request.AssignedEmployeeId ?? currentUserService.EmployeeId;
        if (!assignedEmpId.HasValue)
            return Result<MeetingDetailDto>.Failure("meetings.assignee_required", "Assigned employee is required.", 400);

        var now = dateTimeProvider.UtcNow;
        var meeting = new Meeting
        {
            Title = request.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            ClientId = request.ClientId,
            LeadId = request.LeadId,
            ProjectId = request.ProjectId,
            MeetingDate = request.MeetingDate,
            StartTime = request.StartTime,
            EndTime = request.EndTime,
            Location = string.IsNullOrWhiteSpace(request.Location) ? null : request.Location.Trim(),
            MeetingType = request.MeetingType,
            Status = MeetingStatus.Scheduled,
            AssignedEmployeeId = assignedEmpId.Value,
            Agenda = string.IsNullOrWhiteSpace(request.Agenda) ? null : request.Agenda.Trim(),
            GoogleMeetLink = string.IsNullOrWhiteSpace(request.GoogleMeetLink) ? null : request.GoogleMeetLink.Trim(),
            ReminderMinutesBefore = request.ReminderMinutesBefore,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        var participantUserIds = new HashSet<Guid>();
        var ownerUserId = await repository.GetUserIdByEmployeeIdAsync(assignedEmpId.Value, cancellationToken);
        if (ownerUserId.HasValue) participantUserIds.Add(ownerUserId.Value);

        if (request.Participants is { Count: > 0 })
        {
            foreach (var p in request.Participants)
            {
                meeting.Participants.Add(new MeetingParticipant
                {
                    MeetingId = meeting.Id,
                    EmployeeId = p.EmployeeId,
                    ExternalName = string.IsNullOrWhiteSpace(p.ExternalName) ? null : p.ExternalName.Trim(),
                    ExternalEmail = string.IsNullOrWhiteSpace(p.ExternalEmail) ? null : p.ExternalEmail.Trim(),
                    AttendanceStatus = ParticipantAttendanceStatus.Invited,
                    CreatedAt = now,
                    UpdatedAt = now,
                    CreatedBy = userId.Value,
                    UpdatedBy = userId.Value
                });

                if (p.EmployeeId.HasValue)
                {
                    var pUserId = await repository.GetUserIdByEmployeeIdAsync(p.EmployeeId.Value, cancellationToken);
                    if (pUserId.HasValue) participantUserIds.Add(pUserId.Value);
                }
            }
        }

        await repository.AddMeetingAsync(meeting, cancellationToken);

        // Schedule automatic backend reminder before meeting start
        if (request.ReminderMinutesBefore > 0)
        {
            var meetingStartUtc = request.MeetingDate.ToDateTime(request.StartTime, DateTimeKind.Utc);
            var remindAt = meetingStartUtc.AddMinutes(-request.ReminderMinutesBefore);
            await repository.AddReminderAsync(new Reminder
            {
                Title = $"Meeting: {meeting.Title}",
                Description = $"Starts at {meeting.StartTime} ({meeting.MeetingType})",
                Category = ReminderCategory.MeetingReminder,
                RemindAt = remindAt > now ? remindAt : now,
                Status = ReminderStatus.Pending,
                AssignedEmployeeId = assignedEmpId.Value,
                RelatedEntityType = "Meeting",
                RelatedEntityId = meeting.Id,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId.Value,
                UpdatedBy = userId.Value
            }, cancellationToken);
        }

        foreach (var recipientId in participantUserIds)
        {
            await repository.AddNotificationAsync(new Notification
            {
                RecipientUserId = recipientId,
                Type = NotificationType.NewMeeting,
                Title = "New Meeting Scheduled",
                Message = $"{meeting.Title} on {meeting.MeetingDate:yyyy-MM-dd} at {meeting.StartTime}.",
                RelatedEntityType = "Meeting",
                RelatedEntityId = meeting.Id,
                CreatedAt = now,
                UpdatedAt = now
            }, cancellationToken);
        }

        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Meetings.Scheduled",
            "Meeting",
            meeting.Id,
            $"Scheduled meeting '{meeting.Title}' for {meeting.MeetingDate:yyyy-MM-dd} {meeting.StartTime}-{meeting.EndTime}.",
            cancellationToken: cancellationToken);

        return Result<MeetingDetailDto>.Success((await repository.GetDetailByIdAsync(meeting.Id, cancellationToken))!);
    }

    public async Task<Result<MeetingDetailDto>> RescheduleAsync(
        Guid meetingId,
        RescheduleMeetingRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(meetingId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<MeetingDetailDto>.Failure(auth.Error!);

        var meeting = auth.Value!;
        var now = dateTimeProvider.UtcNow;

        meeting.MeetingDate = request.MeetingDate;
        meeting.StartTime = request.StartTime;
        meeting.EndTime = request.EndTime;
        if (request.Location is not null)
            meeting.Location = string.IsNullOrWhiteSpace(request.Location) ? null : request.Location.Trim();
        meeting.Status = MeetingStatus.Rescheduled;
        meeting.UpdatedAt = now;
        meeting.UpdatedBy = currentUserService.UserId;

        var ownerUserId = await repository.GetUserIdByEmployeeIdAsync(meeting.AssignedEmployeeId, cancellationToken);
        if (ownerUserId.HasValue)
        {
            await repository.AddNotificationAsync(new Notification
            {
                RecipientUserId = ownerUserId.Value,
                Type = NotificationType.MeetingUpdated,
                Title = "Meeting Rescheduled",
                Message = $"{meeting.Title} moved to {meeting.MeetingDate:yyyy-MM-dd} at {meeting.StartTime}.",
                RelatedEntityType = "Meeting",
                RelatedEntityId = meeting.Id,
                CreatedAt = now,
                UpdatedAt = now
            }, cancellationToken);
        }

        await repository.SaveChangesAsync(cancellationToken);
        return Result<MeetingDetailDto>.Success((await repository.GetDetailByIdAsync(meeting.Id, cancellationToken))!);
    }

    public async Task<Result<MeetingDetailDto>> CancelAsync(Guid meetingId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(meetingId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<MeetingDetailDto>.Failure(auth.Error!);

        var meeting = auth.Value!;
        meeting.Status = MeetingStatus.Cancelled;
        meeting.UpdatedAt = dateTimeProvider.UtcNow;
        meeting.UpdatedBy = currentUserService.UserId;
        await repository.SaveChangesAsync(cancellationToken);
        return Result<MeetingDetailDto>.Success((await repository.GetDetailByIdAsync(meeting.Id, cancellationToken))!);
    }

    public async Task<Result<MeetingDetailDto>> CompleteAsync(Guid meetingId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(meetingId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<MeetingDetailDto>.Failure(auth.Error!);

        var meeting = auth.Value!;
        meeting.Status = MeetingStatus.Completed;
        meeting.UpdatedAt = dateTimeProvider.UtcNow;
        meeting.UpdatedBy = currentUserService.UserId;
        await repository.SaveChangesAsync(cancellationToken);
        return Result<MeetingDetailDto>.Success((await repository.GetDetailByIdAsync(meeting.Id, cancellationToken))!);
    }

    public async Task<Result<IReadOnlyList<MeetingNoteDto>>> GetNotesHistoryAsync(
        Guid meetingId,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(meetingId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<IReadOnlyList<MeetingNoteDto>>.Failure(auth.Error!);

        return Result<IReadOnlyList<MeetingNoteDto>>.Success(await repository.GetNotesHistoryAsync(meetingId, cancellationToken));
    }

    public async Task<Result<MeetingNoteDto>> AddNoteVersionAsync(
        Guid meetingId,
        AddMeetingNoteRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(meetingId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<MeetingNoteDto>.Failure(auth.Error!);

        var now = dateTimeProvider.UtcNow;
        var userId = currentUserService.UserId!.Value;
        var latestVersion = await repository.GetLatestNoteVersionAsync(meetingId, cancellationToken);
        await repository.MarkExistingNotesNonLatestAsync(meetingId, cancellationToken);

        var note = new MeetingNote
        {
            MeetingId = meetingId,
            VersionNumber = latestVersion + 1,
            Summary = request.Summary.Trim(),
            DiscussionPoints = string.IsNullOrWhiteSpace(request.DiscussionPoints) ? null : request.DiscussionPoints.Trim(),
            ClientRequirements = string.IsNullOrWhiteSpace(request.ClientRequirements) ? null : request.ClientRequirements.Trim(),
            DecisionsTaken = string.IsNullOrWhiteSpace(request.DecisionsTaken) ? null : request.DecisionsTaken.Trim(),
            PromisedDeliverables = string.IsNullOrWhiteSpace(request.PromisedDeliverables) ? null : request.PromisedDeliverables.Trim(),
            FollowUpActions = string.IsNullOrWhiteSpace(request.FollowUpActions) ? null : request.FollowUpActions.Trim(),
            ResponsibleEmployeeId = request.ResponsibleEmployeeId ?? currentUserService.EmployeeId,
            NextMeetingDate = request.NextMeetingDate,
            IsLatest = true,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId,
            UpdatedBy = userId
        };

        await repository.AddNoteAsync(note, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "MeetingNotes.VersionAdded",
            "MeetingNote",
            note.Id,
            $"Added Meeting Note v{note.VersionNumber} for meeting '{auth.Value!.Title}'.",
            cancellationToken: cancellationToken);

        var history = await repository.GetNotesHistoryAsync(meetingId, cancellationToken);
        return Result<MeetingNoteDto>.Success(history.First(n => n.Id == note.Id));
    }

    public async Task<Result<Guid>> ConvertNoteToTaskAsync(
        Guid meetingId,
        Guid noteId,
        ConvertMeetingNoteToTaskRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(meetingId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<Guid>.Failure(auth.Error!);

        var meeting = auth.Value!;
        var note = await repository.GetNoteByIdAsync(meetingId, noteId, cancellationToken);
        if (note is null)
            return Result<Guid>.Failure("meeting_notes.not_found", "Meeting note not found.", 404);

        var creatorEmpId = currentUserService.EmployeeId;
        if (!creatorEmpId.HasValue)
            return Result<Guid>.Failure("meetings.employee_required", "Only linked employee profiles can create tasks.", 403);

        var assignedEmpId = request.AssignedEmployeeId ?? note.ResponsibleEmployeeId ?? meeting.AssignedEmployeeId;
        var now = dateTimeProvider.UtcNow;
        var userId = currentUserService.UserId!.Value;

        var task = new TaskItem
        {
            Title = request.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? note.FollowUpActions ?? note.Summary : request.Description.Trim(),
            AssignedEmployeeId = assignedEmpId,
            CreatedByEmployeeId = creatorEmpId.Value,
            Priority = request.Priority,
            Status = TaskItemStatus.Pending,
            StartDate = now,
            DueDate = request.DueDate,
            RelatedClientId = meeting.ClientId,
            RelatedLeadId = meeting.LeadId,
            RelatedProjectId = meeting.ProjectId,
            SourceMeetingNoteId = note.Id,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId,
            UpdatedBy = userId
        };

        await repository.AddTaskAsync(task, cancellationToken);

        var assigneeUserId = await repository.GetUserIdByEmployeeIdAsync(assignedEmpId, cancellationToken);
        if (assigneeUserId.HasValue)
        {
            await repository.AddNotificationAsync(new Notification
            {
                RecipientUserId = assigneeUserId.Value,
                Type = NotificationType.TaskAssigned,
                Title = "Action Item Assigned",
                Message = $"Task '{task.Title}' created from meeting '{meeting.Title}'.",
                RelatedEntityType = "Task",
                RelatedEntityId = task.Id,
                CreatedAt = now,
                UpdatedAt = now
            }, cancellationToken);
        }

        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "MeetingNotes.ConvertedToTask",
            "Task",
            task.Id,
            $"Converted meeting note v{note.VersionNumber} into task '{task.Title}'.",
            cancellationToken: cancellationToken);

        return Result<Guid>.Success(task.Id);
    }

    private async Task<Result<Meeting>> AuthorizeReadAsync(Guid meetingId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Meeting>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var meeting = await repository.GetTrackedWithParticipantsAsync(meetingId, cancellationToken);
        if (meeting is null)
            return Result<Meeting>.Failure("meetings.not_found", "Meeting not found.", 404);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (perms.Contains(PermissionCodes.MeetingsViewAll))
            return Result<Meeting>.Success(meeting);

        var empId = currentUserService.EmployeeId;
        if (perms.Contains(PermissionCodes.MeetingsViewAssigned) &&
            empId.HasValue &&
            (meeting.AssignedEmployeeId == empId.Value ||
             meeting.Participants.Any(p => p.EmployeeId == empId.Value)))
        {
            return Result<Meeting>.Success(meeting);
        }

        return Result<Meeting>.Failure("meetings.forbidden", "You are not authorized to access this meeting.", 403);
    }
}
