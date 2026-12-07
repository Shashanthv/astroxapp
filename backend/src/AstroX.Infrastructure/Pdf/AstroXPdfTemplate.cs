using System.Globalization;
using System.Net;
using AstroX.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace AstroX.Infrastructure.Pdf;

internal sealed record AstroXPdfLineItem(
    string Title,
    string? Description,
    string? MetaLine,
    decimal Amount);

internal sealed record AstroXPdfSummaryRow(string Label, decimal Amount, bool IsNegative = false);

internal sealed record AstroXPdfDocumentSpec(
    string DocumentTypeLabel,   // "INVOICE" or "QUOTATION"
    string PartyHeading,        // "BILLED TO:" or "Quotation TO:"
    string ClientName,
    string? ClientSubtitle,
    string? ClientGst,
    string NumberLabel,         // "Invoice No:" or "Quotation No:"
    string DocumentNumber,
    DateOnly DocumentDate,
    string SecondaryDateLabel,  // "Due Date:" or "Valid Until:"
    DateOnly SecondaryDate,
    string StatusLabel,
    IReadOnlyList<AstroXPdfLineItem> Items,
    IReadOnlyList<AstroXPdfSummaryRow> SummaryRows,
    string FinalBarLabel,       // "Remaining Amount Due"
    decimal FinalBarAmount,
    string LeftBoxHeading,      // "PAYMENT SUMMARY" or "PAYMENT TERMS"
    IReadOnlyList<(string Label, string? Value, bool Bold)> LeftBoxRows,
    string? ExtraTermsNote);

internal static class AstroXPdfTemplate
{
    private const string BlackHex = "#0A0A0A";
    private const string RedHex = "#C40000";
    private const string BorderHex = "#9CA3AF";
    private const string TextDarkHex = "#111827";
    private const string TextMutedHex = "#4B5563";

