using AstroX.Application.Auth.Contracts;
using AstroX.Application.Auth.Services;
using AstroX.Application.Clients.Contracts;
using AstroX.Application.Clients.Services;
using AstroX.Application.Dashboard.Contracts;
using AstroX.Application.Dashboard.Services;
using AstroX.Application.Documents.Contracts;
using AstroX.Application.Documents.Services;
using AstroX.Application.Employees.Contracts;
using AstroX.Application.Employees.Services;
using AstroX.Application.Invoices.Contracts;
using AstroX.Application.Invoices.Services;
using AstroX.Application.Leads.Contracts;
using AstroX.Application.Leads.Services;
using AstroX.Application.Meetings.Contracts;
using AstroX.Application.Meetings.Services;
using AstroX.Application.Notifications.Contracts;
using AstroX.Application.Notifications.Services;
using AstroX.Application.Quotations.Contracts;
using AstroX.Application.Quotations.Services;
using AstroX.Application.Rbac.Contracts;
using AstroX.Application.Rbac.Services;
using AstroX.Application.Reminders.Contracts;
using AstroX.Application.Reminders.Services;
using AstroX.Application.Reports.Contracts;
using AstroX.Application.Reports.Services;
using AstroX.Application.Services.Contracts;
using AstroX.Application.Services.Services;
using AstroX.Application.Tasks.Contracts;
using AstroX.Application.Tasks.Services;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace AstroX.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IRbacService, RbacService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IEmployeeService, EmployeeService>();
        services.AddScoped<ILeadService, LeadService>();
        services.AddScoped<IClientService, ClientService>();
        services.AddScoped<IServiceCatalogueService, ServiceCatalogueService>();
        services.AddScoped<IQuotationService, QuotationService>();
        services.AddScoped<IInvoiceService, InvoiceService>();
        services.AddScoped<IMeetingService, MeetingService>();
        services.AddScoped<IReminderService, ReminderService>();
        services.AddScoped<ITaskService, TaskService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<IDocumentService, DocumentService>();
        services.AddScoped<IReportService, ReportService>();
        return services;
    }
}
