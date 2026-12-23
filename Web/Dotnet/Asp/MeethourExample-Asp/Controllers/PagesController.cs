using System.Text;
using MeethourExample.Example;
using MeetHour;
using Microsoft.AspNetCore.Mvc;

namespace MeethourExample.Controllers;

/// <summary>
/// One action per page of Web/_shared/PAGES.md. Each builds the page model with <see cref="Pages"/> (where the SDK
/// calls are) and renders Views/Shared/Page.cshtml. POST actions redirect back (post/redirect/get).
/// </summary>
[IgnoreAntiforgeryToken] // a local example; add antiforgery tokens before exposing it
public sealed class PagesController : Controller
{
    private readonly ILogger<PagesController> _log;

    public PagesController(ILogger<PagesController> log) => _log = log;

    [Route("/")] public Task<IActionResult> Home() => Render(Pages.Home);
    [Route("/settings")] public Task<IActionResult> Settings() => Render(Pages.Settings);
    [Route("/meetings")] public Task<IActionResult> Meetings() => Render(Pages.Meetings);
    [Route("/schedule")] public Task<IActionResult> Schedule() => Render(Pages.Schedule);
    [Route("/join")] public Task<IActionResult> Join() => Render(Pages.Join);
    [Route("/contacts")] public Task<IActionResult> Contacts() => Render(Pages.Contacts);
    [Route("/hosts")] public Task<IActionResult> Hosts() => Render(Pages.Hosts);
    [Route("/recordings")] public Task<IActionResult> Recordings() => Render(Pages.Recordings);
    [Route("/transcriptions")] public Task<IActionResult> Transcriptions() => Render(Pages.Transcriptions);
    [Route("/analytics")] public Task<IActionResult> Analytics() => Render(Pages.Analytics);
    [Route("/webinars")] public Task<IActionResult> Webinars() => Render(Pages.Webinars);
    [Route("/subscription")] public Task<IActionResult> Subscription() => Render(Pages.Subscription);
    [Route("/notifications")] public Task<IActionResult> Notifications() => Render(Pages.Notifications);
    [Route("/webhooks")] public Task<IActionResult> Webhooks() => Render(Pages.Webhooks);
    [Route("/explorer")] public Task<IActionResult> Explorer() => Render(Pages.Explorer);

    /// <summary>
    /// Webhook receiver: verifies X-Signature against the raw body with MEETHOUR_WEBHOOK_SECRET, answers 200 for a valid
    /// delivery and 401 otherwise. Deliveries are listed on the Webhooks page.
    /// </summary>
    [HttpPost("/webhooks/receive")]
    public async Task<IActionResult> Receive()
    {
        using var reader = new StreamReader(Request.Body, Encoding.UTF8);
        var raw = await reader.ReadToEndAsync();
        var ok = WebhookStore.Receive(raw, Request.Headers[MeetHourWebhooks.SignatureHeader].ToString(), Connection.Instance.WebhookSecret);
        return new ContentResult
        {
            StatusCode = ok ? 200 : 401,
            ContentType = "application/json",
            Content = ok ? "{\"received\":true}" : "{\"received\":false,\"error\":\"invalid signature\"}",
        };
    }

    /// <summary>Error page for unhandled exceptions and error status codes: never a stack trace.</summary>
    [Route("/error")]
    public IActionResult Error(int? status)
    {
        var page = new Page("", "Something went wrong", "HTTP " + (status ?? 500) + ". The server log has the details.");
        page.Add(Ui.Buttons().Add("items", Ui.Link("Go home", "./")));
        Response.StatusCode = status ?? 500;
        return View("Page", page.Finish(new Ctx(Request)));
    }

    private async Task<IActionResult> Render(Func<Ctx, Task<Page>> build)
    {
        var ctx = new Ctx(Request);
        Page page;
        try
        {
            page = await build(ctx);
            if (page.RedirectTo != "") return Redirect("~/" + page.RedirectTo);
            if (page.IsDownload)
                return File(Encoding.UTF8.GetBytes(page.Str("downloadContent")), page.Str("downloadType"), page.Str("downloadName"));
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            _log.LogError(e, "Page failed");
            page = new Page(ControllerContext.ActionDescriptor.ActionName.ToLowerInvariant(), "Something went wrong", "The page could not be built.");
            ctx.Alerts.Add(Ui.Alert("danger", "Unexpected error", e.GetType().Name + ": " + e.Message));
        }
        return View("Page", page.Finish(ctx));
    }
}
