using AstroX.Application.Common;
using AstroX.Application.Quotations.Contracts;
using AstroX.Domain.Enums;

namespace AstroX.Application.Invoices.Contracts;

public sealed record InvoiceListQuery(
    string? Search = null,
    InvoiceStatus? Status = null,
    Guid? ClientId = null,
    int Page = 1,
    int PageSize = 20);

public sealed record InvoiceSummaryDto(
    Guid Id,
    string InvoiceNumber,
    DateOnly InvoiceDate,
    DateOnly DueDate,
    Guid ClientId,
    string ClientNameSnapshot,
    string Status,
    decimal TotalAmount,
    decimal AmountPaid,
    decimal BalanceDue,
    bool IsInterState,
    DateTime CreatedAtUtc);

public sealed record InvoiceItemDto(
    Guid Id,
    Guid? ServiceId,
    string ItemName,
    string? Description,
    string? HsnSacCode,
    decimal Quantity,
    decimal UnitPrice,
    decimal DiscountAmount,
    decimal TaxableAmount,
    decimal GstPercentage,
    decimal CgstAmount,
    decimal SgstAmount,
    decimal IgstAmount,
    decimal LineTotal,
    int DisplayOrder);

public sealed record PaymentDto(
    Guid Id,
    string PaymentReference,
    DateTime PaymentDateUtc,
    decimal Amount,
    string PaymentMethod,
    string? TransactionId,
    string? Notes,
    string RecordedByEmployeeName);