    static AstroXPdfTemplate()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public static async Task<byte[]> RenderAsync(
        AstroXDbContext db,
        AstroXPdfDocumentSpec spec,
        CancellationToken cancellationToken)
    {
        var company = await db.CompanySettings.AsNoTracking()
            .OrderBy(c => c.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

        var companyUpper = (company?.CompanyName ?? "ASTROX DIGITAL MARKETING").ToUpperInvariant();
        var website = string.IsNullOrWhiteSpace(company?.Website) ? "astroxdigitalmarketing.in" : company.Website!;
        var email = string.IsNullOrWhiteSpace(company?.Email) ? "astroxdigitalmarketing@gmail.com" : company.Email!;
        var phone = string.IsNullOrWhiteSpace(company?.Phone) ? "+91 94821 26321" : company.Phone!;
        var location = string.IsNullOrWhiteSpace(company?.Address) ? "Bengaluru" : company.Address!;
        var bankName = string.IsNullOrWhiteSpace(company?.BankName) ? "State Bank of India" : company.BankName!;
        var accountName = string.IsNullOrWhiteSpace(company?.LegalName) ||
                          company.LegalName.Equals("AstroX Digital Marketing", StringComparison.OrdinalIgnoreCase)
            ? "SHASHANTH V"
            : company.LegalName!.ToUpperInvariant();
        var accountNo = string.IsNullOrWhiteSpace(company?.BankAccountNumber) ? "43675740721" : company.BankAccountNumber!;
        var ifsc = string.IsNullOrWhiteSpace(company?.IfscCode) ? "SBIN0040584" : company.IfscCode!;
        var upi = company?.UpiId;

        var whiteLogoPath = Path.Combine(AppContext.BaseDirectory, "Pdf", "Assets", "logo-white.png");
        byte[]? whiteLogoBytes = File.Exists(whiteLogoPath) ? await File.ReadAllBytesAsync(whiteLogoPath, cancellationToken) : null;

        var ribbonSvg = BuildRibbonSvg(spec.DocumentTypeLabel);

        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(0);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(x => x.FontSize(9.5f).FontColor(TextDarkHex));

                // Top Black Banner + Actual White ASTROX Logo + Red Slanted Ribbon
                page.Header().Height(86).Background(BlackHex).Row(headerRow =>
                {
                    headerRow.RelativeItem().PaddingLeft(24).PaddingVertical(10).AlignMiddle().Element(logoContainer =>
                    {
                        if (whiteLogoBytes is not null)
                        {
                            logoContainer.Height(62).Image(whiteLogoBytes).FitArea();
                        }
                        else
                        {
                            logoContainer.Column(c =>
                            {
                                c.Item().Text("ASTROX").Bold().FontSize(26).FontColor(Colors.White);
                                c.Item().Text("PUSHING BEYOND THE STARS").Bold().FontSize(8).FontColor(Colors.White);
                            });
                        }
                    });

                    headerRow.ConstantItem(235).Height(86).Svg(ribbonSvg);
                });

                page.Content().PaddingHorizontal(28).PaddingTop(14).PaddingBottom(12).Column(col =>
                {
                    col.Spacing(10);

                    // Billed To / Quotation TO + Metadata
                    col.Item().Row(row =>
                    {
                        row.RelativeItem(1.15f).Column(left =>
                        {
                            left.Item().Text(spec.PartyHeading).Bold().FontSize(10).FontColor(BlackHex);
                            left.Item().PaddingTop(2).Text(spec.ClientName).Bold().FontSize(12).FontColor(BlackHex);
                            if (!string.IsNullOrWhiteSpace(spec.ClientSubtitle))
                                left.Item().Text(spec.ClientSubtitle).FontSize(9).FontColor(TextMutedHex);
                            if (!string.IsNullOrWhiteSpace(spec.ClientGst))
                                left.Item().Text($"GSTIN: {spec.ClientGst}").FontSize(8.5f).FontColor(TextMutedHex);
                        });

                        row.ConstantItem(20);

                        row.RelativeItem(1f).Column(right =>
                        {
                            MetaRow(right, spec.NumberLabel, spec.DocumentNumber, boldVal: true);
                            MetaRow(right, "Date:", spec.DocumentDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture));
                            MetaRow(right, spec.SecondaryDateLabel, spec.SecondaryDate.ToString("dd MMM yyyy", CultureInfo.InvariantCulture));
                            MetaRow(right, "Status:", spec.StatusLabel);
                        });
                    });

                    col.Item().LineHorizontal(1.5f).LineColor(RedHex);

                    // Bordered Table: DESCRIPTION | AMOUNT (INR)
                    col.Item().Border(1).BorderColor(BorderHex).Table(table =>
                    {
                        table.ColumnsDefinition(cols =>
                        {
                            cols.RelativeColumn(4.2f);
                            cols.ConstantColumn(125);
                        });

                        table.Header(h =>
                        {
                            h.Cell().Background(BlackHex).PaddingVertical(8).PaddingHorizontal(10)
                                .Text("DESCRIPTION").Bold().FontSize(10).FontColor(Colors.White);
                            h.Cell().Background(BlackHex).PaddingVertical(8).PaddingHorizontal(10)
                                .AlignRight().Text("AMOUNT (INR)").Bold().FontSize(10).FontColor(Colors.White);
                        });

                        foreach (var item in spec.Items)
                        {
                            table.Cell().BorderBottom(0.75f).BorderRight(0.75f).BorderColor(BorderHex)
                                .PaddingVertical(8).PaddingHorizontal(10).Column(c =>
                                {
                                    c.Item().Text($"• {item.Title}").Bold().FontSize(10).FontColor(BlackHex);
                                    if (!string.IsNullOrWhiteSpace(item.Description))
                                        c.Item().PaddingTop(3).Text(item.Description).FontSize(8.8f).LineHeight(1.35f).FontColor(TextDarkHex);
                                    if (!string.IsNullOrWhiteSpace(item.MetaLine))
                                        c.Item().PaddingTop(3).Text(item.MetaLine).FontSize(8.2f).FontColor(TextMutedHex);
                                });

                            table.Cell().BorderBottom(0.75f).BorderColor(BorderHex)
                                .PaddingVertical(8).PaddingHorizontal(10).AlignRight().AlignTop()
                                .Text(FormatAmount(item.Amount)).Bold().FontSize(10).FontColor(BlackHex);
                        }

                        foreach (var sRow in spec.SummaryRows)
                        {
                            table.Cell().BorderBottom(0.75f).BorderRight(0.75f).BorderColor(BorderHex)
                                .PaddingVertical(6).PaddingHorizontal(10)
                                .Text(sRow.Label).Bold().FontSize(9.5f).FontColor(BlackHex);

                            var valText = sRow.IsNegative ? $"- {FormatAmount(sRow.Amount)}" : FormatAmount(sRow.Amount);
                            table.Cell().BorderBottom(0.75f).BorderColor(BorderHex)
                                .PaddingVertical(6).PaddingHorizontal(10).AlignRight()
                                .Text(valText).Bold().FontSize(9.5f).FontColor(BlackHex);
                        }

                        table.Cell().Background(BlackHex).PaddingVertical(8).PaddingHorizontal(10)
                            .Text(spec.FinalBarLabel).Bold().FontSize(10.5f).FontColor(Colors.White);
                        table.Cell().Background(BlackHex).PaddingVertical(8).PaddingHorizontal(10)
                            .AlignRight().Text(FormatAmount(spec.FinalBarAmount)).Bold().FontSize(10.5f).FontColor(Colors.White);
                    });

                    col.Item().PaddingTop(2).LineHorizontal(1.5f).LineColor(RedHex);

                    // Two-Column Lower Box (always keeps clean space for Payment Summary / Terms + Payment Details)
                    col.Item().MinHeight(86).Row(row =>
                    {
                        row.RelativeItem(1f).Column(left =>
                        {
                            left.Item().Text(spec.LeftBoxHeading).Bold().FontSize(10).FontColor(RedHex);
                            left.Item().PaddingTop(6);
                            foreach (var (lbl, val, isBold) in spec.LeftBoxRows)
                            {
                                if (string.IsNullOrWhiteSpace(val))
                                {
                                    left.Item().PaddingBottom(4).Text(lbl).FontSize(8.5f).LineHeight(1.3f).FontColor(TextDarkHex);
                                }
                                else
                                {
                                    left.Item().PaddingBottom(3).Row(r =>
                                    {
                                        var t = r.RelativeItem().Text(lbl).FontSize(9);
                                        if (isBold) t.Bold().FontColor(BlackHex);
                                        var v = r.ConstantItem(90).AlignRight().Text(val).FontSize(9);
                                        if (isBold) v.Bold().FontColor(BlackHex);
                                    });
                                }
                            }
                        });

                        row.ConstantItem(16).AlignCenter().Width(1.5f).Background(RedHex);

                        row.RelativeItem(1.15f).Column(right =>
                        {
                            right.Item().Text("PAYMENT DETAILS").Bold().FontSize(10).FontColor(RedHex);
                            right.Item().PaddingTop(6).Row(bankRow =>
                            {
                                bankRow.ConstantItem(34).PaddingTop(2).Svg(BuildBankIconSvg());
                                bankRow.ConstantItem(8);
                                bankRow.RelativeItem().Column(b =>
                                {
                                    MetaRow(b, "Bank Name:", bankName, 76);
                                    MetaRow(b, "Account Name:", accountName, 76);
                                    MetaRow(b, "Account Number:", accountNo, 76);
                                    MetaRow(b, "IFSC Code:", ifsc, 76);
                                    if (!string.IsNullOrWhiteSpace(upi))
                                        MetaRow(b, "UPI ID:", upi, 76);
                                });
                            });
                        });
                    });

                    col.Item().PaddingTop(2).LineHorizontal(1.5f).LineColor(RedHex);

                    // Thank you + Terms + Signature
                    col.Item().PaddingTop(4).Row(row =>
                    {
                        row.RelativeItem(1.35f).Column(left =>
                        {
                            left.Item().Text("Thank you for your trust and business.").Bold().FontSize(9.5f).FontColor(BlackHex);
                            left.Item().Text("We look forward to continuing our work together and delivering excellence.").FontSize(9).FontColor(TextDarkHex);
                            if (!string.IsNullOrWhiteSpace(spec.ExtraTermsNote))
                            {
                                left.Item().PaddingTop(6).Text(spec.ExtraTermsNote).FontSize(8).FontColor(TextMutedHex);
                            }
                        });

                        row.ConstantItem(18);

                        row.RelativeItem(1f).AlignBottom().Column(sig =>
                        {
                            sig.Item().PaddingTop(14).LineHorizontal(1.2f).LineColor(BlackHex);
                            sig.Item().PaddingTop(4).AlignCenter().Text(companyUpper).Bold().FontSize(9.5f).FontColor(BlackHex);
                            sig.Item().AlignCenter().Text("Pushing Beyond The Stars").FontSize(8.5f).FontColor(TextMutedHex);
                        });
                    });
                });

                page.Footer().Height(38).Background(BlackHex).PaddingHorizontal(24).Row(row =>
                {
                    FooterItem(row, BuildGlobeSvg(), website);
                    FooterItem(row, BuildMailSvg(), email);
                    FooterItem(row, BuildPhoneSvg(), phone);
                    FooterItem(row, BuildPinSvg(), location);
                });
            });
        }).GeneratePdf();
    }

    public static string FormatAmount(decimal amount) =>
        amount % 1m == 0m
            ? string.Format(CultureInfo.InvariantCulture, "{0:N0}", amount)
            : string.Format(CultureInfo.InvariantCulture, "{0:N2}", amount);

    private static void MetaRow(ColumnDescriptor col, string label, string value, float labelWidth = 82, bool boldVal = false)
    {
        col.Item().PaddingBottom(2).Row(r =>
        {
            r.ConstantItem(labelWidth).Text(label).FontSize(9).FontColor(TextMutedHex);
            var t = r.RelativeItem().Text(value).FontSize(9).FontColor(BlackHex);
            if (boldVal) t.Bold();
        });
    }

    private static void FooterItem(RowDescriptor row, string iconSvg, string text)
    {
        row.RelativeItem().AlignMiddle().Row(r =>
        {
            r.ConstantItem(16).AlignMiddle().Height(14).Svg(iconSvg);
            r.ConstantItem(5);
            r.RelativeItem().AlignMiddle().Text(text).FontSize(7.5f).FontColor(Colors.White);
        });
    }

    private static string BuildRibbonSvg(string docLabel)
    {
        var safeLabel = WebUtility.HtmlEncode(docLabel.ToUpperInvariant());
        return $@"<svg viewBox=""0 0 235 86"" width=""235"" height=""86"" xmlns=""http://www.w3.org/2000/svg"">
  <rect width=""235"" height=""86"" fill=""#0A0A0A""/>
  <polygon points=""35,0 235,0 235,86 0,86"" fill=""#C40000""/>
  <text x=""125"" y=""53"" text-anchor=""middle"" font-family=""Helvetica, Arial, sans-serif"" font-size=""25"" font-weight=""800"" letter-spacing=""1.2"" fill=""#FFFFFF"">{safeLabel}</text>
</svg>";
    }

    private static string BuildBankIconSvg() =>
        @"<svg viewBox=""0 0 24 24"" width=""32"" height=""32"" xmlns=""http://www.w3.org/2000/svg"">
  <path d=""M12 2L2 7v2h20V7L12 2zm-7 9v7H3v2h18v-2h-2v-7h-2v7h-3v-7h-2v7H9v-7H7v7H5v-7H5z"" fill=""none"" stroke=""#0A0A0A"" stroke-width=""1.5""/>
