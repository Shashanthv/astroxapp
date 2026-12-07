using AstroX.Application.Common;
using AstroX.Domain.Enums;

namespace AstroX.Application.Quotations.Contracts;

public sealed record QuotationListQuery(
    string? Search = null,
    QuotationStatus? Status = null,
    Guid? ClientId = null,
    Guid? LeadId = null,
    int Page = 1,
    int PageSize = 20);

public sealed record QuotationSummaryDto(
    Guid Id,
    string QuotationNumber,
    DateOnly QuotationDate,
    DateOnly ExpiryDate,
    Guid? ClientId,
    Guid? LeadId,
    string ClientNameSnapshot,
    string Status,
    decimal Subtotal,
    decimal DiscountTotal,
    decimal TaxTotal,
    decimal CustomCharges,
    decimal GrandTotal,
    Guid? AssignedEmployeeId,
    string? AssignedEmployeeName,
    DateTime CreatedAtUtc);

public sealed record QuotationItemDto(
    Guid Id,
    Guid? ServiceId,
    Guid? ServicePackageId,
    string ItemName,
    string? Description,
    decimal Quantity,
    decimal UnitPrice,
    decimal DiscountPercentage,
    decimal DiscountAmount,
    decimal GstPercentage,
    decimal TaxAmount,
    decimal LineTotal,
    int DisplayOrder);

public sealed record QuotationDetailDto(
    Guid Id,
    string QuotationNumber,
    DateOnly QuotationDate,
    DateOnly ExpiryDate,
    Guid? ClientId,
    Guid? LeadId,
    string ClientNameSnapshot,
    string? ClientAddressSnapshot,
    string? ClientGstSnapshot,
    string Status,
    decimal Subtotal,
    decimal DiscountTotal,
    decimal TaxTotal,
    decimal CustomCharges,
    decimal GrandTotal,
    string? PaymentTerms,
    string? ProjectTimeline,
    string? AdditionalNotes,
    string? TermsAndConditions,
    Guid? AssignedEmployeeId,
    string? AssignedEmployeeName,
    IReadOnlyList<QuotationItemDto> Items,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record SaveQuotationItemRequest(
    Guid? ServiceId,
    Guid? ServicePackageId,
    string ItemName,
    string? Description,
    decimal Quantity,
    decimal UnitPrice,
    decimal DiscountPercentage,
    decimal GstPercentage);

public sealed record SaveQuotationRequest(
    DateOnly QuotationDate,
    DateOnly ExpiryDate,
    Guid? ClientId,
    Guid? LeadId,
    string? ClientNameOverride,
    string? ClientAddressOverride,
    string? ClientGstOverride,
    decimal CustomCharges,
    string? PaymentTerms,
    string? ProjectTimeline,
    string? AdditionalNotes,
    string? TermsAndConditions,
    bool SaveAsDraft,
    IReadOnlyList<SaveQuotationItemRequest> Items);

public sealed record ChangeQuotationStatusRequest(QuotationStatus Status);

public sealed record GeneratedPdfResult(byte[] Bytes, string FileName, string ContentType);

public interface IQuotationPdfGenerator
{
    Task<GeneratedPdfResult> GenerateAsync(QuotationDetailDto quotation, CancellationToken cancellationToken);
}

public interface IQuotationRepository
{
    Task<PagedResult<QuotationSummaryDto>> SearchAsync(
        QuotationListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken);

    Task<QuotationDetailDto?> GetDetailByIdAsync(Guid quotationId, CancellationToken cancellationToken);
    Task<Domain.Entities.Commercial.Quotation?> GetTrackedWithItemsAsync(Guid quotationId, CancellationToken cancellationToken);
    Task<string> GenerateNextQuotationNumberAsync(CancellationToken cancellationToken);
    Task<(string Name, string? Address, string? Gst)?> GetClientSnapshotAsync(Guid clientId, CancellationToken cancellationToken);
    Task<(string Name, string? Address, string? Gst)?> GetLeadSnapshotAsync(Guid leadId, CancellationToken cancellationToken);
    Task AddAsync(Domain.Entities.Commercial.Quotation quotation, CancellationToken cancellationToken);
    Task ReplaceItemsAsync(Guid quotationId, IReadOnlyList<Domain.Entities.Commercial.QuotationItem> items, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IQuotationService
{
    Task<Result<PagedResult<QuotationSummaryDto>>> ListAsync(QuotationListQuery query, CancellationToken cancellationToken);
    Task<Result<QuotationDetailDto>> GetByIdAsync(Guid quotationId, CancellationToken cancellationToken);
    Task<Result<QuotationDetailDto>> CreateAsync(SaveQuotationRequest request, CancellationToken cancellationToken);
    Task<Result<QuotationDetailDto>> UpdateAsync(Guid quotationId, SaveQuotationRequest request, CancellationToken cancellationToken);
    Task<Result<QuotationDetailDto>> DuplicateAsync(Guid quotationId, CancellationToken cancellationToken);
    Task<Result<QuotationDetailDto>> ChangeStatusAsync(Guid quotationId, QuotationStatus status, CancellationToken cancellationToken);
    Task<Result<GeneratedPdfResult>> GeneratePdfAsync(Guid quotationId, CancellationToken cancellationToken);
    Task<Result> DeleteAsync(Guid quotationId, CancellationToken cancellationToken);
}
