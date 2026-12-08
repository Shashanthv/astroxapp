using AstroX.Domain.Common;

namespace AstroX.Domain.Entities.Operations;

public sealed class Influencer : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string Handle { get; set; } = string.Empty;
    public string Platform { get; set; } = "Instagram"; // Instagram | YouTube | LinkedIn | X | Other
    public string? Niche { get; set; }
    public int FollowersCount { get; set; }
    public decimal EngagementRate { get; set; }
    public string? PhoneNumber { get; set; }
    public string? Email { get; set; }
    public string? City { get; set; }
    public decimal RatePerDeliverable { get; set; }
    public string Status { get; set; } = "Active"; // Prospect | Active | Contracted | Paused
    public Guid? ClientId { get; set; }
    public Guid? AssignedEmployeeId { get; set; }
    public string? Notes { get; set; }

    public ICollection<InfluencerTask> Tasks { get; set; } = new List<InfluencerTask>();
}

public sealed class InfluencerTask : BaseEntity
{
    public Guid InfluencerId { get; set; }
    public Influencer Influencer { get; set; } = null!;

    public string Title { get; set; } = string.Empty;
    public string DeliverableType { get; set; } = "Reel"; // Reel | Post | Story | YouTubeVideo | Short | Other
    public string? Description { get; set; }
    public DateOnly? DueDate { get; set; }
    public decimal Fee { get; set; }
    public string Status { get; set; } = "Pending"; // Pending | InProgress | Submitted | Approved | Paid
    public string? ContentUrl { get; set; }
}
