using System.Globalization;
using AstroX.Application.Reports.Contracts;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class ReportRepository(AstroXDbContext dbContext) : IReportRepository
{
    public async Task<ReportResponseDto> BuildReportAsync(
        BusinessReportType reportType,
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var fromUtc = DateTime.SpecifyKind(fromDate.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
        var toUtcExclusive = DateTime.SpecifyKind(toDate.AddDays(1).ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);

        return reportType switch
        {
            BusinessReportType.LeadReport => await BuildLeadReportAsync(fromDate, toDate, fromUtc, toUtcExclusive, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.LeadConversion => await BuildLeadConversionAsync(fromDate, toDate, fromUtc, toUtcExclusive, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.ClientAcquisition => await BuildClientAcquisitionAsync(fromDate, toDate, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.QuotationReport => await BuildQuotationReportAsync(fromDate, toDate, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.InvoiceReport => await BuildInvoiceReportAsync(fromDate, toDate, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.PaymentCollection => await BuildPaymentCollectionAsync(fromDate, toDate, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.PendingPayments => await BuildPendingPaymentsAsync(fromDate, toDate, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.RevenueSummary => await BuildRevenueSummaryAsync(fromDate, toDate, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.ServiceRevenue => await BuildServiceRevenueAsync(fromDate, toDate, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.EmployeePerformance => await BuildEmployeePerformanceAsync(fromDate, toDate, fromUtc, toUtcExclusive, employeeId, generatedAtUtc, cancellationToken),
            BusinessReportType.TaskCompletion => await BuildTaskCompletionAsync(fromDate, toDate, fromUtc, toUtcExclusive, employeeId, generatedAtUtc, cancellationToken),
            _ => throw new ArgumentOutOfRangeException(nameof(reportType))
        };
    }

    private async Task<ReportResponseDto> BuildLeadReportAsync(
        DateOnly fromDate,
        DateOnly toDate,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var leads = dbContext.Leads.AsNoTracking()
            .Where(l => l.CreatedAt >= fromUtc && l.CreatedAt < toUtcExclusive);

        if (employeeId.HasValue)
            leads = leads.Where(l => l.AssignedEmployeeId == employeeId.Value);

        var items = await leads
            .OrderByDescending(l => l.CreatedAt)
            .Select(l => new
            {
                l.BusinessName,
                l.ContactPerson,
                l.PhoneNumber,
                Source = l.LeadSource.Name,
                Status = l.Status.ToString(),
                Priority = l.Priority.ToString(),
                l.EstimatedBudget,
                Assignee = l.AssignedEmployee != null ? l.AssignedEmployee.FullName : "Unassigned",
                l.CreatedAt
            })
            .ToListAsync(cancellationToken);

        var totalBudget = items.Sum(x => x.EstimatedBudget ?? 0m);
        var wonCount = items.Count(x => x.Status == LeadStatus.Won.ToString());

        return new ReportResponseDto(
            nameof(BusinessReportType.LeadReport),
            "Lead Acquisition & Pipeline Report",
            "Detailed breakdown of captured leads, sources, priorities, and estimated budgets.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Total Leads", items.Count.ToString(CultureInfo.InvariantCulture)),
                new("Won Leads", wonCount.ToString(CultureInfo.InvariantCulture)),
                new("Pipeline Value", FormatInr(totalBudget))
            ],
            ["Business", "Contact", "Source", "Status", "Priority", "Est. Budget", "Assignee", "Created"],
            items.Select(x => (IReadOnlyList<string>)
            [
                x.BusinessName,
                x.ContactPerson,
                x.Source,
                x.Status,
                x.Priority,
                FormatInr(x.EstimatedBudget ?? 0m),
                x.Assignee,
                x.CreatedAt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildLeadConversionAsync(
        DateOnly fromDate,
        DateOnly toDate,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var leads = dbContext.Leads.AsNoTracking()
            .Where(l => l.CreatedAt >= fromUtc && l.CreatedAt < toUtcExclusive);

        if (employeeId.HasValue)
            leads = leads.Where(l => l.AssignedEmployeeId == employeeId.Value);

        var raw = await leads
            .Select(l => new
            {
                SourceName = l.LeadSource.Name,
                l.Status,
                l.EstimatedBudget
            })
            .ToListAsync(cancellationToken);

        var grouped = raw
            .GroupBy(x => x.SourceName)
            .Select(g =>
            {
                var total = g.Count();
                var qualified = g.Count(x => x.Status is LeadStatus.Interested or LeadStatus.MeetingScheduled or LeadStatus.ProposalSent or LeadStatus.Negotiation or LeadStatus.Won);
                var won = g.Count(x => x.Status == LeadStatus.Won);
                var lost = g.Count(x => x.Status == LeadStatus.Lost);
                var rate = total == 0 ? 0m : Math.Round(won * 100m / total, 1);
                var wonValue = g.Where(x => x.Status == LeadStatus.Won).Sum(x => x.EstimatedBudget ?? 0m);
                return new { Source = g.Key, total, qualified, won, lost, rate, wonValue };
            })
            .OrderByDescending(x => x.won)
            .ThenByDescending(x => x.total)
            .ToList();

        var totalLeads = raw.Count;
        var totalWon = raw.Count(x => x.Status == LeadStatus.Won);
        var overallRate = totalLeads == 0 ? 0m : Math.Round(totalWon * 100m / totalLeads, 1);

        return new ReportResponseDto(
            nameof(BusinessReportType.LeadConversion),
            "Lead Conversion Funnel Report",
            "Source-by-source qualification, win/loss ratios, and conversion rates.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Total Leads", totalLeads.ToString(CultureInfo.InvariantCulture)),
                new("Converted (Won)", totalWon.ToString(CultureInfo.InvariantCulture)),
                new("Conversion Rate", $"{overallRate:0.0}%")
            ],
            ["Lead Source", "Total Leads", "Qualified+", "Won", "Lost", "Win Rate", "Won Est. Budget"],
            grouped.Select(x => (IReadOnlyList<string>)
            [
                x.Source,
                x.total.ToString(CultureInfo.InvariantCulture),
                x.qualified.ToString(CultureInfo.InvariantCulture),
                x.won.ToString(CultureInfo.InvariantCulture),
                x.lost.ToString(CultureInfo.InvariantCulture),
                $"{x.rate:0.0}%",
                FormatInr(x.wonValue)
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildClientAcquisitionAsync(
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var clients = dbContext.Clients.AsNoTracking()
            .Where(c => c.ClientSince >= fromDate && c.ClientSince <= toDate);

        if (employeeId.HasValue)
            clients = clients.Where(c => c.AssignedAccountManagerId == employeeId.Value);

        var items = await clients
            .OrderByDescending(c => c.ClientSince)
            .Select(c => new
            {
                c.ClientCode,
                c.BusinessName,
                c.ContactPerson,
                c.Industry,
                Status = c.Status.ToString(),
                c.GstNumber,
                AccountManager = c.AssignedAccountManager != null ? c.AssignedAccountManager.FullName : "Unassigned",
                c.ClientSince
            })
            .ToListAsync(cancellationToken);

        return new ReportResponseDto(
            nameof(BusinessReportType.ClientAcquisition),
            "Client Acquisition & CRM Report",
            "New clients onboarded, account ownership, industry breakdown, and GST status.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Total Onboarded", items.Count.ToString(CultureInfo.InvariantCulture)),
                new("Active Clients", items.Count(x => x.Status == ClientStatus.Active.ToString()).ToString(CultureInfo.InvariantCulture)),
                new("GST Registered", items.Count(x => !string.IsNullOrWhiteSpace(x.GstNumber)).ToString(CultureInfo.InvariantCulture))
            ],
            ["Client ID", "Business", "Contact", "Industry", "Status", "GSTIN", "Account Manager", "Client Since"],
            items.Select(x => (IReadOnlyList<string>)
            [
                x.ClientCode,
                x.BusinessName,
                x.ContactPerson,
                x.Industry ?? "-",
                x.Status,
                x.GstNumber ?? "-",
                x.AccountManager,
                x.ClientSince.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildQuotationReportAsync(
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var quotes = dbContext.Quotations.AsNoTracking()
            .Where(q => q.QuotationDate >= fromDate && q.QuotationDate <= toDate);

        if (employeeId.HasValue)
            quotes = quotes.Where(q => q.AssignedEmployeeId == employeeId.Value);

        var items = await quotes
            .OrderByDescending(q => q.QuotationDate)
            .Select(q => new
            {
                q.QuotationNumber,
                q.QuotationDate,
                q.ExpiryDate,
                q.ClientNameSnapshot,
                Status = q.Status.ToString(),
                q.Subtotal,
                q.TaxTotal,
                q.GrandTotal,
                Owner = q.AssignedEmployee != null ? q.AssignedEmployee.FullName : "-"
            })
            .ToListAsync(cancellationToken);

        var totalValue = items.Sum(x => x.GrandTotal);
        var acceptedValue = items.Where(x => x.Status == QuotationStatus.Accepted.ToString()).Sum(x => x.GrandTotal);

        return new ReportResponseDto(
            nameof(BusinessReportType.QuotationReport),
            "Quotation Pipeline Report",
            "Quotations issued, acceptance outcomes, tax breakdown, and quoted value.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Quotations", items.Count.ToString(CultureInfo.InvariantCulture)),
                new("Total Quoted", FormatInr(totalValue)),
                new("Accepted Value", FormatInr(acceptedValue))
            ],
            ["Quote #", "Date", "Expiry", "Client", "Status", "Subtotal", "GST", "Grand Total", "Owner"],
            items.Select(x => (IReadOnlyList<string>)
            [
                x.QuotationNumber,
                x.QuotationDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                x.ExpiryDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                x.ClientNameSnapshot,
                x.Status,
                FormatInr(x.Subtotal),
                FormatInr(x.TaxTotal),
                FormatInr(x.GrandTotal),
                x.Owner
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildInvoiceReportAsync(
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var invoices = dbContext.Invoices.AsNoTracking()
            .Where(i => i.InvoiceDate >= fromDate && i.InvoiceDate <= toDate);

        if (employeeId.HasValue)
            invoices = invoices.Where(i => i.Client.AssignedAccountManagerId == employeeId.Value);

        var items = await invoices
            .OrderByDescending(i => i.InvoiceDate)
            .Select(i => new
            {
                i.InvoiceNumber,
                i.InvoiceDate,
                i.DueDate,
                i.ClientNameSnapshot,
                Status = i.Status.ToString(),
                i.TaxableAmount,
                GstTotal = i.CgstTotal + i.SgstTotal + i.IgstTotal,
                i.TotalAmount,
                i.AmountPaid,
                i.BalanceDue
            })
            .ToListAsync(cancellationToken);

        var nonCancelled = items.Where(x => x.Status != InvoiceStatus.Cancelled.ToString()).ToList();

        return new ReportResponseDto(
            nameof(BusinessReportType.InvoiceReport),
            "GST Invoice & Billing Report",
            "Issued tax invoices with taxable base, GST totals, collections, and balances.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Invoices", items.Count.ToString(CultureInfo.InvariantCulture)),
                new("Total Billed", FormatInr(nonCancelled.Sum(x => x.TotalAmount))),
                new("GST Total", FormatInr(nonCancelled.Sum(x => x.GstTotal)))
            ],
            ["Invoice #", "Date", "Due", "Client", "Status", "Taxable", "GST", "Total", "Paid", "Balance"],
            items.Select(x => (IReadOnlyList<string>)
            [
                x.InvoiceNumber,
                x.InvoiceDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                x.DueDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                x.ClientNameSnapshot,
                x.Status,
                FormatInr(x.TaxableAmount),
                FormatInr(x.GstTotal),
                FormatInr(x.TotalAmount),
                FormatInr(x.AmountPaid),
                FormatInr(x.BalanceDue)
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildPaymentCollectionAsync(
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var fromUtc = DateTime.SpecifyKind(fromDate.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
        var toUtcExclusive = DateTime.SpecifyKind(toDate.AddDays(1).ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);

        var payments = dbContext.Payments.AsNoTracking()
            .Where(p => p.PaymentDate >= fromUtc && p.PaymentDate < toUtcExclusive);

        if (employeeId.HasValue)
            payments = payments.Where(p => p.Invoice.Client.AssignedAccountManagerId == employeeId.Value);

        var items = await payments
            .OrderByDescending(p => p.PaymentDate)
            .Select(p => new
            {
                p.PaymentDate,
                p.Invoice.InvoiceNumber,
                p.Invoice.ClientNameSnapshot,
                p.Amount,
                Method = p.PaymentMethod.ToString(),
                ReferenceNumber = p.TransactionId ?? p.PaymentReference,
                RecordedBy = p.RecordedByEmployee.FullName
            })
            .ToListAsync(cancellationToken);

        return new ReportResponseDto(
            nameof(BusinessReportType.PaymentCollection),
            "Payment Collection Report",
            "Cashflow received against invoices across UPI, bank transfer, card, and cheque.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Transactions", items.Count.ToString(CultureInfo.InvariantCulture)),
                new("Total Collected", FormatInr(items.Sum(x => x.Amount)))
            ],
            ["Date", "Invoice #", "Client", "Method", "Reference", "Amount", "Recorded By"],
            items.Select(x => (IReadOnlyList<string>)
            [
                x.PaymentDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                x.InvoiceNumber,
                x.ClientNameSnapshot,
                x.Method,
                x.ReferenceNumber ?? "-",
                FormatInr(x.Amount),
                x.RecordedBy
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildPendingPaymentsAsync(
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var pending = dbContext.Invoices.AsNoTracking()
            .Where(i => i.BalanceDue > 0m &&
                        (i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid || i.Status == InvoiceStatus.Overdue));

        if (employeeId.HasValue)
            pending = pending.Where(i => i.Client.AssignedAccountManagerId == employeeId.Value);

        var today = DateOnly.FromDateTime(generatedAtUtc);
        var items = await pending
            .OrderBy(i => i.DueDate)
            .ThenByDescending(i => i.BalanceDue)
            .Select(i => new
            {
                i.InvoiceNumber,
                i.ClientNameSnapshot,
                i.InvoiceDate,
                i.DueDate,
                Status = i.Status.ToString(),
                i.TotalAmount,
                i.AmountPaid,
                i.BalanceDue
            })
            .ToListAsync(cancellationToken);

        var overdueAmount = items.Where(x => x.DueDate < today).Sum(x => x.BalanceDue);

        return new ReportResponseDto(
            nameof(BusinessReportType.PendingPayments),
            "Outstanding & Overdue Receivables",
            "Unpaid and partially paid invoices prioritized by due date and aging.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Open Invoices", items.Count.ToString(CultureInfo.InvariantCulture)),
                new("Total Receivable", FormatInr(items.Sum(x => x.BalanceDue))),
                new("Overdue Amount", FormatInr(overdueAmount))
            ],
            ["Invoice #", "Client", "Due Date", "Days Overdue", "Status", "Total", "Balance Due"],
            items.Select(x =>
            {
                var daysOverdue = Math.Max(0, today.DayNumber - x.DueDate.DayNumber);
                return (IReadOnlyList<string>)
                [
                    x.InvoiceNumber,
                    x.ClientNameSnapshot,
                    x.DueDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    daysOverdue.ToString(CultureInfo.InvariantCulture),
                    x.Status,
                    FormatInr(x.TotalAmount),
                    FormatInr(x.BalanceDue)
                ];
            }).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildRevenueSummaryAsync(
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var invoicesQuery = dbContext.Invoices.AsNoTracking()
            .Where(i => i.InvoiceDate >= fromDate && i.InvoiceDate <= toDate &&
                        i.Status != InvoiceStatus.Draft && i.Status != InvoiceStatus.Cancelled);

        if (employeeId.HasValue)
            invoicesQuery = invoicesQuery.Where(i => i.Client.AssignedAccountManagerId == employeeId.Value);

        var rawInvoices = await invoicesQuery
            .Select(i => new
            {
                i.InvoiceDate.Year,
                i.InvoiceDate.Month,
                i.TotalAmount,
                i.AmountPaid,
                i.BalanceDue,
                Tax = i.CgstTotal + i.SgstTotal + i.IgstTotal
            })
            .ToListAsync(cancellationToken);

        var monthly = rawInvoices
            .GroupBy(x => new { x.Year, x.Month })
            .OrderBy(g => g.Key.Year).ThenBy(g => g.Key.Month)
            .Select(g => new
            {
                Period = $"{g.Key.Year}-{g.Key.Month:00}",
                Count = g.Count(),
                Invoiced = g.Sum(x => x.TotalAmount),
                Tax = g.Sum(x => x.Tax),
                Collected = g.Sum(x => x.AmountPaid),
                Outstanding = g.Sum(x => x.BalanceDue)
            })
            .ToList();

        return new ReportResponseDto(
            nameof(BusinessReportType.RevenueSummary),
            "Monthly Revenue & Collection Summary",
            "Month-over-month invoiced revenue, GST collected, realizations, and receivables.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Invoiced Revenue", FormatInr(monthly.Sum(x => x.Invoiced))),
                new("Collected Cash", FormatInr(monthly.Sum(x => x.Collected))),
                new("Outstanding", FormatInr(monthly.Sum(x => x.Outstanding)))
            ],
            ["Month", "Invoices", "Invoiced Total", "GST Included", "Collected", "Outstanding"],
            monthly.Select(x => (IReadOnlyList<string>)
            [
                x.Period,
                x.Count.ToString(CultureInfo.InvariantCulture),
                FormatInr(x.Invoiced),
                FormatInr(x.Tax),
                FormatInr(x.Collected),
                FormatInr(x.Outstanding)
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildServiceRevenueAsync(
        DateOnly fromDate,
        DateOnly toDate,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var itemsQuery = dbContext.InvoiceItems.AsNoTracking()
            .Where(ii => ii.Invoice.InvoiceDate >= fromDate && ii.Invoice.InvoiceDate <= toDate &&
                         ii.Invoice.Status != InvoiceStatus.Draft && ii.Invoice.Status != InvoiceStatus.Cancelled);

        if (employeeId.HasValue)
            itemsQuery = itemsQuery.Where(ii => ii.Invoice.Client.AssignedAccountManagerId == employeeId.Value);

        var raw = await itemsQuery
            .Select(ii => new
            {
                ii.ItemName,
                ii.Quantity,
                ii.TaxableAmount,
                ii.LineTotal
            })
            .ToListAsync(cancellationToken);

        var grouped = raw
            .GroupBy(x => x.ItemName)
            .Select(g => new
            {
                ServiceName = g.Key,
                Lines = g.Count(),
                Qty = g.Sum(x => x.Quantity),
                Taxable = g.Sum(x => x.TaxableAmount),
                Total = g.Sum(x => x.LineTotal)
            })
            .OrderByDescending(x => x.Total)
            .ToList();

        return new ReportResponseDto(
            nameof(BusinessReportType.ServiceRevenue),
            "Service-Wise Revenue Report",
            "Revenue contribution grouped by digital marketing & software service line items.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Services Billed", grouped.Count.ToString(CultureInfo.InvariantCulture)),
                new("Total Revenue", FormatInr(grouped.Sum(x => x.Total)))
            ],
            ["Service / Line Item", "Invoices", "Total Qty", "Taxable Revenue", "Gross Revenue"],
            grouped.Select(x => (IReadOnlyList<string>)
            [
                x.ServiceName,
                x.Lines.ToString(CultureInfo.InvariantCulture),
                x.Qty.ToString("0.##", CultureInfo.InvariantCulture),
                FormatInr(x.Taxable),
                FormatInr(x.Total)
            ]).ToList(),
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildEmployeePerformanceAsync(
        DateOnly fromDate,
        DateOnly toDate,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var employeesQuery = dbContext.Employees.AsNoTracking()
            .Where(e => e.Status == EmployeeStatus.Active);

        if (employeeId.HasValue)
            employeesQuery = employeesQuery.Where(e => e.Id == employeeId.Value);

        var employees = await employeesQuery
            .OrderBy(e => e.FullName)
            .Select(e => new { e.Id, e.EmployeeCode, e.FullName, e.Designation })
            .ToListAsync(cancellationToken);

        var leadsByEmp = await dbContext.Leads.AsNoTracking()
            .Where(l => l.AssignedEmployeeId.HasValue && l.CreatedAt >= fromUtc && l.CreatedAt < toUtcExclusive)
            .GroupBy(l => l.AssignedEmployeeId!.Value)
            .Select(g => new
            {
                EmpId = g.Key,
                Assigned = g.Count(),
                Won = g.Count(x => x.Status == LeadStatus.Won)
            })
            .ToDictionaryAsync(x => x.EmpId, cancellationToken);

        var tasksByEmp = await dbContext.Tasks.AsNoTracking()
            .Where(t => t.CreatedAt >= fromUtc && t.CreatedAt < toUtcExclusive)
            .GroupBy(t => t.AssignedEmployeeId)
            .Select(g => new
            {
                EmpId = g.Key,
                Completed = g.Count(x => x.Status == TaskItemStatus.Completed)
            })
            .ToDictionaryAsync(x => x.EmpId, cancellationToken);

        var revenueByEmp = await dbContext.Payments.AsNoTracking()
            .Where(p => p.PaymentDate >= fromUtc && p.PaymentDate < toUtcExclusive && p.Invoice.Client.AssignedAccountManagerId.HasValue)
            .GroupBy(p => p.Invoice.Client.AssignedAccountManagerId!.Value)
            .Select(g => new
            {
                EmpId = g.Key,
                Collected = g.Sum(x => x.Amount)
            })
            .ToDictionaryAsync(x => x.EmpId, cancellationToken);

        var rows = employees.Select(e =>
        {
            leadsByEmp.TryGetValue(e.Id, out var ld);
            tasksByEmp.TryGetValue(e.Id, out var tk);
            revenueByEmp.TryGetValue(e.Id, out var rv);
            var conv = ld is null || ld.Assigned == 0 ? 0m : Math.Round(ld.Won * 100m / ld.Assigned, 1);
            return (IReadOnlyList<string>)
            [
                $"{e.FullName} ({e.EmployeeCode})",
                e.Designation,
                (ld?.Assigned ?? 0).ToString(CultureInfo.InvariantCulture),
                (ld?.Won ?? 0).ToString(CultureInfo.InvariantCulture),
                $"{conv:0.0}%",
                (tk?.Completed ?? 0).ToString(CultureInfo.InvariantCulture),
                FormatInr(rv?.Collected ?? 0m)
            ];
        }).ToList();

        return new ReportResponseDto(
            nameof(BusinessReportType.EmployeePerformance),
            "Employee Performance Scorecard",
            "Per-employee lead conversion, task completion, and client payment realizations.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Active Staff", employees.Count.ToString(CultureInfo.InvariantCulture)),
                new("Total Won Leads", leadsByEmp.Values.Sum(x => x.Won).ToString(CultureInfo.InvariantCulture)),
                new("Collected Revenue", FormatInr(revenueByEmp.Values.Sum(x => x.Collected)))
            ],
            ["Employee", "Designation", "Leads", "Won", "Conv %", "Tasks Done", "Revenue Collected"],
            rows,
            generatedAtUtc);
    }

    private async Task<ReportResponseDto> BuildTaskCompletionAsync(
        DateOnly fromDate,
        DateOnly toDate,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        Guid? employeeId,
        DateTime generatedAtUtc,
        CancellationToken cancellationToken)
    {
        var tasksQuery = dbContext.Tasks.AsNoTracking()
            .Where(t => t.CreatedAt >= fromUtc && t.CreatedAt < toUtcExclusive);

        if (employeeId.HasValue)
            tasksQuery = tasksQuery.Where(t => t.AssignedEmployeeId == employeeId.Value);

        var items = await tasksQuery
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new
            {
                t.Title,
                Assignee = t.AssignedEmployee.FullName,
                Priority = t.Priority.ToString(),
                Status = t.Status.ToString(),
                t.DueDate,
                t.CompletedAt
            })
            .ToListAsync(cancellationToken);

        var completedCount = items.Count(x => x.Status == TaskItemStatus.Completed.ToString());
        var overdueCount = items.Count(x =>
            x.DueDate.HasValue && x.DueDate.Value < generatedAtUtc &&
            x.Status != TaskItemStatus.Completed.ToString() &&
            x.Status != TaskItemStatus.Cancelled.ToString());

        return new ReportResponseDto(
            nameof(BusinessReportType.TaskCompletion),
            "Internal Task Completion Report",
            "Task throughput, overdue rate, priority distribution, and assignee delivery.",
            fromDate,
            toDate,
            employeeId,
            [
                new("Total Tasks", items.Count.ToString(CultureInfo.InvariantCulture)),
                new("Completed", completedCount.ToString(CultureInfo.InvariantCulture)),
                new("Overdue", overdueCount.ToString(CultureInfo.InvariantCulture))
            ],
            ["Task", "Assignee", "Priority", "Status", "Due Date", "Completed On"],
            items.Select(x => (IReadOnlyList<string>)
            [
                x.Title,
                x.Assignee,
                x.Priority,
                x.Status,
                x.DueDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "-",
                x.CompletedAt?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "-"
            ]).ToList(),
            generatedAtUtc);
    }

    private static string FormatInr(decimal amount) =>
        string.Format(CultureInfo.InvariantCulture, "INR {0:N2}", amount);
}
