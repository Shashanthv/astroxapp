using AstroX.Application.Quotations.Contracts;
using AstroX.Infrastructure.Persistence;

namespace AstroX.Infrastructure.Pdf;

public sealed class QuotationPdfGenerator(AstroXDbContext db) : IQuotationPdfGenerator
{
    public async Task<GeneratedPdfResult> GenerateAsync(
        QuotationDetailDto quotation,
        CancellationToken cancellationToken)
    {
        var items = quotation.Items.Select(i =>
        {
            var meta = i.Quantity != 1m || i.GstPercentage > 0m
                ? $"Qty: {i.Quantity:0.##} × ₹{AstroXPdfTemplate.FormatAmount(i.UnitPrice)} • GST {i.GstPercentage:0.##}%"
                : null;
            return new AstroXPdfLineItem(i.ItemName, i.Description, meta, i.LineTotal);
        }).ToList();

        var summaryRows = new List<AstroXPdfSummaryRow>();
        if (quotation.DiscountTotal > 0)
            summaryRows.Add(new("Discounts", quotation.DiscountTotal, IsNegative: true));
        if (quotation.TaxTotal > 0)
            summaryRows.Add(new("GST Total", quotation.TaxTotal));
        if (quotation.CustomCharges > 0)
            summaryRows.Add(new("Custom Charges", quotation.CustomCharges));

        summaryRows.Add(new("Total Quoted Amount", quotation.GrandTotal));
        summaryRows.Add(new("Advance Received", 0m));

        var paymentTermRows = new List<(string Label, string? Value, bool Bold)>();
        if (!string.IsNullOrWhiteSpace(quotation.PaymentTerms))
        {
            foreach (var line in quotation.PaymentTerms.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                paymentTermRows.Add((line.StartsWith("•") ? line : $"• {line}", null, false));
        }
        else
        {
            // Keep clean visual space matching the Melt Quotation template even when terms aren't filled
            paymentTermRows.Add((" ", null, false));
            paymentTermRows.Add((" ", null, false));
        }

        var extra = string.Join(
            "  •  ",
            new[] { quotation.ProjectTimeline is { Length: > 0 } t ? $"Timeline: {t}" : null, quotation.AdditionalNotes, quotation.TermsAndConditions }
                .Where(s => !string.IsNullOrWhiteSpace(s)));

        var spec = new AstroXPdfDocumentSpec(
            DocumentTypeLabel: "QUOTATION",
            PartyHeading: "Quotation TO:",
            ClientName: quotation.ClientNameSnapshot,
            ClientSubtitle: quotation.ClientAddressSnapshot,
            ClientGst: quotation.ClientGstSnapshot,
            NumberLabel: "Quotation No:",
            DocumentNumber: quotation.QuotationNumber,
            DocumentDate: quotation.QuotationDate,
            SecondaryDateLabel: "Valid Until:",
            SecondaryDate: quotation.ExpiryDate,
            StatusLabel: quotation.Status,
            Items: items,
            SummaryRows: summaryRows,
            FinalBarLabel: "Remaining Amount Due",
            FinalBarAmount: quotation.GrandTotal,
            LeftBoxHeading: "PAYMENT TERMS",
            LeftBoxRows: paymentTermRows,
            ExtraTermsNote: string.IsNullOrWhiteSpace(extra) ? null : extra);

        var bytes = await AstroXPdfTemplate.RenderAsync(db, spec, cancellationToken);
        return new GeneratedPdfResult(bytes, $"{quotation.QuotationNumber}.pdf", "application/pdf");
    }
}
