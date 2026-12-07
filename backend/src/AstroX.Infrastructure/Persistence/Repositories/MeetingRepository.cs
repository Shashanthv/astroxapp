using AstroX.Application.Common;
using AstroX.Application.Meetings.Contracts;
using AstroX.Domain.Entities.Operations;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class MeetingRepository(AstroXDbContext db) : IMeetingRepository
{
    public async Task<PagedResult<MeetingSummaryDto>> SearchAsync(
        MeetingListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken)
    {
        var q = db.Meetings
            .AsNoTracking()
            .Include(m => m.Client)
            .Include(m => m.Lead)
            .Include(m => m.AssignedEmployee)
            .Include(m => m.Notes)
            .AsQueryable();

        if (!canViewAll)
        {
            var empId = currentEmployeeId ?? Guid.Empty;
            q = q.Where(m => m.AssignedEmployeeId == empId || m.Participants.Any(p => p.EmployeeId == empId));
        }

        if (query.FromDate.HasValue) q = q.Where(m => m.MeetingDate >= query.FromDate.Value);
        if (query.ToDate.HasValue) q = q.Where(m => m.MeetingDate <= query.ToDate.Value);
        if (query.Status.HasValue) q = q.Where(m => m.Status == query.Status.Value);
        if (query.Type.HasValue) q = q.Where(m => m.MeetingType == query.Type.Value);
        if (query.ClientId.HasValue) q = q.Where(m => m.ClientId == query.ClientId.Value);
        if (query.LeadId.HasValue) q = q.Where(m => m.LeadId == query.LeadId.Value);

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .OrderBy(m => m.MeetingDate)
            .ThenBy(m => m.StartTime)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(m => new MeetingSummaryDto(
                m.Id,
                m.Title,
                m.MeetingType.ToString(),
                m.Status.ToString(),
                m.MeetingDate,
                m.StartTime,
                m.EndTime,
                m.Location,
                m.GoogleMeetLink,
                m.ClientId,
                m.Client != null ? m.Client.BusinessName : null,
                m.LeadId,
                m.Lead != null ? m.Lead.BusinessName : null,
                m.AssignedEmployeeId,
                m.AssignedEmployee.FullName,
                m.ReminderMinutesBefore,
                m.Notes.Count))
            .ToListAsync(cancellationToken);

        return new PagedResult<MeetingSummaryDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<MeetingDetailDto?> GetDetailByIdAsync(Guid meetingId, CancellationToken cancellationToken)
    {
        var m = await db.Meetings
            .AsNoTracking()
            .Include(x => x.Client)
            .Include(x => x.Lead)
            .Include(x => x.AssignedEmployee)
            .Include(x => x.Participants).ThenInclude(p => p.Employee)
            .Include(x => x.Notes).ThenInclude(n => n.ResponsibleEmployee)
            .FirstOrDefaultAsync(x => x.Id == meetingId, cancellationToken);

        if (m is null) return null;

        return new MeetingDetailDto(
            m.Id,
            m.Title,
            m.Description,
            m.MeetingType.ToString(),
            m.Status.ToString(),
            m.MeetingDate,
            m.StartTime,
            m.EndTime,
            m.Location,
            m.Agenda,
            m.GoogleMeetLink,
            m.ClientId,
            m.Client?.BusinessName,
            m.LeadId,
            m.Lead?.BusinessName,
            m.ProjectId,
            m.AssignedEmployeeId,
            m.AssignedEmployee.FullName,
            m.ReminderMinutesBefore,
            m.Participants.Select(p => new MeetingParticipantDto(
                p.Id,
                p.EmployeeId,
                p.Employee?.FullName,
                p.ExternalName,
                p.ExternalEmail,
                p.AttendanceStatus.ToString())).ToList(),
            m.Notes
                .OrderByDescending(n => n.VersionNumber)
                .Select(n => new MeetingNoteDto(
                    n.Id,
                    n.VersionNumber,
                    n.Summary,
                    n.DiscussionPoints,
                    n.ClientRequirements,
                    n.DecisionsTaken,
                    n.PromisedDeliverables,
                    n.FollowUpActions,
                    n.ResponsibleEmployeeId,
                    n.ResponsibleEmployee?.FullName,
                    n.NextMeetingDate,
                    n.IsLatest,
                    n.CreatedAt))
                .ToList(),
            m.CreatedAt);
    }

    public Task<Meeting?> GetTrackedWithParticipantsAsync(Guid meetingId, CancellationToken cancellationToken) =>
        db.Meetings.Include(m => m.Participants).FirstOrDefaultAsync(m => m.Id == meetingId, cancellationToken);

    public Task<MeetingNote?> GetNoteByIdAsync(Guid meetingId, Guid noteId, CancellationToken cancellationToken) =>
        db.MeetingNotes.FirstOrDefaultAsync(n => n.MeetingId == meetingId && n.Id == noteId, cancellationToken);

    public async Task<IReadOnlyList<MeetingNoteDto>> GetNotesHistoryAsync(Guid meetingId, CancellationToken cancellationToken) =>
        await db.MeetingNotes
            .AsNoTracking()
            .Include(n => n.ResponsibleEmployee)
            .Where(n => n.MeetingId == meetingId)
            .OrderByDescending(n => n.VersionNumber)
            .Select(n => new MeetingNoteDto(
                n.Id,
                n.VersionNumber,
                n.Summary,
                n.DiscussionPoints,
                n.ClientRequirements,
                n.DecisionsTaken,
                n.PromisedDeliverables,
                n.FollowUpActions,
                n.ResponsibleEmployeeId,
                n.ResponsibleEmployee != null ? n.ResponsibleEmployee.FullName : null,
                n.NextMeetingDate,
                n.IsLatest,
                n.CreatedAt))
            .ToListAsync(cancellationToken);

    public async Task<int> GetLatestNoteVersionAsync(Guid meetingId, CancellationToken cancellationToken) =>
        await db.MeetingNotes
            .Where(n => n.MeetingId == meetingId)
            .Select(n => (int?)n.VersionNumber)
            .MaxAsync(cancellationToken) ?? 0;

    public async Task MarkExistingNotesNonLatestAsync(Guid meetingId, CancellationToken cancellationToken)
    {
        var existing = await db.MeetingNotes.Where(n => n.MeetingId == meetingId && n.IsLatest).ToListAsync(cancellationToken);
        foreach (var note in existing)
            note.IsLatest = false;
    }

    public async Task AddMeetingAsync(Meeting meeting, CancellationToken cancellationToken) =>
        await db.Meetings.AddAsync(meeting, cancellationToken);

    public async Task ReplaceParticipantsAsync(Guid meetingId, IReadOnlyList<MeetingParticipant> participants, CancellationToken cancellationToken)
    {
        var existing = await db.MeetingParticipants.Where(p => p.MeetingId == meetingId).ToListAsync(cancellationToken);
        db.MeetingParticipants.RemoveRange(existing);
        await db.MeetingParticipants.AddRangeAsync(participants, cancellationToken);
    }

    public async Task AddNoteAsync(MeetingNote note, CancellationToken cancellationToken) =>
        await db.MeetingNotes.AddAsync(note, cancellationToken);

    public async Task AddTaskAsync(TaskItem task, CancellationToken cancellationToken) =>
        await db.Tasks.AddAsync(task, cancellationToken);

    public async Task AddReminderAsync(Reminder reminder, CancellationToken cancellationToken) =>
        await db.Reminders.AddAsync(reminder, cancellationToken);

    public async Task AddNotificationAsync(Notification notification, CancellationToken cancellationToken) =>
        await db.Notifications.AddAsync(notification, cancellationToken);

    public async Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken) =>
        await db.Employees.AsNoTracking().Where(e => e.Id == employeeId).Select(e => (Guid?)e.UserId).FirstOrDefaultAsync(cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);
}
