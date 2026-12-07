using AstroX.Application.Common;

namespace AstroX.Application.Dashboard.Contracts;

public enum DashboardDatePreset
{
    Today = 1,
    ThisWeek = 2,
    ThisMonth = 3,
    LastMonth = 4,
    Custom = 5
}

public sealed record DashboardQuery(
    DashboardDatePreset Preset = DashboardDatePreset.ThisMonth,
    DateOnly? FromDate = null,
    DateOnly? ToDate = null);

public sealed record DashboardKpisDto(
    int TotalLeads,
    int NewLeads,
    int QualifiedLeads,
    int ConvertedLeads,
    int TotalClients,
    int ActiveClients,
    int TotalQuotations,
    int PendingQuotations,
    int AcceptedQuotations,
    int TotalInvoices,
    int PaidInvoices,
    int UnpaidInvoices,
    decimal OutstandingPayments,
    decimal MonthlyRevenue);

public sealed record DashboardMeetingDto(
    Guid Id,
    string Title,
    string MeetingType,
    DateOnly MeetingDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    string? Location,
    string? ClientOrLeadName,
    string AssignedEmployeeName);

public sealed record DashboardTaskDto(
    Guid Id,
    string Title,
    string Priority,
    string Status,
    DateTime? DueDate,
    string AssignedEmployeeName,
    string? RelatedClientName);

public sealed record EmployeePerformanceDto(
    Guid EmployeeId,
    string EmployeeCode,
    string FullName,
    string Designation,
    int AssignedLeads,
    int ConvertedLeads,
    int CompletedTasks,
    decimal RevenueCollected);

public sealed record MonthlyRevenuePointDto(
    string MonthLabel,
    decimal InvoicedAmount,
    decimal CollectedAmount);

public sealed record LeadConversionPointDto(
    string MonthLabel,
    int TotalLeads,
    int ConvertedLeads,
    decimal ConversionRatePercent);

public sealed record LeadSourceBreakdownDto(
    string SourceName,
    int Count,
    decimal Percentage);

public sealed record SalesPipelineStageDto(
    string Stage,
    int Count,
    decimal EstimatedValue);

public sealed record MonthlyQuotationPointDto(
    string MonthLabel,
    int Count,
    decimal TotalValue,
    decimal AcceptedValue);

public sealed record InvoiceCollectionDto(
    decimal PaidAmount,
    decimal PartiallyPaidPendingAmount,
    decimal UnpaidAmount,
    decimal OverdueAmount);

public sealed record DashboardChartsDto(
    IReadOnlyList<MonthlyRevenuePointDto> MonthlyRevenue,
    IReadOnlyList<LeadConversionPointDto> LeadConversion,
    IReadOnlyList<LeadSourceBreakdownDto> LeadSources,
    IReadOnlyList<SalesPipelineStageDto> SalesPipeline,
    IReadOnlyList<MonthlyQuotationPointDto> MonthlyQuotations,
    InvoiceCollectionDto InvoiceCollection);

public sealed record DashboardSummaryDto(
    string Scope,
    DateOnly RangeStart,
    DateOnly RangeEnd,
    DashboardKpisDto Kpis,
    IReadOnlyList<DashboardMeetingDto> UpcomingMeetings,
    IReadOnlyList<DashboardTaskDto> TodaysTasks,
    IReadOnlyList<EmployeePerformanceDto> EmployeePerformance,
    DashboardChartsDto Charts,
    DateTime GeneratedAtUtc);

public interface IDashboardRepository
{
    Task<DashboardSummaryDto> GetSummaryAsync(
        bool isAdminScope,
        Guid? employeeId,
        DateOnly rangeStart,
        DateOnly rangeEnd,
        DateTime utcNow,
        CancellationToken cancellationToken);
}

public interface IDashboardService
{
    Task<Result<DashboardSummaryDto>> GetSummaryAsync(
        DashboardQuery query,
        CancellationToken cancellationToken);
}
