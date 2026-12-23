using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using VirtoCommerce.AdminShell.Web.Controllers.Api;
using VirtoCommerce.Platform.Core.PushNotifications;
using Xunit;

namespace VirtoCommerce.AdminShell.Tests;

/// <summary>
/// Marking one notification read: only one of the current user's own, and it is saved again (as the platform's markAllAsRead
/// does) only when it was new.
/// </summary>
public class AdminShellNotificationsControllerTests
{
    private const string UserName = "admin";

    [Fact]
    public async Task MarkAsRead_NewNotification_SavesItAsRead()
    {
        var notification = new TestNotification(UserName) { Id = "n1", IsNew = true };
        var (controller, manager) = Create(notification);

        var result = await controller.MarkAsRead("n1");

        Assert.IsType<NoContentResult>(result);
        var sent = Assert.Single(manager.Sent);
        Assert.Same(notification, sent);
        Assert.False(sent.IsNew);
    }

    [Fact]
    public async Task MarkAsRead_ReadNotification_SavesNothing()
    {
        var (controller, manager) = Create(new TestNotification(UserName) { Id = "n1", IsNew = false });

        var result = await controller.MarkAsRead("n1");

        Assert.IsType<NoContentResult>(result);
        Assert.Empty(manager.Sent);
    }

    [Fact]
    public async Task MarkAsRead_AnotherUsersNotification_Returns404()
    {
        var (controller, manager) = Create(new TestNotification("someone-else") { Id = "n1", IsNew = true });

        var result = await controller.MarkAsRead("n1");

        Assert.IsType<NotFoundResult>(result);
        Assert.Empty(manager.Sent);
    }

    [Fact]
    public async Task MarkAsRead_UnknownId_Returns404()
    {
        var (controller, manager) = Create(new TestNotification(UserName) { Id = "n1", IsNew = true });

        var result = await controller.MarkAsRead("n2");

        Assert.IsType<NotFoundResult>(result);
        Assert.Empty(manager.Sent);
        Assert.Equal(["n2"], manager.LastCriteria.Ids);
    }

    private static (AdminShellNotificationsController, FakePushNotificationManager) Create(params PushNotification[] stored)
    {
        var manager = new FakePushNotificationManager(stored);
        var controller = new AdminShellNotificationsController(manager)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, UserName)], "test")),
                },
            },
        };
        return (controller, manager);
    }

    private sealed class TestNotification(string creator) : PushNotification(creator);

    /// <summary>Searches as the platform's storage does: the user's own notifications, by id</summary>
    private sealed class FakePushNotificationManager(IEnumerable<PushNotification> stored) : IPushNotificationManager
    {
        public List<PushNotification> Sent { get; } = [];
        public PushNotificationSearchCriteria LastCriteria { get; private set; }

        public PushNotificationSearchResult SearchNotifies(string userId, PushNotificationSearchCriteria criteria)
        {
            LastCriteria = criteria;
            var found = stored.Where(x => x.Creator == userId && (criteria.Ids == null || criteria.Ids.Contains(x.Id))).ToList();
            return new PushNotificationSearchResult
            {
                TotalCount = found.Count,
                NotifyEvents = found.Skip(criteria.Skip).Take(criteria.Take).ToList(),
            };
        }

        public void Send(PushNotification notification) => Sent.Add(notification);

        public Task SendAsync(PushNotification notification)
        {
            Sent.Add(notification);
            return Task.CompletedTask;
        }
    }
}
