using AstroX.Application.Common;
using AstroX.Domain.Enums;

namespace AstroX.Application.Leads.Contracts;

public sealed record LeadSourceDto(Guid Id, string Code, string Name);

public sealed record LeadListQuery(
    string? Search = null,
    LeadStatus? Status = null,
    LeadPriority? Priority = null,
    Guid? LeadSourceId = null,
    Guid? AssignedEmployeeId = null,
    string SortBy = "newest",
    int Page = 1,
    int PageSize = 20);

public sealed record LeadSummaryDto(
    Guid Id,
    string LeadCode,
    string BusinessName,
    string ContactPerson,
    string PhoneNumber,
    string? WhatsAppNumber,
    string? Email,
    string? City,
    string LeadSourceName,
    decimal? EstimatedBudget,
    string Currency,
    string Priority,
    string Status,
    Guid? AssignedEmployeeId,
    string? AssignedEmployeeName,
    DateTime? NextFollowUpAt,
    Guid? ConvertedClientId,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record LeadActivityDto(
    Guid Id,
    string ActivityType,
    string Title,
    string? Description,
    string? PreviousStatus,
    string? NewStatus,
    Guid? PerformedByEmployeeId,
    string? PerformedByEmployeeName,
    DateTime OccurredAtUtc);

public sealed record LeadDetailDto(
    Guid Id,
    string LeadCode,
    string BusinessName,
    string ContactPerson,
    string PhoneNumber,
    string? WhatsAppNumber,
    string? Email,
    string? BusinessCategory,
    string? Website,
    string? BusinessAddress,
    string? City,
    Guid LeadSourceId,
    string LeadSourceName,
    decimal? EstimatedBudget,
    string Currency,
    string Priority,
    string Status,
    Guid? AssignedEmployeeId,
    string? AssignedEmployeeName,
    DateTime? NextFollowUpAt,
    string? AdditionalNotes,
    Guid? ConvertedClientId,
    DateTime? ConvertedAtUtc,
    IReadOnlyList<Guid> InterestedServiceIds,
    IReadOnlyList<LeadActivityDto> Activities,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record DuplicateLeadMatchDto(
    Guid Id,
    string LeadCode,
    string BusinessName,
    string ContactPerson,
    string PhoneNumber,
    string? Email,
    string Status,
    string MatchReason);

public sealed record CreateLeadRequest(
    string BusinessName,
    string ContactPerson,
    string PhoneNumber,
    string? WhatsAppNumber,
    string? Email,
    string? BusinessCategory,
    string? Website,
    string? BusinessAddress,
    string? City,
    Guid LeadSourceId,
    decimal? EstimatedBudget,
    LeadPriority Priority,
    Guid? AssignedEmployeeId,
    LeadStatus Status,
    DateTime? NextFollowUpAt,
    string? AdditionalNotes,
    IReadOnlyCollection<Guid>? InterestedServiceIds = null,
    bool IgnoreDuplicateWarning = false);

public sealed record UpdateLeadRequest(
    string BusinessName,
    string ContactPerson,
    string PhoneNumber,
    string? WhatsAppNumber,
    string? Email,
    string? BusinessCategory,
    string? Website,
    string? BusinessAddress,
    string? City,
    Guid LeadSourceId,
    decimal? EstimatedBudget,
    LeadPriority Priority,
    LeadStatus Status,
    DateTime? NextFollowUpAt,
    string? AdditionalNotes,
    IReadOnlyCollection<Guid>? InterestedServiceIds = null);

public sealed record ChangeLeadStatusRequest(LeadStatus Status, string? Notes = null);

public sealed record TransferLeadRequest(Guid TargetEmployeeId, string? Reason = null);

public sealed record AddLeadFollowUpRequest(string Title, string? Description, DateTime? NextFollowUpAt);

public sealed record ConvertLeadToClientRequest(
    string? GstNumber = null,
    string? Industry = null,
    Guid? AssignedAccountManagerId = null,
    string? Notes = null);

public interface ILeadRepository
{
    Task<IReadOnlyList<LeadSourceDto>> GetLeadSourcesAsync(CancellationToken cancellationToken);
    Task<PagedResult<LeadSummaryDto>> SearchAsync(
        LeadListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<DuplicateLeadMatchDto>> FindDuplicatesAsync(
        string? phoneNumber,
        string? whatsAppNumber,
        string? email,
        string? businessName,
        Guid? excludeLeadId,
        CancellationToken cancellationToken);

    Task<LeadDetailDto?> GetDetailByIdAsync(Guid leadId, CancellationToken cancellationToken);
    Task<Domain.Entities.Crm.Lead?> GetTrackedByIdAsync(Guid leadId, CancellationToken cancellationToken);
    Task<bool> LeadSourceExistsAsync(Guid leadSourceId, CancellationToken cancellationToken);
    Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken);
    Task<string> GenerateNextLeadCodeAsync(CancellationToken cancellationToken);
    Task<string> GenerateNextClientCodeAsync(CancellationToken cancellationToken);

    Task AddLeadAsync(Domain.Entities.Crm.Lead lead, CancellationToken cancellationToken);
    Task AddActivityAsync(Domain.Entities.Crm.LeadActivity activity, CancellationToken cancellationToken);
    Task ReplaceInterestedServicesAsync(Guid leadId, IReadOnlyCollection<Guid> serviceIds, Guid actorUserId, CancellationToken cancellationToken);
    Task AddClientFromConversionAsync(
        Domain.Entities.Crm.Client client,
        Domain.Entities.Crm.ClientContact primaryContact,
        CancellationToken cancellationToken);
    Task AddNotificationAsync(Domain.Entities.Operations.Notification notification, CancellationToken cancellationToken);
    Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface ILeadService
{
    Task<Result<IReadOnlyList<LeadSourceDto>>> GetLeadSourcesAsync(CancellationToken cancellationToken);
    Task<Result<PagedResult<LeadSummaryDto>>> ListAsync(LeadListQuery query, CancellationToken cancellationToken);
    Task<Result<IReadOnlyList<DuplicateLeadMatchDto>>> CheckDuplicatesAsync(
        string? phoneNumber,
        string? whatsAppNumber,
        string? email,
        string? businessName,
        Guid? excludeLeadId,
        CancellationToken cancellationToken);
    Task<Result<LeadDetailDto>> GetByIdAsync(Guid leadId, CancellationToken cancellationToken);
    Task<Result<LeadDetailDto>> CreateAsync(CreateLeadRequest request, CancellationToken cancellationToken);
    Task<Result<LeadDetailDto>> UpdateAsync(Guid leadId, UpdateLeadRequest request, CancellationToken cancellationToken);
    Task<Result<LeadDetailDto>> ChangeStatusAsync(Guid leadId, ChangeLeadStatusRequest request, CancellationToken cancellationToken);
    Task<Result<LeadDetailDto>> TransferAsync(Guid leadId, TransferLeadRequest request, CancellationToken cancellationToken);
    Task<Result<LeadDetailDto>> AddFollowUpAsync(Guid leadId, AddLeadFollowUpRequest request, CancellationToken cancellationToken);
    Task<Result<Guid>> ConvertToClientAsync(Guid leadId, ConvertLeadToClientRequest request, CancellationToken cancellationToken);
    Task<Result> DeleteAsync(Guid leadId, CancellationToken cancellationToken);
}