</svg>";

    private static string BuildGlobeSvg() =>
        @"<svg viewBox=""0 0 24 24"" width=""14"" height=""14"" xmlns=""http://www.w3.org/2000/svg"">
  <circle cx=""12"" cy=""12"" r=""9"" fill=""none"" stroke=""#C40000"" stroke-width=""2""/>
  <path d=""M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"" fill=""none"" stroke=""#C40000"" stroke-width=""1.5""/>
</svg>";

    private static string BuildMailSvg() =>
        @"<svg viewBox=""0 0 24 24"" width=""14"" height=""14"" xmlns=""http://www.w3.org/2000/svg"">
  <rect x=""2"" y=""4"" width=""20"" height=""16"" rx=""2"" fill=""none"" stroke=""#C40000"" stroke-width=""2""/>
  <path d=""M2 6l10 7 10-7"" fill=""none"" stroke=""#C40000"" stroke-width=""2""/>
</svg>";

    private static string BuildPhoneSvg() =>
        @"<svg viewBox=""0 0 24 24"" width=""14"" height=""14"" xmlns=""http://www.w3.org/2000/svg"">
  <path d=""M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.12.37 2.33.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.27.2 2.48.57 3.6a1 1 0 0 1-.25 1l-2.22 2.2z"" fill=""#C40000""/>
</svg>";

    private static string BuildPinSvg() =>
        @"<svg viewBox=""0 0 24 24"" width=""14"" height=""14"" xmlns=""http://www.w3.org/2000/svg"">
  <path d=""M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"" fill=""#C40000""/>
</svg>";
}
