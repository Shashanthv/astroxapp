using AstroX.Application.Invoices.Contracts;
using AstroX.Application.Quotations.Contracts;
using AstroX.Infrastructure.Persistence;

namespace AstroX.Infrastructure.Pdf;

public sealed class InvoicePdfGenerator(AstroXDbContext db) : IInvoicePdfGenerator
{
    public async Task<GeneratedPdfResult> GenerateAsync(
        InvoiceDetailDto invoice,
        CancellationToken cancellationToken)
    {
        var items = invoice.Items.Select(i =>
        {
            var gstText = invoice.IsInterState
                ? $"IGST {i.GstPercentage:0.##}%"
                : $"CGST+SGST {i.GstPercentage:0.##}%";
            var meta = i.Quantity != 1m || i.GstPercentage > 0m
                ? $"Qty: {i.Quantity:0.##} × ₹{AstroXPdfTemplate.FormatAmount(i.UnitPrice)} • {gstText}"
                : null;
            return new AstroXPdfLineItem(i.ItemName, i.Description, meta, i.LineTotal);
        }).ToList();

        var summaryRows = new List<AstroXPdfSummaryRow>();
        if (invoice.DiscountTotal > 0)
            summaryRows.Add(new("Discount", invoice.DiscountTotal, IsNegative: true));

        var totalTax = invoice.CgstTotal + invoice.SgstTotal + invoice.IgstTotal;
        if (totalTax > 0)
        {
            if (invoice.IsInterState)
                summaryRows.Add(new("IGST", invoice.IgstTotal));
            else
            {
                summaryRows.Add(new("CGST", invoice.CgstTotal));
                summaryRows.Add(new("SGST", invoice.SgstTotal));
            }
        }

        summaryRows.Add(new("Total Project Amount", invoice.TotalAmount));
        summaryRows.Add(new("Amount Already Paid", invoice.AmountPaid));

        var extra = string.Join(
            "  •  ",
            new[] { invoice.Notes, invoice.TermsAndConditions }
                .Where(s => !string.IsNullOrWhiteSpace(s)));

        var spec = new AstroXPdfDocumentSpec(
            DocumentTypeLabel: "INVOICE",
            PartyHeading: "BILLED TO:",
            ClientName: invoice.ClientNameSnapshot,
            ClientSubtitle: invoice.BillingAddressSnapshot,
            ClientGst: invoice.ClientGstSnapshot,
            NumberLabel: "Invoice No:",
            DocumentNumber: invoice.InvoiceNumber,
            DocumentDate: invoice.InvoiceDate,
            SecondaryDateLabel: "Due Date:",
            SecondaryDate: invoice.DueDate,
            StatusLabel: invoice.Status,
            Items: items,
            SummaryRows: summaryRows,
            FinalBarLabel: "Remaining Amount Due",
            FinalBarAmount: invoice.BalanceDue,
            LeftBoxHeading: "PAYMENT SUMMARY",
            LeftBoxRows:
            [
                ("Total Project Amount:", AstroXPdfTemplate.FormatAmount(invoice.TotalAmount), false),
                ("Amount Already Paid:", AstroXPdfTemplate.FormatAmount(invoice.AmountPaid), false),
                ("Remaining Amount Due:", AstroXPdfTemplate.FormatAmount(invoice.BalanceDue), true)
            ],
            ExtraTermsNote: string.IsNullOrWhiteSpace(extra) ? null : extra);

        var bytes = await AstroXPdfTemplate.RenderAsync(db, spec, cancellationToken);
        return new GeneratedPdfResult(bytes, $"{invoice.InvoiceNumber}.pdf", "application/pdf");
    }
}
