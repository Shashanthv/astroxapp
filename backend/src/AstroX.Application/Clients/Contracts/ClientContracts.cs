using AstroX.Application.Common;
using AstroX.Domain.Enums;

namespace AstroX.Application.Clients.Contracts;

public sealed record ClientListQuery(
    string? Search = null,
    ClientStatus? Status = null,
    Guid? AssignedAccountManagerId = null,
    int Page = 1,
    int PageSize = 20);

public sealed record ClientSummaryDto(
    Guid Id,
    string ClientCode,
    string BusinessName,
    string ContactPerson,
    string MobileNumber,
    string? WhatsAppNumber,
    string? Email,
    string? Industry,
    string Status,
    DateOnly ClientSince,
    Guid? AssignedAccountManagerId,
    string? AssignedAccountManagerName);

public sealed record ClientContactDto(
    Guid Id,
    string FullName,
    string? Designation,
    string? Email,
    string PhoneNumber,
    string? WhatsAppNumber,
    bool IsPrimary);

public sealed record ClientPurchasedServiceDto(
    Guid Id,
    Guid ServiceId,
    string ServiceName,
    string Status,
    DateOnly StartDate,
    DateOnly? EndDate,
    decimal AgreedPrice,
    string BillingFrequency);

public sealed record ClientQuotationItemDto(
    Guid Id,
    string QuotationNumber,
    DateOnly QuotationDate,
    DateOnly ExpiryDate,
    string Status,
    decimal GrandTotal);

public sealed record ClientInvoiceItemDto(
    Guid Id,
    string InvoiceNumber,
    DateOnly InvoiceDate,
    DateOnly DueDate,
    string Status,
    decimal TotalAmount,
    decimal BalanceDue);

public sealed record ClientPaymentItemDto(
    Guid Id,
    string PaymentReference,
    DateTime PaymentDateUtc,
    decimal Amount,
    string PaymentMethod,
    string InvoiceNumber);

public sealed record ClientMeetingItemDto(
    Guid Id,
    string Title,
    string MeetingType,
    string Status,
    DateOnly MeetingDate,
    TimeOnly StartTime,
    TimeOnly EndTime);

public sealed record ClientTimelineEntryDto(
    Guid Id,
    string Category,
    string Title,
    string? Description,
    string? ActorName,
    DateTime OccurredAtUtc);

public sealed record ClientDetailDto(
    Guid Id,
    string ClientCode,
    string BusinessName,
    string ContactPerson,
    string MobileNumber,
    string? WhatsAppNumber,
    string? Email,
    string? Website,
    string? BusinessAddress,
    string? GstNumber,
    string? Industry,
    Guid? AssignedAccountManagerId,
    string? AssignedAccountManagerName,
    DateOnly ClientSince,
    string Status,
    string? Notes,
    Guid? OriginLeadId,
    IReadOnlyList<ClientContactDto> Contacts,
    IReadOnlyList<ClientPurchasedServiceDto> PurchasedServices,
    IReadOnlyList<ClientQuotationItemDto> Quotations,
    IReadOnlyList<ClientInvoiceItemDto> Invoices,
    IReadOnlyList<ClientPaymentItemDto> Payments,
    IReadOnlyList<ClientMeetingItemDto> Meetings,
    DateTime CreatedAtUtc);

public sealed record CreateClientRequest(
    string BusinessName,
    string ContactPerson,
    string MobileNumber,
    string? WhatsAppNumber,
    string? Email,
    string? Website,
    string? BusinessAddress,
    string? GstNumber,
    string? Industry,
    Guid? AssignedAccountManagerId,
    DateOnly? ClientSince,
    ClientStatus Status,
    string? Notes);

public sealed record UpdateClientRequest(
    string BusinessName,
    string ContactPerson,
    string MobileNumber,
    string? WhatsAppNumber,
    string? Email,
    string? Website,
    string? BusinessAddress,
    string? GstNumber,
    string? Industry,
    Guid? AssignedAccountManagerId,
    ClientStatus Status,
    string? Notes);

public sealed record AddClientContactRequest(
    string FullName,
    string? Designation,
    string? Email,
    string PhoneNumber,
    string? WhatsAppNumber,
    bool IsPrimary);

public sealed record AddClientNoteRequest(string Title, string Note);

public interface IClientRepository
{
    Task<PagedResult<ClientSummaryDto>> SearchAsync(
        ClientListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken);

    Task<ClientDetailDto?> GetDetailByIdAsync(Guid clientId, CancellationToken cancellationToken);
    Task<Domain.Entities.Crm.Client?> GetTrackedByIdAsync(Guid clientId, CancellationToken cancellationToken);
    Task<IReadOnlyList<ClientTimelineEntryDto>> GetTimelineAsync(Guid clientId, CancellationToken cancellationToken);
    Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken);
    Task<string> GenerateNextClientCodeAsync(CancellationToken cancellationToken);
    Task AddClientAsync(Domain.Entities.Crm.Client client, Domain.Entities.Crm.ClientContact primaryContact, CancellationToken cancellationToken);
    Task AddContactAsync(Domain.Entities.Crm.ClientContact contact, CancellationToken cancellationToken);
    Task<Domain.Entities.Crm.ClientContact?> GetContactAsync(Guid clientId, Guid contactId, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IClientService
{
    Task<Result<PagedResult<ClientSummaryDto>>> ListAsync(ClientListQuery query, CancellationToken cancellationToken);
    Task<Result<ClientDetailDto>> GetByIdAsync(Guid clientId, CancellationToken cancellationToken);
    Task<Result<IReadOnlyList<ClientTimelineEntryDto>>> GetTimelineAsync(Guid clientId, CancellationToken cancellationToken);
    Task<Result<ClientDetailDto>> CreateAsync(CreateClientRequest request, CancellationToken cancellationToken);
    Task<Result<ClientDetailDto>> UpdateAsync(Guid clientId, UpdateClientRequest request, CancellationToken cancellationToken);
    Task<Result<ClientContactDto>> AddContactAsync(Guid clientId, AddClientContactRequest request, CancellationToken cancellationToken);
    Task<Result> DeleteContactAsync(Guid clientId, Guid contactId, CancellationToken cancellationToken);
    Task<Result> AddNoteAsync(Guid clientId, AddClientNoteRequest request, CancellationToken cancellationToken);
    Task<Result> DeleteAsync(Guid clientId, CancellationToken cancellationToken);
}
