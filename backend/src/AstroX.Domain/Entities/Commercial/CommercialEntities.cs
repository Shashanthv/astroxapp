using AstroX.Domain.Common;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;

namespace AstroX.Domain.Entities.Commercial;

public sealed class Service : AggregateRoot
{
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string ShortDescription { get; set; } = string.Empty;
    public string? FullDescription { get; set; }
    public PricingModel PricingModel { get; set; } = PricingModel.Monthly;
    public decimal BasePrice { get; set; }
    public decimal DiscountPercentage { get; set; }
    public decimal GstPercentage { get; set; } = 18m;
    public BillingFrequency BillingFrequency { get; set; } = BillingFrequency.Monthly;
    public string? ServiceDuration { get; set; }
    public string? Deliverables { get; set; }
    public string? TermsAndConditions { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsActive { get; set; } = true;

    public ICollection<ServicePackage> Packages { get; set; } = [];
}

public sealed class ServicePackage : BaseEntity
{
    public Guid ServiceId { get; set; }
    public string PackageName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal Price { get; set; }
    public decimal DiscountPercentage { get; set; }
    public BillingFrequency BillingFrequency { get; set; } = BillingFrequency.Monthly;
    public string? Duration { get; set; }
    public string? Deliverables { get; set; }
    public bool IsActive { get; set; } = true;
    public int DisplayOrder { get; set; }

    public Service Service { get; set; } = null!;
}

public sealed class Quotation : AggregateRoot
{
    public string QuotationNumber { get; set; } = string.Empty;
    public DateOnly QuotationDate { get; set; }
    public DateOnly ExpiryDate { get; set; }
    public Guid? ClientId { get; set; }
    public Guid? LeadId { get; set; }
    public string ClientNameSnapshot { get; set; } = string.Empty;
    public string? ClientAddressSnapshot { get; set; }
    public string? ClientGstSnapshot { get; set; }
    public QuotationStatus Status { get; set; } = QuotationStatus.Draft;
    public decimal Subtotal { get; private set; }
    public decimal DiscountTotal { get; private set; }
    public decimal TaxTotal { get; private set; }
    public decimal CustomCharges { get; set; }
    public decimal GrandTotal { get; private set; }
    public string? PaymentTerms { get; set; }
    public string? ProjectTimeline { get; set; }
    public string? AdditionalNotes { get; set; }
    public string? TermsAndConditions { get; set; }
    public Guid? AssignedEmployeeId { get; set; }
    public Guid? PdfDocumentId { get; set; }

    public Client? Client { get; set; }
    public Lead? Lead { get; set; }
    public Employee? AssignedEmployee { get; set; }
    public ICollection<QuotationItem> Items { get; set; } = [];

