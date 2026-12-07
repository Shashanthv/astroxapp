using AstroX.Application.Reports.Contracts;
using ClosedXML.Excel;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace AstroX.Infrastructure.Pdf;

public sealed class ReportExporter : IReportExporter
{
    static ReportExporter()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public ReportExportResult ExportPdf(ReportResponseDto report)
    {
        var bytes = Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4.Landscape());
                page.Margin(24);
                page.DefaultTextStyle(x => x.FontSize(9).FontColor("#1E293B"));

                page.Header().Column(col =>
                {
                    col.Item().Row(row =>
                    {
                        row.RelativeItem().Column(left =>
                        {
                            left.Item().Text("ASTROX DIGITAL MARKETING").FontSize(10).Bold().FontColor("#6C47FF");
                            left.Item().Text(report.Title).FontSize(16).Bold().FontColor("#0F172A");
                            left.Item().Text(report.Description).FontSize(9).FontColor("#475569");
                        });
                        row.ConstantItem(180).AlignRight().Column(right =>
                        {
                            right.Item().AlignRight().Text($"Range: {report.FromDate:yyyy-MM-dd} to {report.ToDate:yyyy-MM-dd}").FontSize(8.5f);
                            right.Item().AlignRight().Text($"Generated: {report.GeneratedAtUtc:yyyy-MM-dd HH:mm} UTC").FontSize(8).FontColor("#64748B");
                        });
                    });

                    if (report.SummaryKpis.Count > 0)
                    {
                        col.Item().PaddingTop(8).Row(kpiRow =>
                        {
                            foreach (var kpi in report.SummaryKpis)
                            {
                                kpiRow.RelativeItem().PaddingRight(6).Border(1).BorderColor("#CBD5E1").Background("#F8FAFC").Padding(6).Column(c =>
                                {
                                    c.Item().Text(kpi.Label).FontSize(8).FontColor("#64748B");
                                    c.Item().Text(kpi.Value).FontSize(11).Bold().FontColor("#0F172A");
                                });
                            }
                        });
                    }
                    col.Item().PaddingTop(8).LineHorizontal(1).LineColor("#E2E8F0");
                });

                page.Content().PaddingTop(8).Table(table =>
                {
                    table.ColumnsDefinition(cols =>
                    {
                        for (var i = 0; i < report.Columns.Count; i++)
                            cols.RelativeColumn();
                    });

                    table.Header(header =>
                    {
                        foreach (var colName in report.Columns)
                        {
                            header.Cell().Background("#6C47FF").Padding(6).Text(colName).FontColor("#FFFFFF").Bold().FontSize(8.5f);
                        }
                    });

                    var rowIndex = 0;
                    foreach (var row in report.Rows)
                    {
                        var bg = rowIndex % 2 == 0 ? "#FFFFFF" : "#F8FAFC";
                        foreach (var cell in row)
                        {
                            table.Cell().Background(bg).BorderBottom(0.5f).BorderColor("#E2E8F0").Padding(5).Text(cell).FontSize(8.5f);
                        }
                        rowIndex++;
                    }
                });

                page.Footer().AlignCenter().Text(x =>
                {
                    x.Span("AstroX Business Suite • Confidential Analytics • Page ");
                    x.CurrentPageNumber();
                    x.Span(" of ");
                    x.TotalPages();
                });
            });
        }).GeneratePdf();

        var fileName = $"AstroX-{report.ReportType}-{report.FromDate:yyyyMMdd}-{report.ToDate:yyyyMMdd}.pdf";
        return new ReportExportResult(bytes, "application/pdf", fileName);
    }

    public ReportExportResult ExportExcel(ReportResponseDto report)
    {
        using var workbook = new XLWorkbook();
        var sheet = workbook.Worksheets.Add(report.ReportType.Length > 31 ? report.ReportType[..31] : report.ReportType);

        sheet.Cell(1, 1).Value = "AstroX Digital Marketing — " + report.Title;
        sheet.Cell(1, 1).Style.Font.Bold = true;
        sheet.Cell(1, 1).Style.Font.FontSize = 14;
        sheet.Cell(1, 1).Style.Font.FontColor = XLColor.FromHtml("#6C47FF");

        sheet.Cell(2, 1).Value = $"Period: {report.FromDate:yyyy-MM-dd} to {report.ToDate:yyyy-MM-dd} | Generated: {report.GeneratedAtUtc:yyyy-MM-dd HH:mm} UTC";
        sheet.Cell(2, 1).Style.Font.FontSize = 10;

        var startRow = 4;
        if (report.SummaryKpis.Count > 0)
        {
            for (var i = 0; i < report.SummaryKpis.Count; i++)
            {
                sheet.Cell(startRow, i * 2 + 1).Value = report.SummaryKpis[i].Label;
                sheet.Cell(startRow, i * 2 + 1).Style.Font.Bold = true;
                sheet.Cell(startRow, i * 2 + 2).Value = report.SummaryKpis[i].Value;
            }
            startRow += 2;
        }

        for (var colIdx = 0; colIdx < report.Columns.Count; colIdx++)
        {
            var cell = sheet.Cell(startRow, colIdx + 1);
            cell.Value = report.Columns[colIdx];
            cell.Style.Font.Bold = true;
            cell.Style.Font.FontColor = XLColor.White;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#6C47FF");
        }

        for (var r = 0; r < report.Rows.Count; r++)
        {
            var row = report.Rows[r];
            for (var c = 0; c < row.Count; c++)
            {
                sheet.Cell(startRow + 1 + r, c + 1).Value = row[c];
            }
        }

        sheet.Columns().AdjustToContents();

        using var ms = new MemoryStream();
        workbook.SaveAs(ms);
        var fileName = $"AstroX-{report.ReportType}-{report.FromDate:yyyyMMdd}-{report.ToDate:yyyyMMdd}.xlsx";
        return new ReportExportResult(
            ms.ToArray(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            fileName);
    }
}
