using AstroX.Application.Common;
using AstroX.Domain.Enums;

namespace AstroX.Application.Meetings.Contracts;

public sealed record MeetingListQuery(
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    MeetingStatus? Status = null,
    MeetingType? Type = null,
    Guid? ClientId = null,
    Guid? LeadId = null,
    int Page = 1,
    int PageSize = 50);

public sealed record MeetingParticipantDto(
    Guid Id,
    Guid? EmployeeId,
    string? EmployeeName,
    string? ExternalName,
    string? ExternalEmail,
    string AttendanceStatus);

public sealed record MeetingNoteDto(
    Guid Id,
    int VersionNumber,
    string Summary,
    string? DiscussionPoints,
    string? ClientRequirements,
    string? DecisionsTaken,
    string? PromisedDeliverables,
    string? FollowUpActions,
    Guid? ResponsibleEmployeeId,
    string? ResponsibleEmployeeName,
    DateOnly? NextMeetingDate,
    bool IsLatest,
    DateTime CreatedAtUtc);

public sealed record MeetingSummaryDto(
    Guid Id,
    string Title,
    string MeetingType,
    string Status,
    DateOnly MeetingDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Location,
    string? GoogleMeetLink,
    Guid? ClientId,
    string? ClientName,
    Guid? LeadId,
    string? LeadName,
    Guid AssignedEmployeeId,
    string AssignedEmployeeName,
    int ReminderMinutesBefore,
    int NotesCount);

public sealed record MeetingDetailDto(
    Guid Id,
    string Title,
    string? Description,
    string MeetingType,
    string Status,
    DateOnly MeetingDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Location,
    string? Agenda,
    string? GoogleMeetLink,
    Guid? ClientId,
    string? ClientName,
    Guid? LeadId,
    string? LeadName,
    Guid? ProjectId,
    Guid AssignedEmployeeId,
    string AssignedEmployeeName,
    int ReminderMinutesBefore,
    IReadOnlyList<MeetingParticipantDto> Participants,
    IReadOnlyList<MeetingNoteDto> Notes,
    DateTime CreatedAtUtc);

public sealed record MeetingParticipantInput(
    Guid? EmployeeId,
    string? ExternalName,
    string? ExternalEmail);

public sealed record SaveMeetingRequest(
    string Title,
    string? Description,
    Guid? ClientId,
    Guid? LeadId,
    Guid? ProjectId,
    DateOnly MeetingDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Location,
    MeetingType MeetingType,
    Guid? AssignedEmployeeId,
    string? Agenda,
    string? GoogleMeetLink,
    int ReminderMinutesBefore = 30,
    IReadOnlyList<MeetingParticipantInput>? Participants = null);

public sealed record RescheduleMeetingRequest(
    DateOnly MeetingDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Location = null);

public sealed record AddMeetingNoteRequest(
    string Summary,
    string? DiscussionPoints,
    string? ClientRequirements,
    string? DecisionsTaken,
    string? PromisedDeliverables,
    string? FollowUpActions,
    Guid? ResponsibleEmployeeId,
    DateOnly? NextMeetingDate);

public sealed record ConvertMeetingNoteToTaskRequest(
    string Title,
    string? Description,
    Guid? AssignedEmployeeId,
    TaskPriority Priority = TaskPriority.Medium,
    DateTime? DueDate = null);

public interface IMeetingRepository
{
    Task<PagedResult<MeetingSummaryDto>> SearchAsync(
        MeetingListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken);

    Task<MeetingDetailDto?> GetDetailByIdAsync(Guid meetingId, CancellationToken cancellationToken);
    Task<Domain.Entities.Operations.Meeting?> GetTrackedWithParticipantsAsync(Guid meetingId, CancellationToken cancellationToken);
    Task<Domain.Entities.Operations.MeetingNote?> GetNoteByIdAsync(Guid meetingId, Guid noteId, CancellationToken cancellationToken);
    Task<IReadOnlyList<MeetingNoteDto>> GetNotesHistoryAsync(Guid meetingId, CancellationToken cancellationToken);
    Task<int> GetLatestNoteVersionAsync(Guid meetingId, CancellationToken cancellationToken);
    Task MarkExistingNotesNonLatestAsync(Guid meetingId, CancellationToken cancellationToken);
    Task AddMeetingAsync(Domain.Entities.Operations.Meeting meeting, CancellationToken cancellationToken);
    Task ReplaceParticipantsAsync(Guid meetingId, IReadOnlyList<Domain.Entities.Operations.MeetingParticipant> participants, CancellationToken cancellationToken);
    Task AddNoteAsync(Domain.Entities.Operations.MeetingNote note, CancellationToken cancellationToken);
    Task AddTaskAsync(Domain.Entities.Operations.TaskItem task, CancellationToken cancellationToken);
    Task AddReminderAsync(Domain.Entities.Operations.Reminder reminder, CancellationToken cancellationToken);
    Task AddNotificationAsync(Domain.Entities.Operations.Notification notification, CancellationToken cancellationToken);
    Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IMeetingService
{
    Task<Result<PagedResult<MeetingSummaryDto>>> ListAsync(MeetingListQuery query, CancellationToken cancellationToken);
    Task<Result<MeetingDetailDto>> GetByIdAsync(Guid meetingId, CancellationToken cancellationToken);
    Task<Result<MeetingDetailDto>> CreateAsync(SaveMeetingRequest request, CancellationToken cancellationToken);
    Task<Result<MeetingDetailDto>> RescheduleAsync(Guid meetingId, RescheduleMeetingRequest request, CancellationToken cancellationToken);
    Task<Result<MeetingDetailDto>> CancelAsync(Guid meetingId, CancellationToken cancellationToken);
    Task<Result<MeetingDetailDto>> CompleteAsync(Guid meetingId, CancellationToken cancellationToken);
    Task<Result<IReadOnlyList<MeetingNoteDto>>> GetNotesHistoryAsync(Guid meetingId, CancellationToken cancellationToken);
    Task<Result<MeetingNoteDto>> AddNoteVersionAsync(Guid meetingId, AddMeetingNoteRequest request, CancellationToken cancellationToken);
    Task<Result<Guid>> ConvertNoteToTaskAsync(Guid meetingId, Guid noteId, ConvertMeetingNoteToTaskRequest request, CancellationToken cancellationToken);
}
