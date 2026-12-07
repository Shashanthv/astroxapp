using AstroX.Application.Auth.Contracts;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Common.Options;
using AstroX.Application.Clients.Contracts;
using AstroX.Application.Dashboard.Contracts;
using AstroX.Application.Documents.Contracts;
using AstroX.Application.Employees.Contracts;
using AstroX.Application.Invoices.Contracts;
using AstroX.Application.Leads.Contracts;
using AstroX.Application.Meetings.Contracts;
using AstroX.Application.Notifications.Contracts;
using AstroX.Application.Quotations.Contracts;
using AstroX.Application.Reminders.Contracts;
using AstroX.Application.Reports.Contracts;
using AstroX.Application.Services.Contracts;
using AstroX.Application.Tasks.Contracts;
using AstroX.Infrastructure.Auditing;
using AstroX.Infrastructure.BackgroundJobs;
using AstroX.Infrastructure.Caching;
using AstroX.Infrastructure.Pdf;
using AstroX.Infrastructure.Persistence;
using AstroX.Infrastructure.Persistence.Repositories;
using AstroX.Infrastructure.Persistence.Seed;
using AstroX.Infrastructure.Security;
using AstroX.Infrastructure.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using StackExchange.Redis;

namespace AstroX.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.Configure<JwtOptions>(configuration.GetSection(JwtOptions.SectionName));
        services.Configure<GoogleAuthOptions>(configuration.GetSection(GoogleAuthOptions.SectionName));
        services.Configure<GoogleDriveOptions>(configuration.GetSection(GoogleDriveOptions.SectionName));
        services.Configure<BootstrapAdminOptions>(configuration.GetSection(BootstrapAdminOptions.SectionName));

        var rawPgConnection = configuration.GetConnectionString("PostgreSQL")
            ?? throw new InvalidOperationException("ConnectionStrings:PostgreSQL must be configured.");
        var pgConnection = NormalizePostgresConnectionString(rawPgConnection);

        services.AddDbContext<AstroXDbContext>(options =>
            options.UseNpgsql(pgConnection, npgsql =>
            {
                npgsql.MigrationsAssembly(typeof(AstroXDbContext).Assembly.FullName);
                npgsql.EnableRetryOnFailure(maxRetryCount: 3);
                npgsql.UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery);
            }));

        services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<AstroXDbContext>());

        var redisConnection = configuration.GetConnectionString("Redis") ?? "localhost:6379,abortConnect=false";
        services.AddSingleton<IConnectionMultiplexer>(_ =>
        {
            var options = ParseRedisOptions(redisConnection);
            options.AbortOnConnectFail = false;
            return ConnectionMultiplexer.Connect(options);
        });

        services.AddSingleton<IRedisCacheService, RedisCacheService>();
        services.AddSingleton<IDateTimeProvider, SystemDateTimeProvider>();
        services.AddSingleton<IPasswordHasher, BcryptPasswordHasher>();
        services.AddSingleton<ITokenSecurityService, TokenSecurityService>();
        services.AddSingleton<IJwtTokenService, JwtTokenService>();
        services.AddScoped<IGoogleAuthValidator, GoogleAuthValidator>();

        services.AddScoped<IAuthRepository, AuthRepository>();
        services.AddScoped<IRbacRepository, RbacRepository>();
        services.AddScoped<IDashboardRepository, DashboardRepository>();
        services.AddScoped<IEmployeeRepository, EmployeeRepository>();
        services.AddScoped<ILeadRepository, LeadRepository>();
        services.AddScoped<IClientRepository, ClientRepository>();
        services.AddScoped<IServiceCatalogueRepository, ServiceCatalogueRepository>();
        services.AddScoped<IQuotationRepository, QuotationRepository>();
        services.AddScoped<IQuotationPdfGenerator, QuotationPdfGenerator>();
        services.AddScoped<IInvoiceRepository, InvoiceRepository>();
        services.AddScoped<IInvoicePdfGenerator, InvoicePdfGenerator>();
        services.AddScoped<IMeetingRepository, MeetingRepository>();
        services.AddScoped<IReminderRepository, ReminderRepository>();
        services.AddScoped<ITaskRepository, TaskRepository>();
        services.AddScoped<INotificationRepository, NotificationRepository>();
        services.AddScoped<IDocumentRepository, DocumentRepository>();
        services.AddScoped<IGoogleDriveClient, GoogleDriveClient>();
        services.AddScoped<IReportRepository, ReportRepository>();
        services.AddScoped<IReportExporter, ReportExporter>();
        services.AddHostedService<OverdueInvoiceScannerJob>();
        services.AddHostedService<ReminderDispatchJob>();
        services.AddScoped<IPermissionCacheService, PermissionCacheService>();
        services.AddScoped<IAuditLogger, AuditLogger>();
        services.AddScoped<IPasswordResetDispatcher, LoggingPasswordResetDispatcher>();
        services.AddScoped<DatabaseSeeder>();

        return services;
    }

    private static string NormalizePostgresConnectionString(string raw)
    {
        if (!raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return raw;
        }

        var uri = new Uri(raw);
        var userInfo = uri.UserInfo.Split(':', 2);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = uri.AbsolutePath.TrimStart('/'),
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
            SslMode = SslMode.Require
        };

        return builder.ConnectionString;
    }

    private static ConfigurationOptions ParseRedisOptions(string raw)
    {
        if (!raw.StartsWith("redis://", StringComparison.OrdinalIgnoreCase) &&
            !raw.StartsWith("rediss://", StringComparison.OrdinalIgnoreCase))
        {
            return ConfigurationOptions.Parse(raw);
        }

        var uri = new Uri(raw);
        var useSsl = uri.Scheme.Equals("rediss", StringComparison.OrdinalIgnoreCase);
        var userInfo = uri.UserInfo.Split(':', 2);
        var options = new ConfigurationOptions
        {
            EndPoints = { { uri.Host, uri.Port > 0 ? uri.Port : 6379 } },
            Ssl = useSsl,
            AbortOnConnectFail = false
        };
        if (userInfo.Length == 2)
        {
            if (!string.IsNullOrEmpty(userInfo[0]))
                options.User = Uri.UnescapeDataString(userInfo[0]);
            options.Password = Uri.UnescapeDataString(userInfo[1]);
        }
        else if (userInfo.Length == 1 && !string.IsNullOrEmpty(userInfo[0]))
        {
            options.Password = Uri.UnescapeDataString(userInfo[0]);
        }
        return options;
    }
}
