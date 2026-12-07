using AstroX.Api.Security;
using AstroX.Application.Common;
using AstroX.Application.Notifications.Contracts;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/notifications")]
[Authorize]
public sealed class NotificationsController(INotificationService notificationService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<NotificationDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> ListMine(
        [FromQuery] bool unreadOnly = false,
        [FromQuery] NotificationType? type = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await notificationService.ListMineAsync(
            new NotificationListQuery(unreadOnly, type, page, pageSize),
            cancellationToken));

    [HttpGet("unread-count")]
    [ProducesResponseType(typeof(UnreadCountDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetUnreadCount(CancellationToken cancellationToken) =>
        ToActionResult(await notificationService.GetUnreadCountAsync(cancellationToken));

    [HttpPost("{notificationId:guid}/read")]
    [ProducesResponseType(typeof(NotificationDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> MarkAsRead(Guid notificationId, CancellationToken cancellationToken) =>
        ToActionResult(await notificationService.MarkAsReadAsync(notificationId, cancellationToken));

    [HttpPost("read-all")]
    [ProducesResponseType(typeof(UnreadCountDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> MarkAllAsRead(CancellationToken cancellationToken) =>
        ToActionResult(await notificationService.MarkAllAsReadAsync(cancellationToken));

    [HttpGet("preferences")]
    [ProducesResponseType(typeof(NotificationPreferenceDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPreferences(CancellationToken cancellationToken) =>
        ToActionResult(await notificationService.GetPreferencesAsync(cancellationToken));

    [HttpPut("preferences")]
    [ProducesResponseType(typeof(NotificationPreferenceDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdatePreferences(
        [FromBody] UpdateNotificationPreferenceRequest request,
        CancellationToken cancellationToken) =>
        ToActionResult(await notificationService.UpdatePreferencesAsync(request, cancellationToken));

    [HttpPost("announcements")]
    [RequirePermission(PermissionCodes.NotificationsManage)]
    [ProducesResponseType(typeof(AnnouncementDispatchResultDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> SendAnnouncement(
        [FromBody] SendAnnouncementRequest request,
        [FromServices] IValidator<SendAnnouncementRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await notificationService.SendAnnouncementAsync(request, cancellationToken);
        return result.IsSuccess ? StatusCode(StatusCodes.Status201Created, result.Value) : ToActionResult(result);
    }
}
