using System.Text.Json;
using AstroX.Application.Auth.Contracts;
using AstroX.Application.Common.Interfaces;
using AstroX.Domain.Entities.Operations;
using AstroX.Infrastructure.Persistence;
using Microsoft.Extensions.Logging;

namespace AstroX.Infrastructure.Auditing;

public sealed class AuditLogger(
    AstroXDbContext db,
    ICurrentUserService currentUserService,
    IDateTimeProvider dateTimeProvider,
    ILogger<AuditLogger> logger) : IAuditLogger
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task LogAsync(
        string action,
        string entityType,
        Guid? entityId,
        string summary,
        object? metadata = null,
        Guid? userId = null,
        Guid? employeeId = null,
        CancellationToken cancellationToken = default)
    {
        var now = dateTimeProvider.UtcNow;
        var resolvedUserId = userId ?? currentUserService.UserId;
        var resolvedEmployeeId = employeeId ?? currentUserService.EmployeeId;

        var entry = new ActivityLog
        {
            UserId = resolvedUserId,
            EmployeeId = resolvedEmployeeId,
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            Summary = summary,
            MetadataJson = metadata is null ? null : JsonSerializer.Serialize(metadata, JsonOptions),
            IpAddress = currentUserService.IpAddress,
            UserAgent = currentUserService.UserAgent,
            OccurredAt = now,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = resolvedUserId,
            UpdatedBy = resolvedUserId
        };

        try
        {
            await db.ActivityLogs.AddAsync(entry, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to persist audit log {Action} for {EntityType} ({EntityId})", action, entityType, entityId);
        }
    }
}

public sealed class LoggingPasswordResetDispatcher(
    ILogger<LoggingPasswordResetDispatcher> logger) : IPasswordResetDispatcher
{
    public Task DispatchResetTokenAsync(
        Guid userId,
        string email,
        string rawResetToken,
        DateTime expiresAtUtc,
        CancellationToken cancellationToken)
    {
        // Note: Never log rawResetToken in production logs. Wire an SMTP/Transactional Email provider here.
        logger.LogInformation(
            "Password reset token generated for UserId={UserId}, Email={Email}, ExpiresAtUtc={ExpiresAtUtc}",
            userId,
            email,
            expiresAtUtc);
        return Task.CompletedTask;
    }
}
