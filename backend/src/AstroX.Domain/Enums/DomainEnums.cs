namespace AstroX.Domain.Enums;

public enum AccountStatus
{
    PendingApproval = 0,
    Active = 1,
    Suspended = 2,
    Deactivated = 3
}

public enum EmployeeStatus
{
    Active = 1,
    OnLeave = 2,
    Deactivated = 3
}

public enum LeadPriority
{
    Low = 1,
    Medium = 2,
    High = 3,
    Urgent = 4
}

public enum LeadStatus
{
    New = 1,
    Contacted = 2,
    Interested = 3,
    MeetingScheduled = 4,
    ProposalSent = 5,
    Negotiation = 6,
    Won = 7,
    Lost = 8
}

public enum LeadActivityType
{
    Created = 1,
    StatusChanged = 2,
    NoteAdded = 3,
    Assigned = 4,
    Transferred = 5,
    FollowUpScheduled = 6,
    Converted = 7,
    Updated = 8
}

public enum ClientStatus
{
    Active = 1,
    Inactive = 2,
    OnHold = 3,
    Churned = 4
}

public enum ClientServiceStatus
{
    Active = 1,
    Paused = 2,
    Completed = 3,
    Cancelled = 4
}

public enum PricingModel
{
    OneTime = 1,
    Monthly = 2,
    Yearly = 3,
    PerCampaign = 4,
    Custom = 5
}

public enum BillingFrequency
{
    OneTime = 1,
    Monthly = 2,
    Quarterly = 3,
    Yearly = 4,
    Custom = 5
}

public enum QuotationStatus
{
    Draft = 1,
    Sent = 2,
    Viewed = 3,
    Accepted = 4,
    Rejected = 5,
    Expired = 6
}

public enum InvoiceStatus
{
    Draft = 1,
    Issued = 2,
    PartiallyPaid = 3,
    Paid = 4,
    Overdue = 5,
    Cancelled = 6
}

public enum PaymentMethod
{
    BankTransfer = 1,
    Upi = 2,
    Card = 3,
    Cash = 4,
    Cheque = 5,
    Other = 6
}

public enum ProjectStatus
{
    Planned = 1,
    Active = 2,
    OnHold = 3,
    Completed = 4,
    Cancelled = 5
}

public enum MeetingType
{
    ClientMeeting = 1,
    SalesMeeting = 2,
    FieldVisit = 3,
    OnlineMeeting = 4,
    InternalMeeting = 5,
    ProjectDiscussion = 6
}

public enum MeetingStatus
{
    Scheduled = 1,
    Rescheduled = 2,
    Completed = 3,
    Cancelled = 4
}

public enum ParticipantAttendanceStatus
{
    Invited = 1,
    Accepted = 2,
    Declined = 3,
    Attended = 4
}

public enum TaskPriority
{
    Low = 1,
    Medium = 2,
    High = 3,
    Urgent = 4
}

public enum TaskItemStatus
{
    Pending = 1,
    InProgress = 2,
    UnderReview = 3,
    Completed = 4,
    Cancelled = 5
}

public enum ReminderCategory
{
    LeadFollowUp = 1,
    ClientFollowUp = 2,
    MeetingReminder = 3,
    QuotationFollowUp = 4,
    InvoiceDue = 5,
    PaymentFollowUp = 6,
    TaskDeadline = 7,
    Custom = 8
}

public enum RepeatFrequency
{
    None = 0,
    Daily = 1,
    Weekly = 2,
    Monthly = 3
}

public enum ReminderStatus
{
    Pending = 1,
    Snoozed = 2,
    Completed = 3,
    Cancelled = 4
}

public enum NotificationType
{
    NewLeadAssigned = 1,
    LeadFollowUp = 2,
    NewMeeting = 3,
    MeetingUpdated = 4,
    TaskAssigned = 5,
    TaskDeadline = 6,
    QuotationAccepted = 7,
    InvoiceGenerated = 8,
    PaymentReceived = 9,
    PaymentOverdue = 10,
    AdminAnnouncement = 11
}

public enum DocumentFolderCategory
{
    Employees = 1,
    Leads = 2,
    Clients = 3,
    Quotations = 4,
    Invoices = 5,
    Meetings = 6,
    Projects = 7,
    CompanyDocuments = 8
}
