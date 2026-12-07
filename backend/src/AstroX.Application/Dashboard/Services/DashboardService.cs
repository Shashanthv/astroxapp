using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Dashboard.Contracts;
using AstroX.Domain.Security;

namespace AstroX.Application.Dashboard.Services;

public sealed class DashboardService(
    IDashboardRepository dashboardRepository,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider) : IDashboardService
{
    public async Task<Result<DashboardSummaryDto>> GetSummaryAsync(
        DashboardQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<DashboardSummaryDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var permissions = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var hasAdminView = permissions.Contains(PermissionCodes.DashboardViewAdmin);
        var hasPersonalView = permissions.Contains(PermissionCodes.DashboardViewPersonal);

        if (!hasAdminView && !hasPersonalView)
        {
            return Result<DashboardSummaryDto>.Failure(
                "dashboard.forbidden",
                "You do not have permission to access dashboard metrics.",
                403);
        }

        var utcNow = dateTimeProvider.UtcNow;
        var today = DateOnly.FromDateTime(utcNow);

        var (start, end) = ResolveDateRange(query, today);
        if (start > end)
        {
            return Result<DashboardSummaryDto>.Failure(
                "dashboard.invalid_date_range",
                "FromDate cannot be after ToDate.",
                400);
        }

        var summary = await dashboardRepository.GetSummaryAsync(
            hasAdminView,
            currentUserService.EmployeeId,
            start,
            end,
            utcNow,
            cancellationToken);

        return Result<DashboardSummaryDto>.Success(summary);
    }

    private static (DateOnly Start, DateOnly End) ResolveDateRange(DashboardQuery query, DateOnly today)
    {
        return query.Preset switch
        {
            DashboardDatePreset.Today => (today, today),
            DashboardDatePreset.ThisWeek => (today.AddDays(-(((int)today.DayOfWeek + 6) % 7)), today),
            DashboardDatePreset.ThisMonth => (new DateOnly(today.Year, today.Month, 1), today),
            DashboardDatePreset.LastMonth =>
                (new DateOnly(today.Year, today.Month, 1).AddMonths(-1),
                 new DateOnly(today.Year, today.Month, 1).AddDays(-1)),
            DashboardDatePreset.Custom =>
                (query.FromDate ?? new DateOnly(today.Year, today.Month, 1),
                 query.ToDate ?? today),
            _ => (new DateOnly(today.Year, today.Month, 1), today)
        };
    }
}
