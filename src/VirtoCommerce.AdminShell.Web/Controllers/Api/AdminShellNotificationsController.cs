using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VirtoCommerce.Platform.Core.Common;
using VirtoCommerce.Platform.Core.PushNotifications;

namespace VirtoCommerce.AdminShell.Web.Controllers.Api;

/// <remarks>
/// The Notifications page lists the user's notifications with the platform's own search (POST api/platform/pushnotifications)
/// and marks them all read with its markAllAsRead. The platform has no call for one notification, so it is here: it reads
/// and saves through IPushNotificationManager, as markAllAsRead does, so it works with every notification storage.
/// </remarks>
[Route("api/admin-shell/notifications")]
[Authorize]
public class AdminShellNotificationsController(IPushNotificationManager pushNotificationManager) : Controller
{
    /// <summary>Marks one of the current user's notifications as read</summary>
    /// <returns>204, or 404 when the user has no notification with this id (another user's included)</returns>
    [HttpPost("{id}/read")]
    public async Task<ActionResult> MarkAsRead([FromRoute] string id)
    {
        var criteria = AbstractTypeFactory<PushNotificationSearchCriteria>.TryCreateInstance();
        criteria.Ids = [id];
        criteria.Take = 1;

        // the search sees only the notifications the user created, so no one marks another user's
        var notification = pushNotificationManager.SearchNotifies(User.Identity?.Name, criteria).NotifyEvents?.FirstOrDefault();
        if (notification == null)
        {
            return NotFound();
        }

        if (notification.IsNew)
        {
            notification.IsNew = false;
            await pushNotificationManager.SendAsync(notification);
        }

        return NoContent();
    }
}
