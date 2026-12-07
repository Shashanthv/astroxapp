using AstroX.Domain.Common;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;

namespace AstroX.Domain.Entities.Operations;

public sealed class Project : AggregateRoot
{
    public string ProjectCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid? ClientId { get; set; }
    public Guid? LeadId { get; set; }
    public Guid? OwnerEmployeeId { get; set; }
    public ProjectStatus Status { get; set; } = ProjectStatus.Planned;
    public DateOnly? StartDate { get; set; }
    public DateOnly? DueDate { get; set; }

    public Client? Client { get; set; }
    public Lead? Lead { get; set; }
    public Employee? OwnerEmployee { get; set; }
}

public sealed class Meeting : AggregateRoot
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid? ClientId { get; set; }
    public Guid? LeadId { get; set; }
    public Guid? ProjectId { get; set; }
    public DateOnly MeetingDate { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public string? Location { get; set; }
    public MeetingType MeetingType { get; set; } = MeetingType.ClientMeeting;
    public MeetingStatus Status { get; set; } = MeetingStatus.Scheduled;
    public Guid AssignedEmployeeId { get; set; }
    public string? Agenda { get; set; }
    public string? GoogleMeetLink { get; set; }
    public string? GoogleCalendarEventId { get; set; }
    public int ReminderMinutesBefore { get; set; } = 30;

    public Client? Client { get; set; }
    public Lead? Lead { get; set; }
    public Project? Project { get; set; }
    public Employee AssignedEmployee { get; set; } = null!;
    public ICollection<MeetingParticipant> Participants { get; set; } = [];
    public ICollection<MeetingNote> Notes { get; set; } = [];
}

public sealed class MeetingParticipant : BaseEntity
{
    public Guid MeetingId { get; set; }
    public Guid? EmployeeId { get; set; }
    public string? ExternalName { get; set; }
    public string? ExternalEmail { get; set; }
    public ParticipantAttendanceStatus AttendanceStatus { get; set; } = ParticipantAttendanceStatus.Invited;

    public Meeting Meeting { get; set; } = null!;
    public Employee? Employee { get; set; }
}

public sealed class MeetingNote : BaseEntity
{
    public Guid MeetingId { get; set; }
    public int VersionNumber { get; set; } = 1;
    public string Summary { get; set; } = string.Empty;
    public string? DiscussionPoints { get; set; }
    public string? ClientRequirements { get; set; }
    public string? DecisionsTaken { get; set; }
    public string? PromisedDeliverables { get; set; }
    public string? FollowUpActions { get; set; }
    public Guid? ResponsibleEmployeeId { get; set; }
    public DateOnly? NextMeetingDate { get; set; }
    public bool IsLatest { get; set; } = true;

    public Meeting Meeting { get; set; } = null!;
    public Employee? ResponsibleEmployee { get; set; }
}

public sealed class TaskItem : AggregateRoot
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public Guid AssignedEmployeeId { get; set; }
    public Guid CreatedByEmployeeId { get; set; }
    public TaskPriority Priority { get; set; } = TaskPriority.Medium;
    public TaskItemStatus Status { get; set; } = TaskItemStatus.Pending;
    public DateTime? StartDate { get; set; }
    public DateTime? DueDate { get; set; }
    public DateTime? CompletedAt { get; set; }
    public Guid? RelatedClientId { get; set; }
    public Guid? RelatedLeadId { get; set; }
    public Guid? RelatedProjectId { get; set; }
    public Guid? SourceMeetingNoteId { get; set; }

    public Employee AssignedEmployee { get; set; } = null!;
    public Employee CreatedByEmployee { get; set; } = null!;
    public Client? RelatedClient { get; set; }
    public Lead? RelatedLead { get; set; }
    public Project? RelatedProject { get; set; }
    public MeetingNote? SourceMeetingNote { get; set; }
    public ICollection<TaskComment> Comments { get; set; } = [];
}

public sealed class TaskComment : SoftDeletableEntity
{
    public Guid TaskId { get; set; }
    public Guid AuthorEmployeeId { get; set; }
    public string Content { get; set; } = string.Empty;
    public bool IsReviewRequest { get; set; }

    public TaskItem Task { get; set; } = null!;
    public Employee AuthorEmployee { get; set; } = null!;
}