    public void RecalculateTotals()
    {
        Subtotal = Items.Sum(i => Math.Round(i.Quantity * i.UnitPrice, 2, MidpointRounding.AwayFromZero));
        DiscountTotal = Items.Sum(i => i.DiscountAmount);
        TaxTotal = Items.Sum(i => i.TaxAmount);
        GrandTotal = Math.Round(Subtotal - DiscountTotal + TaxTotal + CustomCharges, 2, MidpointRounding.AwayFromZero);
    }
}

public sealed class QuotationItem : BaseEntity
{
    public Guid QuotationId { get; set; }
    public Guid? ServiceId { get; set; }
    public Guid? ServicePackageId { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public decimal Quantity { get; set; } = 1m;
    public decimal UnitPrice { get; set; }
    public decimal DiscountPercentage { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal GstPercentage { get; set; } = 18m;
    public decimal TaxAmount { get; set; }
    public decimal LineTotal { get; set; }
    public int DisplayOrder { get; set; }

    public Quotation Quotation { get; set; } = null!;
    public Service? Service { get; set; }
    public ServicePackage? ServicePackage { get; set; }
}

public sealed class Invoice : AggregateRoot
{
    public string InvoiceNumber { get; set; } = string.Empty;
    public DateOnly InvoiceDate { get; set; }
    public DateOnly DueDate { get; set; }
    public Guid ClientId { get; set; }
    public Guid? QuotationId { get; set; }
    public string ClientNameSnapshot { get; set; } = string.Empty;
    public string? BillingAddressSnapshot { get; set; }
    public string? ClientGstSnapshot { get; set; }
    public string? PlaceOfSupplyStateCode { get; set; }
    public bool IsInterState { get; set; }
    public InvoiceStatus Status { get; private set; } = InvoiceStatus.Draft;
    public decimal Subtotal { get; private set; }
    public decimal DiscountTotal { get; private set; }
    public decimal TaxableAmount { get; private set; }
    public decimal CgstTotal { get; private set; }
    public decimal SgstTotal { get; private set; }
    public decimal IgstTotal { get; private set; }
    public decimal TotalAmount { get; private set; }
    public decimal AmountPaid { get; private set; }
    public decimal BalanceDue { get; private set; }
    public string? PaymentInstructions { get; set; }
    public string? BankDetailsSnapshot { get; set; }
    public string? UpiIdSnapshot { get; set; }
    public string? Notes { get; set; }
    public string? TermsAndConditions { get; set; }
    public DateTime? IssuedAt { get; private set; }
    public DateTime? CancelledAt { get; private set; }
    public string? CancellationReason { get; private set; }
    public Guid? SupersededByInvoiceId { get; set; }
    public Guid? PdfDocumentId { get; set; }

    public Client Client { get; set; } = null!;
    public Quotation? Quotation { get; set; }
    public Invoice? SupersededByInvoice { get; set; }
    public ICollection<InvoiceItem> Items { get; set; } = [];
    public ICollection<Payment> Payments { get; set; } = [];

    public void EnsureDraftForEdit()
    {
        if (Status != InvoiceStatus.Draft)
            throw new DomainException("invoice.immutable", "Issued, paid, or cancelled invoices cannot be edited directly.");
    }

    public void RecalculateTotals()
    {
        EnsureDraftForEdit();
        Subtotal = Items.Sum(i => Math.Round(i.Quantity * i.UnitPrice, 2, MidpointRounding.AwayFromZero));
        DiscountTotal = Items.Sum(i => i.DiscountAmount);
        TaxableAmount = Items.Sum(i => i.TaxableAmount);
        CgstTotal = Items.Sum(i => i.CgstAmount);
        SgstTotal = Items.Sum(i => i.SgstAmount);
        IgstTotal = Items.Sum(i => i.IgstAmount);
        TotalAmount = Math.Round(TaxableAmount + CgstTotal + SgstTotal + IgstTotal, 2, MidpointRounding.AwayFromZero);
        BalanceDue = Math.Max(0m, TotalAmount - AmountPaid);
    }

    public void Issue(Guid actorUserId)
    {
        if (Status != InvoiceStatus.Draft)
            throw new DomainException("invoice.cannot_issue", "Only draft invoices can be issued.");
        if (Items.Count == 0)
            throw new DomainException("invoice.empty_items", "Invoice must contain at least one line item before issuing.");

        RecalculateTotals();
        Status = InvoiceStatus.Issued;
        IssuedAt = DateTime.UtcNow;
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = actorUserId;
    }

    public void ApplyPayment(decimal paymentAmount, Guid actorUserId)
    {
        if (Status is InvoiceStatus.Draft or InvoiceStatus.Cancelled)
            throw new DomainException("invoice.payment_not_allowed", "Payments can only be recorded on issued invoices.");
        if (paymentAmount <= 0)
            throw new DomainException("invoice.invalid_payment", "Payment amount must be greater than zero.");
        if (paymentAmount > BalanceDue)
            throw new DomainException("invoice.overpayment", "Payment amount cannot exceed remaining balance due.");

        AmountPaid = Math.Round(AmountPaid + paymentAmount, 2, MidpointRounding.AwayFromZero);
        BalanceDue = Math.Round(TotalAmount - AmountPaid, 2, MidpointRounding.AwayFromZero);
        Status = BalanceDue == 0m ? InvoiceStatus.Paid : InvoiceStatus.PartiallyPaid;
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = actorUserId;
    }

    public void Cancel(string reason, Guid actorUserId)
    {
        if (Status == InvoiceStatus.Cancelled)
            throw new DomainException("invoice.already_cancelled", "Invoice is already cancelled.");
        if (AmountPaid > 0)
            throw new DomainException("invoice.has_payments", "Invoices with recorded payments cannot be cancelled without refund reconciliation.");
        if (string.IsNullOrWhiteSpace(reason))
            throw new DomainException("invoice.cancellation_reason_required", "Cancellation reason is required.");

        Status = InvoiceStatus.Cancelled;
        CancellationReason = reason.Trim();
        CancelledAt = DateTime.UtcNow;
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = actorUserId;
    }
}

public sealed class InvoiceItem : BaseEntity
{
    public Guid InvoiceId { get; set; }
    public Guid? ServiceId { get; set; }
    public string ItemName { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? HsnSacCode { get; set; }
    public decimal Quantity { get; set; } = 1m;
    public decimal UnitPrice { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TaxableAmount { get; set; }
    public decimal GstPercentage { get; set; } = 18m;
    public decimal CgstAmount { get; set; }
    public decimal SgstAmount { get; set; }
    public decimal IgstAmount { get; set; }
    public decimal LineTotal { get; set; }
    public int DisplayOrder { get; set; }

    public Invoice Invoice { get; set; } = null!;
    public Service? Service { get; set; }
}

public sealed class Payment : BaseEntity
{
    public Guid InvoiceId { get; set; }
    public Guid ClientId { get; set; }
    public string PaymentReference { get; set; } = string.Empty;
    public DateTime PaymentDate { get; set; } = DateTime.UtcNow;
    public decimal Amount { get; set; }
    public PaymentMethod PaymentMethod { get; set; }
    public string? TransactionId { get; set; }
    public string? Notes { get; set; }
    public Guid RecordedByEmployeeId { get; set; }

    public Invoice Invoice { get; set; } = null!;
    public Client Client { get; set; } = null!;
    public Employee RecordedByEmployee { get; set; } = null!;
}
