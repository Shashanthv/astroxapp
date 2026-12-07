using AstroX.Application.Common.Interfaces;
using AstroX.Application.Invoices.Contracts;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace AstroX.Infrastructure.BackgroundJobs;

public sealed class OverdueInvoiceScannerJob(
    IServiceScopeFactory scopeFactory,
    IDateTimeProvider dateTimeProvider,
    ILogger<OverdueInvoiceScannerJob> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(30);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var repo = scope.ServiceProvider.GetRequiredService<IInvoiceRepository>();
                var now = dateTimeProvider.UtcNow;
                var updatedCount = await repo.MarkOverdueInvoicesAsync(DateOnly.FromDateTime(now), now, stoppingToken);
                if (updatedCount > 0)
                {
                    logger.LogInformation("Marked {Count} invoices as Overdue and queued notifications.", updatedCount);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "OverdueInvoiceScannerJob iteration failed.");
            }

            try
            {
                await timer.WaitForNextTickAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }
}