public sealed record InvoiceDetailDto(
    Guid Id,
    string InvoiceNumber,
    DateOnly InvoiceDate,
    DateOnly DueDate,
    Guid ClientId,
    Guid? QuotationId,
    string ClientNameSnapshot,
    string? BillingAddressSnapshot,
    string? ClientGstSnapshot,
    string? PlaceOfSupplyStateCode,
    bool IsInterState,
    string Status,
    decimal Subtotal,
    decimal DiscountTotal,
    decimal TaxableAmount,
    decimal CgstTotal,
    decimal SgstTotal,
    decimal IgstTotal,
    decimal TotalAmount,
    decimal AmountPaid,
    decimal BalanceDue,
    string? PaymentInstructions,
    string? BankDetailsSnapshot,
    string? UpiIdSnapshot,
    string? Notes,
    string? TermsAndConditions,
    DateTime? IssuedAtUtc,
    DateTime? CancelledAtUtc,
    string? CancellationReason,
    Guid? SupersededByInvoiceId,
    IReadOnlyList<InvoiceItemDto> Items,
    IReadOnlyList<PaymentDto> Payments,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record SaveInvoiceItemRequest(
    Guid? ServiceId,
    string ItemName,
    string? Description,
    string? HsnSacCode,
    decimal Quantity,
    decimal UnitPrice,
    decimal DiscountAmount,
    decimal GstPercentage);

public sealed record SaveInvoiceRequest(
    DateOnly InvoiceDate,
    DateOnly DueDate,
    Guid ClientId,
    Guid? QuotationId,
    string? PlaceOfSupplyStateCode,
    bool? IsInterStateOverride,
    string? PaymentInstructions,
    string? Notes,
    string? TermsAndConditions,
    IReadOnlyList<SaveInvoiceItemRequest> Items);

public sealed record RecordPaymentRequest(
    decimal Amount,
    PaymentMethod PaymentMethod,
    DateTime? PaymentDateUtc = null,
    string? TransactionId = null,
    string? Notes = null);

public sealed record CancelInvoiceRequest(string Reason);

public sealed record SupersedeInvoiceRequest(string Reason);

public sealed record TaxSettingDto(
    Guid Id,
    string TaxName,
    decimal RatePercentage,
    decimal CgstPercentage,
    decimal SgstPercentage,
    decimal IgstPercentage,
    string? HsnSacCode,
    bool IsDefault,
    bool IsActive);

public sealed record CompanyBillingProfileDto(
    string CompanyName,
    string LegalName,
    string? GstNumber,
    string? PanNumber,
    string? StateCode,
    string? Address,
    string? Email,
    string? Phone,
    string? BankName,
    string? BankAccountNumber,
    string? IfscCode,
    string? UpiId,
    string QuotationPrefix,
    string InvoicePrefix,
    string? DefaultInvoiceTerms,
    string BrandPrimaryColor = "#6C47FF",
    string BrandAccentColor = "#00D2FF");

public interface IInvoicePdfGenerator
{
    Task<GeneratedPdfResult> GenerateAsync(InvoiceDetailDto invoice, CancellationToken cancellationToken);
}

public interface IInvoiceRepository
{
    Task<PagedResult<InvoiceSummaryDto>> SearchAsync(
        InvoiceListQuery query,
        bool canViewAll,
        Guid? currentEmployeeId,
        CancellationToken cancellationToken);

    Task<InvoiceDetailDto?> GetDetailByIdAsync(Guid invoiceId, CancellationToken cancellationToken);
    Task<Domain.Entities.Commercial.Invoice?> GetTrackedWithItemsAndClientAsync(Guid invoiceId, CancellationToken cancellationToken);
    Task<Domain.Entities.Crm.Client?> GetClientAsync(Guid clientId, CancellationToken cancellationToken);
    Task<Domain.Entities.Commercial.Quotation?> GetQuotationWithItemsAsync(Guid quotationId, CancellationToken cancellationToken);
    Task<CompanyBillingProfileDto?> GetCompanyBillingProfileAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<TaxSettingDto>> GetTaxSettingsAsync(CancellationToken cancellationToken);
    Task<string> GenerateNextInvoiceNumberAsync(CancellationToken cancellationToken);
    Task<string> GenerateNextPaymentReferenceAsync(CancellationToken cancellationToken);
    Task AddAsync(Domain.Entities.Commercial.Invoice invoice, CancellationToken cancellationToken);
    Task ReplaceItemsAsync(Guid invoiceId, IReadOnlyList<Domain.Entities.Commercial.InvoiceItem> items, CancellationToken cancellationToken);
    Task AddPaymentAsync(Domain.Entities.Commercial.Payment payment, CancellationToken cancellationToken);
    Task AddNotificationAsync(Domain.Entities.Operations.Notification notification, CancellationToken cancellationToken);
    Task<Guid?> GetUserIdByEmployeeIdAsync(Guid employeeId, CancellationToken cancellationToken);
    Task<IReadOnlyList<Guid>> GetAdminUserIdsAsync(CancellationToken cancellationToken);
    Task<int> MarkOverdueInvoicesAsync(DateOnly today, DateTime utcNow, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IInvoiceService
{
    Task<Result<PagedResult<InvoiceSummaryDto>>> ListAsync(InvoiceListQuery query, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> GetByIdAsync(Guid invoiceId, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> CreateDraftAsync(SaveInvoiceRequest request, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> CreateDraftFromQuotationAsync(Guid quotationId, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> UpdateDraftAsync(Guid invoiceId, SaveInvoiceRequest request, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> IssueAsync(Guid invoiceId, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> RecordPaymentAsync(Guid invoiceId, RecordPaymentRequest request, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> CancelAsync(Guid invoiceId, CancelInvoiceRequest request, CancellationToken cancellationToken);
    Task<Result<InvoiceDetailDto>> SupersedeAsync(Guid invoiceId, SupersedeInvoiceRequest request, CancellationToken cancellationToken);
    Task<Result<GeneratedPdfResult>> GeneratePdfAsync(Guid invoiceId, CancellationToken cancellationToken);
    Task<Result<IReadOnlyList<TaxSettingDto>>> GetTaxSettingsAsync(CancellationToken cancellationToken);
    Task<Result<CompanyBillingProfileDto?>> GetCompanyProfileAsync(CancellationToken cancellationToken);
}
