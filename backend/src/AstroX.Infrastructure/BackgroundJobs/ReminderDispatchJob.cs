using AstroX.Application.Common.Interfaces;
using AstroX.Application.Reminders.Contracts;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace AstroX.Infrastructure.BackgroundJobs;

public sealed class ReminderDispatchJob(
    IServiceScopeFactory scopeFactory,
    IDateTimeProvider dateTimeProvider,
    ILogger<ReminderDispatchJob> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(60);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopeFactory.CreateScope();
                var repo = scope.ServiceProvider.GetRequiredService<IReminderRepository>();
                var dispatched = await repo.DispatchDueRemindersAsync(dateTimeProvider.UtcNow, stoppingToken);
                if (dispatched > 0)
                {
                    logger.LogInformation("Dispatched {Count} due reminders into notifications.", dispatched);
                }
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "ReminderDispatchJob iteration failed.");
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