public sealed class Reminder : SoftDeletableEntity
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public ReminderCategory Category { get; set; } = ReminderCategory.Custom;
    public DateTime RemindAt { get; set; }
    public RepeatFrequency RepeatFrequency { get; set; } = RepeatFrequency.None;
    public ReminderStatus Status { get; set; } = ReminderStatus.Pending;
    public DateTime? SnoozedUntil { get; set; }
    public Guid AssignedEmployeeId { get; set; }
    public string? RelatedEntityType { get; set; }
    public Guid? RelatedEntityId { get; set; }
    public bool IsDispatched { get; set; }
    public DateTime? DispatchedAt { get; set; }

    public Employee AssignedEmployee { get; set; } = null!;
}

public sealed class Notification : BaseEntity
{
    public Guid RecipientUserId { get; set; }
    public NotificationType Type { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public string? RelatedEntityType { get; set; }
    public Guid? RelatedEntityId { get; set; }
    public bool IsRead { get; set; }
    public DateTime? ReadAt { get; set; }
    public DateTime? PushSentAt { get; set; }

    public User RecipientUser { get; set; } = null!;
}

public sealed class Document : SoftDeletableEntity
{
    public string FileName { get; set; } = string.Empty;
    public string OriginalFileName { get; set; } = string.Empty;
    public string MimeType { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; }
    public DocumentFolderCategory FolderCategory { get; set; } = DocumentFolderCategory.CompanyDocuments;
    public string GoogleDriveFileId { get; set; } = string.Empty;
    public string? GoogleDriveFolderId { get; set; }
    public string? GoogleDriveWebViewLink { get; set; }
    public string? EntityType { get; set; }
    public Guid? EntityId { get; set; }
    public Guid UploadedByEmployeeId { get; set; }
    public string? Description { get; set; }
    public int Version { get; set; } = 1;

    public Employee UploadedByEmployee { get; set; } = null!;
}

public sealed class ActivityLog : BaseEntity
{
    public Guid? UserId { get; set; }
    public Guid? EmployeeId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public Guid? EntityId { get; set; }
    public string Summary { get; set; } = string.Empty;
    public string? MetadataJson { get; set; }
    public string? IpAddress { get; set; }
    public string? UserAgent { get; set; }
    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;

    public User? User { get; set; }
    public Employee? Employee { get; set; }
}

public sealed class CompanySetting : BaseEntity
{
    public string CompanyName { get; set; } = "AstroX Digital Marketing";
    public string LegalName { get; set; } = "AstroX Digital Marketing";
    public string? GstNumber { get; set; }
    public string? PanNumber { get; set; }
    public string? StateCode { get; set; }
    public string? Address { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string? Website { get; set; }
    public string? BankName { get; set; }
    public string? BankAccountNumber { get; set; }
    public string? IfscCode { get; set; }
    public string? UpiId { get; set; }
    public string QuotationPrefix { get; set; } = "AX-QT";
    public string InvoicePrefix { get; set; } = "AX-INV";
    public string? DefaultQuotationTerms { get; set; }
    public string? DefaultInvoiceTerms { get; set; }
    public string BrandPrimaryColor { get; set; } = "#18181B";
    public string BrandAccentColor { get; set; } = "#C40000";
    public Guid? LogoDocumentId { get; set; }
}

public sealed class TaxSetting : BaseEntity
{
    public string TaxName { get; set; } = "GST 18%";
    public decimal RatePercentage { get; set; } = 18m;
    public decimal CgstPercentage { get; set; } = 9m;
    public decimal SgstPercentage { get; set; } = 9m;
    public decimal IgstPercentage { get; set; } = 18m;
    public string? HsnSacCode { get; set; }
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class NotificationPreference : BaseEntity
{
    public Guid UserId { get; set; }
    public bool PushEnabled { get; set; } = true;
    public bool LeadAlerts { get; set; } = true;
    public bool MeetingAlerts { get; set; } = true;
    public bool TaskAlerts { get; set; } = true;
    public bool BillingAlerts { get; set; } = true;
    public bool AnnouncementAlerts { get; set; } = true;
    public TimeOnly? QuietHoursStart { get; set; }
    public TimeOnly? QuietHoursEnd { get; set; }

    public User User { get; set; } = null!;
}
