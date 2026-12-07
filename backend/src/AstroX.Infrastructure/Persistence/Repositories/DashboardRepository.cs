using AstroX.Application.Dashboard.Contracts;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class DashboardRepository(AstroXDbContext db) : IDashboardRepository
{
    public async Task<DashboardSummaryDto> GetSummaryAsync(
        bool isAdminScope,
        Guid? employeeId,
        DateOnly rangeStart,
        DateOnly rangeEnd,
        DateTime utcNow,
        CancellationToken cancellationToken)
    {
        var startUtc = rangeStart.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var endUtc = rangeEnd.ToDateTime(TimeOnly.MaxValue, DateTimeKind.Utc);
        var today = DateOnly.FromDateTime(utcNow);

        // Scope queries
        var leadsQuery = db.Leads.AsNoTracking();
        var clientsQuery = db.Clients.AsNoTracking();
        var quotationsQuery = db.Quotations.AsNoTracking();
        var invoicesQuery = db.Invoices.AsNoTracking();
        var paymentsQuery = db.Payments.AsNoTracking();
        var meetingsQuery = db.Meetings.AsNoTracking();
        var tasksQuery = db.Tasks.AsNoTracking();

        if (!isAdminScope)
        {
            var scopedEmployeeId = employeeId ?? Guid.Empty;
            leadsQuery = leadsQuery.Where(l => l.AssignedEmployeeId == scopedEmployeeId);
            clientsQuery = clientsQuery.Where(c => c.AssignedAccountManagerId == scopedEmployeeId);
            quotationsQuery = quotationsQuery.Where(q => q.AssignedEmployeeId == scopedEmployeeId);
            invoicesQuery = invoicesQuery.Where(i => i.Client.AssignedAccountManagerId == scopedEmployeeId);
            paymentsQuery = paymentsQuery.Where(p => p.Client.AssignedAccountManagerId == scopedEmployeeId);
            meetingsQuery = meetingsQuery.Where(m =>
                m.AssignedEmployeeId == scopedEmployeeId ||
                m.Participants.Any(p => p.EmployeeId == scopedEmployeeId));
            tasksQuery = tasksQuery.Where(t => t.AssignedEmployeeId == scopedEmployeeId);
        }

        var rangedLeads = leadsQuery.Where(l => l.CreatedAt >= startUtc && l.CreatedAt <= endUtc);
        var totalLeads = await rangedLeads.CountAsync(cancellationToken);
        var newLeads = await rangedLeads.CountAsync(l => l.Status == LeadStatus.New, cancellationToken);
        var qualifiedLeads = await rangedLeads.CountAsync(
            l => l.Status == LeadStatus.Interested ||
                 l.Status == LeadStatus.MeetingScheduled ||
                 l.Status == LeadStatus.ProposalSent ||
                 l.Status == LeadStatus.Negotiation,
            cancellationToken);
        var convertedLeads = await rangedLeads.CountAsync(l => l.Status == LeadStatus.Won, cancellationToken);

        var totalClients = await clientsQuery.CountAsync(cancellationToken);
        var activeClients = await clientsQuery.CountAsync(c => c.Status == ClientStatus.Active, cancellationToken);

        var rangedQuotations = quotationsQuery.Where(q => q.QuotationDate >= rangeStart && q.QuotationDate <= rangeEnd);
        var totalQuotations = await rangedQuotations.CountAsync(cancellationToken);
        var pendingQuotations = await rangedQuotations.CountAsync(
            q => q.Status == QuotationStatus.Draft ||
                 q.Status == QuotationStatus.Sent ||
                 q.Status == QuotationStatus.Viewed,
            cancellationToken);
        var acceptedQuotations = await rangedQuotations.CountAsync(q => q.Status == QuotationStatus.Accepted, cancellationToken);

        var rangedInvoices = invoicesQuery.Where(i => i.InvoiceDate >= rangeStart && i.InvoiceDate <= rangeEnd);
        var totalInvoices = await rangedInvoices.CountAsync(cancellationToken);
        var paidInvoices = await rangedInvoices.CountAsync(i => i.Status == InvoiceStatus.Paid, cancellationToken);
        var unpaidInvoices = await rangedInvoices.CountAsync(
            i => i.Status == InvoiceStatus.Issued ||
                 i.Status == InvoiceStatus.PartiallyPaid ||
                 i.Status == InvoiceStatus.Overdue,
            cancellationToken);

        var outstandingPayments = await invoicesQuery
            .Where(i => i.Status == InvoiceStatus.Issued ||
                        i.Status == InvoiceStatus.PartiallyPaid ||
                        i.Status == InvoiceStatus.Overdue)
            .SumAsync(i => (decimal?)i.BalanceDue, cancellationToken) ?? 0m;

        var monthlyRevenue = await paymentsQuery
            .Where(p => p.PaymentDate >= startUtc && p.PaymentDate <= endUtc)
            .SumAsync(p => (decimal?)p.Amount, cancellationToken) ?? 0m;

        var upcomingMeetings = await meetingsQuery
            .Where(m => m.MeetingDate >= today &&
                        (m.Status == MeetingStatus.Scheduled || m.Status == MeetingStatus.Rescheduled))
            .OrderBy(m => m.MeetingDate)
            .ThenBy(m => m.StartTime)
            .Take(6)
            .Select(m => new DashboardMeetingDto(
                m.Id,
                m.Title,
                m.MeetingType.ToString(),
                m.MeetingDate,
                m.StartTime,
                m.EndTime,
                m.Location,
                m.Client != null ? m.Client.BusinessName : (m.Lead != null ? m.Lead.BusinessName : null),
                m.AssignedEmployee.FullName))
            .ToListAsync(cancellationToken);

        var todayStartUtc = today.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var todayEndUtc = today.ToDateTime(TimeOnly.MaxValue, DateTimeKind.Utc);

        var todaysTasks = await tasksQuery
            .Where(t => t.Status != TaskItemStatus.Completed &&
                        t.Status != TaskItemStatus.Cancelled &&
                        (!t.DueDate.HasValue || (t.DueDate.Value >= todayStartUtc && t.DueDate.Value <= todayEndUtc)))
            .OrderByDescending(t => t.Priority)
            .ThenBy(t => t.DueDate)
            .Take(8)
            .Select(t => new DashboardTaskDto(
                t.Id,
                t.Title,
                t.Priority.ToString(),
                t.Status.ToString(),
                t.DueDate,
                t.AssignedEmployee.FullName,
                t.RelatedClient != null ? t.RelatedClient.BusinessName : null))
            .ToListAsync(cancellationToken);

        List<EmployeePerformanceDto> employeePerformance = [];
        if (isAdminScope)
        {
            var activeEmployees = await db.Employees
                .AsNoTracking()
                .Where(e => e.Status == EmployeeStatus.Active)
                .OrderBy(e => e.FullName)
                .Take(25)
                .Select(e => new { e.Id, e.EmployeeCode, e.FullName, e.Designation })
                .ToListAsync(cancellationToken);

            var leadStats = await rangedLeads
                .Where(l => l.AssignedEmployeeId != null)
                .GroupBy(l => l.AssignedEmployeeId!.Value)
                .Select(g => new
                {
                    EmployeeId = g.Key,
                    Assigned = g.Count(),
                    Converted = g.Count(x => x.Status == LeadStatus.Won)
                })
                .ToDictionaryAsync(x => x.EmployeeId, cancellationToken);

            var taskStats = await db.Tasks
                .AsNoTracking()
                .Where(t => t.Status == TaskItemStatus.Completed && t.CompletedAt >= startUtc && t.CompletedAt <= endUtc)
                .GroupBy(t => t.AssignedEmployeeId)
                .Select(g => new { EmployeeId = g.Key, Completed = g.Count() })
                .ToDictionaryAsync(x => x.EmployeeId, cancellationToken);

            var revenueStats = await paymentsQuery
                .Where(p => p.PaymentDate >= startUtc && p.PaymentDate <= endUtc)
                .GroupBy(p => p.RecordedByEmployeeId)
                .Select(g => new { EmployeeId = g.Key, Total = g.Sum(x => x.Amount) })
                .ToDictionaryAsync(x => x.EmployeeId, cancellationToken);

            employeePerformance = activeEmployees
                .Select(e =>
                {
                    leadStats.TryGetValue(e.Id, out var ls);
                    taskStats.TryGetValue(e.Id, out var ts);
                    revenueStats.TryGetValue(e.Id, out var rs);

                    return new EmployeePerformanceDto(
                        e.Id,
                        e.EmployeeCode,
                        e.FullName,
                        e.Designation,
                        ls?.Assigned ?? 0,
                        ls?.Converted ?? 0,
                        ts?.Completed ?? 0,
                        rs?.Total ?? 0m);
                })
                .OrderByDescending(p => p.RevenueCollected)
                .ThenByDescending(p => p.ConvertedLeads)
                .Take(10)
                .ToList();
        }

        // Charts: 6-month trend window ending at rangeEnd month
        var chartAnchorMonth = new DateOnly(rangeEnd.Year, rangeEnd.Month, 1);
        var sixMonthsAgo = chartAnchorMonth.AddMonths(-5);
        var sixMonthsAgoUtc = sixMonthsAgo.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var chartEndUtc = chartAnchorMonth.AddMonths(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        var invoiceTrendRows = await invoicesQuery
            .Where(i => i.Status != InvoiceStatus.Draft &&
                        i.Status != InvoiceStatus.Cancelled &&
                        i.InvoiceDate >= sixMonthsAgo &&
                        i.InvoiceDate <= rangeEnd)
            .Select(i => new { i.InvoiceDate.Year, i.InvoiceDate.Month, i.TotalAmount })
            .ToListAsync(cancellationToken);

        var paymentTrendRows = await paymentsQuery
            .Where(p => p.PaymentDate >= sixMonthsAgoUtc && p.PaymentDate < chartEndUtc)
            .Select(p => new { p.PaymentDate.Year, p.PaymentDate.Month, p.Amount })
            .ToListAsync(cancellationToken);

        var leadTrendRows = await leadsQuery
            .Where(l => l.CreatedAt >= sixMonthsAgoUtc && l.CreatedAt < chartEndUtc)
            .Select(l => new { l.CreatedAt.Year, l.CreatedAt.Month, l.Status })
            .ToListAsync(cancellationToken);

        var quotationTrendRows = await quotationsQuery
            .Where(q => q.QuotationDate >= sixMonthsAgo && q.QuotationDate <= rangeEnd)
            .Select(q => new { q.QuotationDate.Year, q.QuotationDate.Month, q.GrandTotal, q.Status })
            .ToListAsync(cancellationToken);

        var monthlyRevenueSeries = new List<MonthlyRevenuePointDto>(6);
        var leadConversionSeries = new List<LeadConversionPointDto>(6);
        var monthlyQuotationSeries = new List<MonthlyQuotationPointDto>(6);

        for (var i = 0; i < 6; i++)
        {
            var m = sixMonthsAgo.AddMonths(i);
            var label = m.ToString("MMM yy");

            var invoiced = invoiceTrendRows
                .Where(r => r.Year == m.Year && r.Month == m.Month)
                .Sum(r => r.TotalAmount);
            var collected = paymentTrendRows
                .Where(r => r.Year == m.Year && r.Month == m.Month)
                .Sum(r => r.Amount);
            monthlyRevenueSeries.Add(new MonthlyRevenuePointDto(label, invoiced, collected));

            var mLeads = leadTrendRows.Where(r => r.Year == m.Year && r.Month == m.Month).ToList();
            var mTotal = mLeads.Count;
            var mConverted = mLeads.Count(r => r.Status == LeadStatus.Won);
            var rate = mTotal == 0 ? 0m : Math.Round(mConverted * 100m / mTotal, 1);
            leadConversionSeries.Add(new LeadConversionPointDto(label, mTotal, mConverted, rate));

            var mQuots = quotationTrendRows.Where(r => r.Year == m.Year && r.Month == m.Month).ToList();
            monthlyQuotationSeries.Add(new MonthlyQuotationPointDto(
                label,
                mQuots.Count,
                mQuots.Sum(q => q.GrandTotal),
                mQuots.Where(q => q.Status == QuotationStatus.Accepted).Sum(q => q.GrandTotal)));
        }

        var sourceGroups = await rangedLeads
            .GroupBy(l => l.LeadSource.Name)
            .Select(g => new { SourceName = g.Key, Count = g.Count() })
            .OrderByDescending(g => g.Count)
            .ToListAsync(cancellationToken);

        var leadSourcesBreakdown = sourceGroups
            .Select(s => new LeadSourceBreakdownDto(
                s.SourceName,
                s.Count,
                totalLeads == 0 ? 0m : Math.Round(s.Count * 100m / totalLeads, 1)))
            .ToList();

        var pipelineGroups = await leadsQuery
            .GroupBy(l => l.Status)
            .Select(g => new
            {
                Status = g.Key,
                Count = g.Count(),
                EstimatedValue = g.Sum(x => x.EstimatedBudget ?? 0m)
            })
            .ToListAsync(cancellationToken);

        var salesPipeline = Enum.GetValues<LeadStatus>()
            .Select(status =>
            {
                var found = pipelineGroups.FirstOrDefault(g => g.Status == status);
                return new SalesPipelineStageDto(
                    status.ToString(),
                    found?.Count ?? 0,
                    found?.EstimatedValue ?? 0m);
            })
            .ToList();

        var invoiceTotals = await invoicesQuery
            .Where(i => i.Status != InvoiceStatus.Draft && i.Status != InvoiceStatus.Cancelled)
            .GroupBy(i => i.Status)
            .Select(g => new
            {
                Status = g.Key,
                Paid = g.Sum(x => x.AmountPaid),
                Balance = g.Sum(x => x.BalanceDue)
            })
            .ToListAsync(cancellationToken);

        var invoiceCollection = new InvoiceCollectionDto(
            invoiceTotals.Sum(x => x.Paid),
            invoiceTotals.Where(x => x.Status == InvoiceStatus.PartiallyPaid).Sum(x => x.Balance),
            invoiceTotals.Where(x => x.Status == InvoiceStatus.Issued).Sum(x => x.Balance),
            invoiceTotals.Where(x => x.Status == InvoiceStatus.Overdue).Sum(x => x.Balance));

        return new DashboardSummaryDto(
            isAdminScope ? "Admin" : "Personal",
            rangeStart,
            rangeEnd,
            new DashboardKpisDto(
                totalLeads,
                newLeads,
                qualifiedLeads,
                convertedLeads,
                totalClients,
                activeClients,
                totalQuotations,
                pendingQuotations,
                acceptedQuotations,
                totalInvoices,
                paidInvoices,
                unpaidInvoices,
                outstandingPayments,
                monthlyRevenue),
            upcomingMeetings,
            todaysTasks,
            employeePerformance,
            new DashboardChartsDto(
                monthlyRevenueSeries,
                leadConversionSeries,
                leadSourcesBreakdown,
                salesPipeline,
                monthlyQuotationSeries,
                invoiceCollection),
            utcNow);
    }
}
