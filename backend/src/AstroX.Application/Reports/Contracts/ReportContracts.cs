using AstroX.Application.Common;

namespace AstroX.Application.Reports.Contracts;

public enum BusinessReportType
{
    LeadReport = 1,
    LeadConversion = 2,
    ClientAcquisition = 3,
    QuotationReport = 4,
    InvoiceReport = 5,
    PaymentCollection = 6,
    PendingPayments = 7,
    RevenueSummary = 8,
    ServiceRevenue = 9,
    EmployeePerformance = 10,
    TaskCompletion = 11
}

public sealed record ReportFilterQuery(
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    Guid? EmployeeId = null);

public sealed record ReportKpiDto(string Label, string Value);

public sealed record ReportResponseDto(
    string ReportType,
    string Title,
    string Description,
    DateOnly FromDate,
    DateOnly ToDate,
    Guid? EmployeeId,
    IReadOnlyList<ReportKpiDto> SummaryKpis,
    IReadOnlyList<string> Columns,
    IReadOnlyList<IReadOnlyList<string>> Rows,
    DateTime GeneratedAtUtc);

public sealed record ReportExportResult(
    byte[] Bytes,
    string ContentType,
    string FileName);

public interface IReportRepository
{
    Task<ReportResponseDto> BuildReportAsync(
        BusinessReportType reportType,
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken);
}

public interface IReportExporter
{
    ReportExportResult ExportPdf(ReportResponseDto report);
    ReportExportResult ExportExcel(ReportResponseDto report);
}

public interface IReportService
{
    Task<Result<ReportResponseDto>> GetReportAsync(
        BusinessReportType reportType,
        ReportFilterQuery filter,
        CancellationToken cancellationToken);

    Task<Result<ReportExportResult>> ExportReportAsync(
        BusinessReportType reportType,
        string format,
        ReportFilterQuery filter,
        CancellationToken cancellationToken);
}
