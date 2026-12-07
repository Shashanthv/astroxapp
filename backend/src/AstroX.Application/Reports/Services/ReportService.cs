using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Reports.Contracts;
using AstroX.Domain.Security;

namespace AstroX.Application.Reports.Services;

public sealed class ReportService(
    IReportRepository repository,
    IReportExporter exporter,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : IReportService
{
    public async Task<Result<ReportResponseDto>> GetReportAsync(
        BusinessReportType reportType,
        ReportFilterQuery filter,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReportAsync(reportType, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ReportResponseDto>.Failure(auth.Error!);

        var (fromDate, toDate) = NormalizeDateRange(filter);
        var report = await repository.BuildReportAsync(
            reportType,
            fromDate,
            toDate,
            filter.EmployeeId,
            dateTimeProvider.UtcNow,
            cancellationToken);

        return Result<ReportResponseDto>.Success(report);
    }

    public async Task<Result<ReportExportResult>> ExportReportAsync(
        BusinessReportType reportType,
        string format,
        ReportFilterQuery filter,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReportAsync(reportType, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ReportExportResult>.Failure(auth.Error!);

        var normalizedFormat = format?.Trim().ToLowerInvariant();
        if (normalizedFormat is not ("pdf" or "xlsx" or "excel"))
            return Result<ReportExportResult>.Failure("reports.invalid_format", "Supported export formats are 'pdf' and 'xlsx'.", 400);

        var (fromDate, toDate) = NormalizeDateRange(filter);
        var report = await repository.BuildReportAsync(
            reportType,
            fromDate,
            toDate,
            filter.EmployeeId,
            dateTimeProvider.UtcNow,
            cancellationToken);

        var export = normalizedFormat == "pdf"
            ? exporter.ExportPdf(report)
            : exporter.ExportExcel(report);

        await auditLogger.LogAsync(
            "reports.exported",
            "Report",
            null,
            $"Exported {reportType} as {normalizedFormat.ToUpperInvariant()} ({fromDate:yyyy-MM-dd} to {toDate:yyyy-MM-dd})",
            cancellationToken: cancellationToken);

        return Result<ReportExportResult>.Success(export);
    }

    private async Task<Result> AuthorizeReportAsync(BusinessReportType reportType, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var requiredPerm = reportType is BusinessReportType.EmployeePerformance or BusinessReportType.TaskCompletion
            ? PermissionCodes.ReportsViewPerformance
            : PermissionCodes.ReportsViewSales;

        if (!perms.Contains(requiredPerm))
            return Result.Failure("reports.forbidden", $"Permission '{requiredPerm}' is required for {reportType}.", 403);

        return Result.Success();
    }

    private (DateOnly FromDate, DateOnly ToDate) NormalizeDateRange(ReportFilterQuery filter)
    {
        var today = DateOnly.FromDateTime(dateTimeProvider.UtcNow);
        var toDate = filter.ToDate ?? today;
        var fromDate = filter.FromDate ?? new DateOnly(toDate.Year, toDate.Month, 1).AddMonths(-2);
        if (fromDate > toDate)
            (fromDate, toDate) = (toDate, fromDate);
        return (fromDate, toDate);
    }
}
