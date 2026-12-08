using AstroX.Application.Common.Interfaces;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Api.Controllers;

[Route("api/v1/app-updates")]
public sealed class AppUpdatesController(
    AstroXDbContext db,
    ICurrentUserService currentUserService) : ApiControllerBase
{
    public sealed record PublishAppUpdateRequest(
        int VersionCode,
        string VersionName,
        int MinSupportedVersionCode,
        string ApkDownloadUrl,
        string? ReleaseNotes,
        bool ForceUpdate = true);

    [HttpGet("latest")]
    [AllowAnonymous]
    public async Task<IActionResult> GetLatest(CancellationToken cancellationToken)
    {
        var latest = await db.AppReleases
            .AsNoTracking()
            .Where(x => x.IsActive)
            .OrderByDescending(x => x.VersionCode)
            .ThenByDescending(x => x.CreatedAt)
            .Select(x => new
            {
                x.Id,
                x.VersionCode,
                x.VersionName,
                x.MinSupportedVersionCode,
                x.ApkDownloadUrl,
                x.ReleaseNotes,
                x.ForceUpdate,
                PublishedAtUtc = x.CreatedAt,
            })
            .FirstOrDefaultAsync(cancellationToken);

        return Ok(latest ?? new
        {
            Id = Guid.Empty,
            VersionCode = 1,
            VersionName = "1.0.0",
            MinSupportedVersionCode = 1,
            ApkDownloadUrl = string.Empty,
            ReleaseNotes = (string?)null,
            ForceUpdate = false,
            PublishedAtUtc = DateTime.UtcNow,
        });
    }

    [HttpPost("publish")]
    [Authorize]
    public async Task<IActionResult> Publish(
        [FromBody] PublishAppUpdateRequest request,
        CancellationToken cancellationToken)
    {
        if (!currentUserService.Roles.Contains("Admin", StringComparer.OrdinalIgnoreCase))
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails { Title = "Forbidden", Detail = "Only administrators can publish app updates." });

        if (request.VersionCode < 1 || string.IsNullOrWhiteSpace(request.VersionName) || string.IsNullOrWhiteSpace(request.ApkDownloadUrl))
            return BadRequest(new ProblemDetails { Title = "Validation Failed", Detail = "VersionCode, VersionName, and ApkDownloadUrl are required." });

        var existingActive = await db.AppReleases.Where(x => x.IsActive).ToListAsync(cancellationToken);
        foreach (var prev in existingActive)
            prev.IsActive = false;

        var release = new AppRelease
        {
            VersionCode = request.VersionCode,
            VersionName = request.VersionName.Trim(),
            MinSupportedVersionCode = Math.Max(1, request.MinSupportedVersionCode),
            ApkDownloadUrl = request.ApkDownloadUrl.Trim(),
            ReleaseNotes = string.IsNullOrWhiteSpace(request.ReleaseNotes) ? null : request.ReleaseNotes.Trim(),
            ForceUpdate = request.ForceUpdate,
            IsActive = true,
        };

        db.AppReleases.Add(release);

        // Broadcast in-app notification to all active users
        var activeUserIds = await db.Users
            .AsNoTracking()
            .Where(u => u.AccountStatus == AccountStatus.Active)
            .Select(u => u.Id)
            .ToListAsync(cancellationToken);

        foreach (var uid in activeUserIds)
        {
            db.Notifications.Add(new Notification
            {
                RecipientUserId = uid,
                Type = NotificationType.AdminAnnouncement,
                Title = $"App Update v{release.VersionName} Available",
                Message = release.ForceUpdate
                    ? $"A mandatory app update (v{release.VersionName}) is required. Open the app to install."
                    : $"AstroX v{release.VersionName} is ready to install.",
                RelatedEntityType = "AppRelease",
                RelatedEntityId = release.Id,
            });
        }

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new
        {
            release.Id,
            release.VersionCode,
            release.VersionName,
            release.MinSupportedVersionCode,
            release.ApkDownloadUrl,
            release.ReleaseNotes,
            release.ForceUpdate,
            NotifiedUsers = activeUserIds.Count,
        });
    }
}
