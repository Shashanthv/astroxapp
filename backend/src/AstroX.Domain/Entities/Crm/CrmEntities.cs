using AstroX.Domain.Common;
using AstroX.Domain.Entities.Commercial;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;

namespace AstroX.Domain.Entities.Crm;

public sealed class LeadSource : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; }

    public ICollection<Lead> Leads { get; set; } = [];
}

public sealed class Lead : AggregateRoot
{
    public string LeadCode { get; set; } = string.Empty;
    public string BusinessName { get; set; } = string.Empty;
    public string ContactPerson { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string? WhatsAppNumber { get; set; }
    public string? Email { get; set; }
    public string? BusinessCategory { get; set; }
    public string? Website { get; set; }
    public string? BusinessAddress { get; set; }
    public string? City { get; set; }
    public Guid LeadSourceId { get; set; }
    public decimal? EstimatedBudget { get; set; }
    public string Currency { get; set; } = "INR";
    public LeadPriority Priority { get; set; } = LeadPriority.Medium;
    public LeadStatus Status { get; set; } = LeadStatus.New;
    public Guid? AssignedEmployeeId { get; set; }
    public DateTime? NextFollowUpAt { get; set; }
    public string? AdditionalNotes { get; set; }
    public Guid? ConvertedClientId { get; set; }
    public DateTime? ConvertedAt { get; set; }

    public LeadSource LeadSource { get; set; } = null!;
    public Employee? AssignedEmployee { get; set; }
    public Client? ConvertedClient { get; set; }
    public ICollection<LeadInterestedService> InterestedServices { get; set; } = [];
    public ICollection<LeadActivity> Activities { get; set; } = [];
}

public sealed class LeadInterestedService : BaseEntity
{
    public Guid LeadId { get; set; }
    public Guid ServiceId { get; set; }

    public Lead Lead { get; set; } = null!;
    public Service Service { get; set; } = null!;
}

public sealed class LeadActivity : BaseEntity
{
    public Guid LeadId { get; set; }
    public LeadActivityType ActivityType { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public LeadStatus? PreviousStatus { get; set; }
    public LeadStatus? NewStatus { get; set; }
    public Guid? PerformedByEmployeeId { get; set; }
    public DateTime OccurredAt { get; set; } = DateTime.UtcNow;

    public Lead Lead { get; set; } = null!;
    public Employee? PerformedByEmployee { get; set; }
}

public sealed class Client : AggregateRoot
{
    public string ClientCode { get; set; } = string.Empty;
    public string BusinessName { get; set; } = string.Empty;
    public string ContactPerson { get; set; } = string.Empty;
    public string MobileNumber { get; set; } = string.Empty;
    public string? WhatsAppNumber { get; set; }
    public string? Email { get; set; }
    public string? Website { get; set; }
    public string? BusinessAddress { get; set; }
    public string? GstNumber { get; set; }
    public string? Industry { get; set; }
    public Guid? AssignedAccountManagerId { get; set; }
    public DateOnly ClientSince { get; set; } = DateOnly.FromDateTime(DateTime.UtcNow);
    public ClientStatus Status { get; set; } = ClientStatus.Active;
    public string? Notes { get; set; }
    public Guid? OriginLeadId { get; set; }

    public Employee? AssignedAccountManager { get; set; }
    public Lead? OriginLead { get; set; }
    public ICollection<ClientContact> Contacts { get; set; } = [];
    public ICollection<ClientService> ClientServices { get; set; } = [];
}

public sealed class ClientContact : SoftDeletableEntity
{
    public Guid ClientId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? Designation { get; set; }
    public string? Email { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string? WhatsAppNumber { get; set; }
    public bool IsPrimary { get; set; }

    public Client Client { get; set; } = null!;
}

public sealed class ClientService : BaseEntity
{
    public Guid ClientId { get; set; }
    public Guid ServiceId { get; set; }
    public Guid? ServicePackageId { get; set; }
    public ClientServiceStatus Status { get; set; } = ClientServiceStatus.Active;
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public decimal AgreedPrice { get; set; }
    public BillingFrequency BillingFrequency { get; set; }
    public string? Notes { get; set; }

    public Client Client { get; set; } = null!;
    public Service Service { get; set; } = null!;
    public ServicePackage? ServicePackage { get; set; }
}
