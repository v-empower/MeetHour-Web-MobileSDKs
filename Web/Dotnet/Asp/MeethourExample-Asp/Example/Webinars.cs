using System.Globalization;
using System.Text.Json;
using MeetHour;

namespace MeethourExample.Example;

/// <summary>
/// The Webinars page (Web/_shared/PAGES.md): the list, the schedule form, and one webinar's tabs: Overview,
/// Registration, Registrants, Payments and People. Every call goes through the SDK's <c>client.Webinars</c>.
/// </summary>
public static class Webinars
{
    private static readonly string[] Roles = { "moderator", "panelist", "presenter", "participant", "visitor" };
    private static readonly string[][] FieldLabels = { new[] { "phone", "Phone" }, new[] { "org", "Organization" }, new[] { "job_title", "Job title" }, new[] { "country", "Country" } };
    private static readonly string[][] Reminders = { new[] { "1440", "1 day before" }, new[] { "60", "1 hour before" }, new[] { "15", "15 minutes before" } };
    /// <summary>Currencies without minor units; every other amount from the API is in cents (or the like).</summary>
    private static readonly HashSet<string> ZeroDecimal = new() { "jpy", "krw", "vnd", "clp", "isk", "ugx", "xaf", "xof", "pyg", "rwf" };

    private static Dictionary<string, object?> D(params object?[] kv) => Pages.D(kv);
    private static Dictionary<string, string> H(params string[] kv)
    {
        var o = new Dictionary<string, string>();
        for (var i = 0; i + 1 < kv.Length; i += 2) o[kv[i]] = kv[i + 1];
        return o;
    }

    private static string Enc(string s) => Uri.EscapeDataString(s);

    public static async Task<Page> Render(Ctx ctx)
    {
        await ctx.Conn.AutoConnect(ctx);
        var c = ctx.Conn.Client;
        var p = new Page("webinars", "Webinars", "Webinars with registration, panelists and an audience.");
        if (c == null) return p.Add(Ui.NotConnected());
        var room = ctx.Param("webinar", ctx.Param("room"));
        if (ctx.IsPost) return await Post(ctx, c, p, room);
        if (room != "" && ctx.Param("export") == "csv") return await Export(ctx, c, p, room);
        return room == "" ? await List(ctx, c, p) : await Detail(ctx, c, p, room);
    }

    // ---- list and schedule form ----

    private static async Task<Page> List(Ctx ctx, MeetHourClient c, Page p)
    {
        var list = await ctx.Call("webinars.listWebinars", new { }, () => c.Webinars.ListWebinarsAsync());
        if (list == null && Pages.IsPlanError(ctx)) return PlanWarning(ctx, p);
        var t = Ui.Table("Webinar", "Starts", "Ends", "");
        foreach (var w in J.List(list, "webinars", "schedules", "data"))
        {
            var r = J.Str(w, "room", "meeting_id");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(w, "title", "topic")).Set("sub", r).Set("subMono", true));
            row.Add("cells", Ui.Cell(Pages.When(J.Str(w, "startAt", "start_at", "start_time"))));
            row.Add("cells", Ui.Cell(Pages.When(J.Str(w, "endAt", "end_at", "end_time"))));
            row.Add("actions", Ui.Link("Open", "webinars?webinar=" + Enc(r)).Set("style", "secondary").Set("sm", true));
            row.Add("actions", Ui.Post("Delete", "webinars", H("op", "delete", "webinar", r), "Delete this webinar?").Set("style", "ghost").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No webinars yet", "Schedule one below."));
        p.Add(Ui.Card("Webinars", "").Child(t));
        p.Add(Ui.Text("Schedule a webinar").Set("heading", true));
        return p.Add(ScheduleForm());
    }

    private static Ui.C ScheduleForm()
    {
        var start = DateTime.Today.AddDays(1).AddHours(DateTime.Now.Hour);
        var f = Ui.Form("webinars", "post", "Schedule webinar").Set("cls", "mh-schedule-main");
        f.Add("items", Ui.Field("hidden", "op", "", "schedule"));
        f.Add("items", Ui.Section(1, "Basics")
            .Add("items", Ui.Field("text", "title", "Title", "").Set("required", true))
            .Add("items", Ui.Field("url", "videoUrl", "Video URL (optional)", "").Set("hint", "A pre-recorded video to play instead of a live stage.")));
        f.Add("items", Ui.Section(2, "When")
            .Add("items", Ui.FormRow()
                .Add("items", Ui.Field("datetime-local", "startAt", "Starts", start.ToString("yyyy-MM-ddTHH:mm", CultureInfo.InvariantCulture)).Set("required", true))
                .Add("items", Ui.Field("datetime-local", "endAt", "Ends", start.AddHours(1).ToString("yyyy-MM-ddTHH:mm", CultureInfo.InvariantCulture)).Set("required", true))
                .Add("items", Ui.Field("text", "timezone", "Time zone", "UTC").Set("required", true))));
        f.Add("items", Ui.Section(3, "People")
            .Add("items", Ui.Field("textarea", "people", "People (one per line: name, e-mail, role)", "")
                .Set("placeholder", "Anna Lee, anna@example.com, panelist\nRaj Kumar, raj@example.com, presenter")
                .Set("hint", "Roles: moderator, panelist, presenter, participant, visitor."))
            .Add("items", Ui.Checks()
                .Add("items", Ui.Check("visitors", "1", "Audience (visitors: watch without joining the stage)", true))
                .Add("items", Ui.Check("notify", "1", "Notify people (e-mail their role links)", false))));
        f.Add("items", Ui.Section(4, "Registration")
            .Add("items", Ui.FormRow()
                .Add("items", Ui.Select("registration_mode", "Registration", "none",
                    Ui.Options("none", "No registration", "page", "Meet Hour registration page", "external", "External registration")))
                .Add("items", Ui.Field("number", "registration_capacity", "Capacity", "").Set("min", 1).Set("hint", "Leave empty for no limit."))
                .Add("items", Ui.Field("url", "registration_external_url", "External registration URL", ""))));
        return f;
    }

    // ---- one webinar ----

    private static async Task<Page> Detail(Ctx ctx, MeetHourClient c, Page p, string room)
    {
        p.Action(Ui.Link("Back to webinars", "webinars").Set("style", "secondary"));
        var tab = ctx.Param("tab", "overview");
        var q = D("room", room);
        var w = await ctx.Call("webinars.viewWebinar", q, () => c.Webinars.ViewWebinarAsync(q));
        if (w == null && Pages.IsPlanError(ctx)) return PlanWarning(ctx, p);
        var tabs = Ui.Tabs();
        tabs.Add("tabs", Ui.Tab("tab-overview", "Overview", tab == "overview").Child(await Overview(ctx, c, w, room)));
        tabs.Add("tabs", Ui.Tab("tab-registration", "Registration", tab == "registration").Child(await Registration(ctx, c, room)));
        tabs.Add("tabs", Ui.Tab("tab-registrants", "Registrants", tab == "registrants").Child(await Registrants(ctx, c, room)));
        tabs.Add("tabs", Ui.Tab("tab-payments", "Payments", tab == "payments").Child(await Payments(ctx, c, room)));
        tabs.Add("tabs", Ui.Tab("tab-people", "People", tab == "people").Child(await People(ctx, c, room)));
        var title = J.Str(w, "schedule.title", "data.schedule.title", "meeting.topic", "data.title");
        return p.Add(Ui.Card(title == "" ? "Webinar " + room : title, room).Child(tabs));
    }

    private static async Task<Ui.C> Overview(Ctx ctx, MeetHourClient c, JsonElement? w, string room)
    {
        var d = J.Obj(w, "schedule", "data.schedule", "data", "webinar");
        var box = Ui.Make("group");
        var kv = Ui.Kv();
        kv.Add("items", Ui.Item("Room", room).Set("mono", true).Set("copy", room));
        kv.Add("items", Ui.Item("Starts", Pages.When(J.Str(d, "startAt", "start_at", "start_time"))));
        kv.Add("items", Ui.Item("Ends", Pages.When(J.Str(d, "endAt", "end_at", "end_time"))));
        kv.Add("items", Ui.Item("Time zone", J.Str(d, "timezone")));
        kv.Add("items", Ui.Item("Registration", Pages.Humanize(J.Str(w, "registration.mode", "data.registration.mode"))));
        var joinUrl = J.Str(w, "joinURL", "data.joinURL");
        if (joinUrl != "") kv.Add("items", Ui.Item("Join link", joinUrl).Set("href", joinUrl).Set("copy", joinUrl));
        box.Child(kv);
        var links = Ui.Kv();
        foreach (var role in Roles)
        {
            var tq = D("room", room, "role", role);
            var tok = await ctx.Call("webinars.webinarToken", tq, () => c.Webinars.WebinarTokenAsync(tq));
            var url = J.Str(tok, "joinURL", "data.joinURL", "data.url", "url");
            var token = J.Str(tok, "jwt", "data.jwt", "token", "data.token");
            if (url == "" && token != "") url = "https://" + Pages.ConferenceDomain + "/" + room + "?jwt=" + token;
            links.Add("items", Ui.Item(Pages.Humanize(role), url).Set("href", url).Set("copy", url));
        }
        box.Child(Ui.Text("Role links").Set("heading", true)).Child(links);
        box.Child(Ui.Buttons().Add("items", Ui.Post("Delete webinar", "webinars", H("op", "delete", "webinar", room),
            "Delete this webinar? People with links can no longer join.").Set("style", "danger")));
        return box;
    }

    private static async Task<Ui.C> Registration(Ctx ctx, MeetHourClient c, string room)
    {
        var q = D("room", room);
        var res = await ctx.Call("webinars.viewRegistration", q, () => c.Webinars.ViewRegistrationAsync(q));
        var reg = J.Obj(res, "registration", "data.registration");
        var box = Ui.Make("group");
        var summary = Ui.Kv();
        summary.Add("items", Ui.Item("Registrants", J.Str(reg, "count", "registered", "registrants_count")));
        summary.Add("items", Ui.Item("Seats left", J.Str(reg, "seats_left", "remaining")));
        var banner = J.Str(reg, "banner_url");
        if (banner != "") summary.Add("items", Ui.Item("Banner", banner).Set("href", banner));
        box.Child(summary);

        var f = Ui.Form("webinars", "post", "Save registration").Set("multipart", true);
        f.Add("items", Ui.Field("hidden", "op", "", "registration"));
        f.Add("items", Ui.Field("hidden", "webinar", "", room));
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Select("mode", "Registration", J.Str(reg, "mode") == "" ? "none" : J.Str(reg, "mode"),
                Ui.Options("none", "No registration", "page", "Meet Hour registration page", "external", "External registration")))
            .Add("items", Ui.Field("url", "external_url", "External URL", J.Str(reg, "external_url")))
            .Add("items", Ui.Field("number", "capacity", "Capacity", J.Str(reg, "capacity")).Set("min", 1))
            .Add("items", Ui.Field("datetime-local", "closes_at", "Closes at", LocalInput(J.Str(reg, "closes_at")))));
        var isEmpty = reg.ValueKind != JsonValueKind.Object || !reg.EnumerateObject().Any();
        f.Add("items", Ui.Checks().Add("items", Ui.Check("open", "1", "Open for registration", isEmpty || J.Truthy(J.At(reg, "open")))));

        var fields = Ui.Fieldset("Fields");
        var fieldRow = Ui.FormRow();
        var current = J.Obj(reg, "fields");
        foreach (var fl in FieldLabels)
        {
            var v = J.Str(current, fl[0]);
            fieldRow.Add("items", Ui.Select("field_" + fl[0], fl[1], v == "" ? "off" : v, Ui.Options("off", "Off", "optional", "Optional", "required", "Required")));
        }
        fields.Add("items", fieldRow);
        fields.Add("items", Ui.Field("textarea", "questions", "Custom questions", QuestionsText(reg))
            .Set("placeholder", "What's your role? | select | required | Developer; Manager\nAnything to ask the speakers? | textarea")
            .Set("hint", "One per line: label | type (text, textarea, number, select, checkbox) | required | options separated by ;"));
        f.Add("items", fields);

        var page = Ui.Fieldset("Registration page");
        page.Add("items", Ui.Field("textarea", "highlights", "Highlights (one per line)", Lines(reg, "highlights")));
        page.Add("items", Ui.Checks()
            .Add("items", Ui.Check("show_speakers", "1", "Show speakers", J.Truthy(J.At(reg, "show_speakers"))))
            .Add("items", Ui.Check("show_host", "1", "Show host", J.Truthy(J.At(reg, "show_host"))))
            .Add("items", Ui.Check("show_seats_left", "1", "Show seats left", J.Truthy(J.At(reg, "show_seats_left")))));
        page.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("file", "banner", "Banner image", "").Set("accept", "image/*"))
            .Add("items", Ui.Checks().Add("items", Ui.Check("remove_banner", "1", "Remove the current banner", false))));
        f.Add("items", page);

        var price = Ui.Fieldset("Price and reminders");
        var pr = J.Obj(reg, "price");
        var cur = J.Str(pr, "currency").ToLowerInvariant();
        price.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("number", "price_amount", "Price", MajorAmount(J.Str(pr, "amount"), cur)).Set("min", 0).Set("step", "0.01")
                .Set("hint", "Leave empty for a free webinar."))
            .Add("items", Ui.Select("price_currency", "Currency", cur == "" ? "usd" : cur,
                Ui.Options("usd", "USD", "eur", "EUR", "gbp", "GBP", "inr", "INR", "aud", "AUD", "cad", "CAD", "jpy", "JPY"))));
        var rem = Ui.Checks().Set("label", "Reminders");
        var on = J.At(reg, "reminders") is { ValueKind: JsonValueKind.Array } rs ? rs.EnumerateArray().Select(x => x.ToString()).ToList() : new List<string>();
        foreach (var r in Reminders) rem.Add("items", Ui.Check("reminders", r[0], r[1], on.Contains(r[0])));
        price.Add("items", rem);
        f.Add("items", price);
        return box.Child(f);
    }

    private static async Task<Ui.C> Registrants(Ctx ctx, MeetHourClient c, string room)
    {
        var box = Ui.Make("group");
        var show = ctx.Param("registrant");
        if (show != "")
        {
            var vq = D("room", room, "registrant_id", show);
            var r = await ctx.Call("webinars.viewRegistrant", vq, () => c.Webinars.ViewRegistrantAsync(vq));
            if (r != null)
            {
                var reg = J.Obj(r, "registrant", "data.registrant");
                var kv = Ui.Kv();
                kv.Add("items", Ui.Item("Name", (J.Str(reg, "first_name") + " " + J.Str(reg, "last_name")).Trim()));
                kv.Add("items", Ui.Item("E-mail", J.Str(reg, "email")));
                kv.Add("items", Ui.Item("Registered", J.Str(reg, "created_at", "registered_at")));
                var join = J.Str(reg, "join_url");
                kv.Add("items", Ui.Item("Join link", join).Set("href", join).Set("copy", join));
                box.Child(Ui.Text("Registrant").Set("heading", true)).Child(kv);
            }
        }
        var lq = D("room", room, "limit", 100);
        var list = await ctx.Call("webinars.listRegistrants", lq, () => c.Webinars.ListRegistrantsAsync(lq));
        var t = Ui.Table("Name", "E-mail", "Registered", "");
        t.Set("selectForm", "registrants-bulk").Set("selectName", "registrant_ids");
        foreach (var r in J.List(list, "registrants", "data"))
        {
            var id = J.Str(r, "id", "registrant_id");
            var row = Ui.Row().Set("select", id);
            row.Add("cells", Ui.Cell((J.Str(r, "first_name") + " " + J.Str(r, "last_name")).Trim()));
            row.Add("cells", Ui.Cell(J.Str(r, "email")));
            row.Add("cells", Ui.Cell(J.Str(r, "created_at", "registered_at")));
            row.Add("actions", Ui.Link("View", "webinars?webinar=" + Enc(room) + "&tab=registrants&registrant=" + Enc(id)).Set("style", "secondary").Set("sm", true));
            row.Add("actions", Ui.Post("Resend e-mail", "webinars", H("op", "resend", "webinar", room, "registrant_id", id), "").Set("style", "ghost").Set("sm", true));
            row.Add("actions", Ui.Post("Delete", "webinars", H("op", "registrant-delete", "webinar", room, "registrant_id", id),
                "Delete this registrant? Their join link stops working.").Set("style", "ghost").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No registrants yet", "Share the registration page, add someone, or import a list."));
        box.Child(t);
        var bulk = Ui.Form("webinars", "post", "Delete selected").Set("id", "registrants-bulk").Set("inline", true).Set("danger", true)
            .Set("confirm", "Delete the selected registrants?");
        bulk.Add("items", Ui.Field("hidden", "op", "", "registrant-delete"));
        bulk.Add("items", Ui.Field("hidden", "webinar", "", room));
        box.Child(Ui.Buttons().Add("items", Ui.Link("Export CSV", "webinars?webinar=" + Enc(room) + "&export=csv").Set("style", "secondary").Set("download", true)))
            .Child(bulk);

        var add = Ui.Form("webinars", "post", "Add registrant");
        add.Add("items", Ui.Field("hidden", "op", "", "registrant"));
        add.Add("items", Ui.Field("hidden", "webinar", "", room));
        add.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "first_name", "First name", "").Set("required", true))
            .Add("items", Ui.Field("text", "last_name", "Last name", ""))
            .Add("items", Ui.Field("email", "email", "E-mail", "").Set("required", true)));
        box.Child(Ui.Text("Add registrant").Set("heading", true)).Child(add);

        var groups = await ctx.Call("contacts.listGroups", new { }, () => c.Contacts.ListGroupsAsync());
        var groupOptions = new List<Ui.C> { Ui.Option("", "No group") };
        groupOptions.AddRange(J.List(groups, "groups").Select(g => Ui.Option(J.Str(g, "id", "group_id"), J.Str(g, "name"))));
        var imp = Ui.Form("webinars", "post", "Import").Set("multipart", true);
        imp.Add("items", Ui.Field("hidden", "op", "", "import"));
        imp.Add("items", Ui.Field("hidden", "webinar", "", room));
        imp.Add("items", Ui.Field("textarea", "paste", "Paste (one per line: e-mail, first name, last name)", "").Set("placeholder", "anna@example.com, Anna, Lee"));
        imp.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("file", "csv", "or a CSV file", "").Set("accept", ".csv,text/csv").Set("hint", "Header row: email, first_name, last_name"))
            .Add("items", Ui.Select("contact_group_id", "or a contact group", "", groupOptions)));
        return box.Child(Ui.Text("Import registrants").Set("heading", true)).Child(imp);
    }

    private static async Task<Ui.C> Payments(Ctx ctx, MeetHourClient c, string room)
    {
        var q = D("room", room);
        var res = await ctx.Call("webinars.listWebinarPayments", q, () => c.Webinars.ListWebinarPaymentsAsync(q));
        var t = Ui.Table("Name", "E-mail", "Amount", "Gateway", "Status", "Paid at");
        foreach (var pay in J.List(res, "payments", "data"))
        {
            var status = J.Str(pay, "status");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(pay, "name")));
            row.Add("cells", Ui.Cell(J.Str(pay, "email")));
            row.Add("cells", Ui.Cell(Money(J.Str(pay, "amount"), J.Str(pay, "currency"))));
            row.Add("cells", Ui.Cell(Pages.Humanize(J.Str(pay, "gateway"))));
            row.Add("cells", Ui.Cell("").Set("badge", Pages.Humanize(status))
                .Set("badgeKind", status is "paid" or "succeeded" ? "success" : status.Contains("refund") ? "warning" : ""));
            row.Add("cells", Ui.Cell(Pages.When(J.Str(pay, "paid_at"))));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No payments", "Free webinars have no payments. Set a price on the Registration tab to sell seats."));
        return Ui.Make("group").Child(t);
    }

    private static async Task<Ui.C> People(Ctx ctx, MeetHourClient c, string room)
    {
        var box = Ui.Make("group");
        var q = D("room", room);
        var res = await ctx.Call("webinars.listParticipants", q, () => c.Webinars.ListParticipantsAsync(q));
        if (res == null && ctx.LastStatus == 404)
        {
            // The participants endpoints arrive with portal PR #1581; until then the API answers 404.
            if (ctx.Alerts.Count > 0) ctx.Alerts.RemoveAt(ctx.Alerts.Count - 1);
            return box.Child(Ui.Alert("info", "People isn't available yet",
                "Your Meet Hour server doesn't offer the webinar participants API yet. Use the role links on the Overview tab meanwhile."));
        }
        var t = Ui.Table("Name", "Role", "Destination", "");
        foreach (var person in J.List(res, "participants", "data"))
        {
            var id = J.Str(person, "id", "participant_id");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(person, "name")).Set("sub", J.Str(person, "email")));
            row.Add("cells", Ui.Cell("").Set("badge", Pages.Humanize(J.Str(person, "role"))));
            row.Add("cells", Ui.Cell(Pages.Humanize(J.Str(person, "initialDestination", "initial_destination"))));
            var join = J.Str(person, "joinUrl", "join_url", "mainJoinUrl");
            if (join != "") row.Add("actions", new Ui.C().Set("label", "Copy link").Set("copy", join).Set("style", "ghost"));
            var selects = new List<Ui.C>
            {
                new Ui.C().Set("name", "role").Set("label", "Role").Set("options", Pick(RoleOptions(), J.Str(person, "role"))),
                new Ui.C().Set("name", "initial_destination").Set("label", "Destination")
                    .Set("options", Pick(Ui.Options("main", "Main", "backstage", "Backstage"), J.Str(person, "initialDestination", "initial_destination"))),
            };
            row.Add("actions", Ui.Post("Save", "webinars", H("op", "person-update", "webinar", room, "participant_id", id), "")
                .Set("selects", selects).Set("style", "secondary").Set("sm", true));
            row.Add("actions", Ui.Post("Remove", "webinars", H("op", "person-remove", "webinar", room, "participant_id", id),
                "Remove this person? Their link stops working and they get a cancellation e-mail.").Set("style", "ghost").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No people yet", "Add panelists, presenters and moderators below."));
        box.Child(t);
        var f = Ui.Form("webinars", "post", "Add person");
        f.Add("items", Ui.Field("hidden", "op", "", "person-add"));
        f.Add("items", Ui.Field("hidden", "webinar", "", room));
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "name", "Name", "").Set("required", true))
            .Add("items", Ui.Field("email", "email", "E-mail", ""))
            .Add("items", Ui.Select("role", "Role", "panelist", RoleOptions()))
            .Add("items", Ui.Select("initial_destination", "Initial destination", "main", Ui.Options("main", "Main", "backstage", "Backstage"))));
        f.Add("items", Ui.Checks().Add("items", Ui.Check("notify", "1", "Notify (e-mail the role link)", true)));
        return box.Child(Ui.Text("Add person").Set("heading", true)).Child(f);
    }

    private static List<Ui.C> RoleOptions() =>
        Ui.Options("moderator", "Moderator", "panelist", "Panelist", "presenter", "Presenter", "participant", "Participant", "visitor", "Visitor");

    // ---- posts ----

    private static async Task<Page> Post(Ctx ctx, MeetHourClient c, Page p, string room)
    {
        var op = ctx.Param("op");
        var back = "webinars?webinar=" + Enc(room);
        JsonElement? res = null;
        string? message = null;
        switch (op)
        {
            case "schedule":
            {
                var q = ScheduleBody(ctx);
                res = await ctx.Call("webinars.scheduleWebinar", q, () => c.Webinars.ScheduleWebinarAsync(q));
                var created = J.Str(res, "room", "data.room", "meeting.meeting_id");
                back = created == "" ? "webinars" : "webinars?webinar=" + Enc(created);
                break;
            }
            case "delete":
            {
                var q = D("room", room);
                res = await ctx.Call("webinars.deleteWebinar", q, () => c.Webinars.DeleteWebinarAsync(q));
                back = "webinars";
                break;
            }
            case "registration":
            {
                var q = await RegistrationBody(ctx, room);
                var shown = new Dictionary<string, object?>(q);
                if (shown.TryGetValue("banner", out var b) && b is MeetHourFile file) shown["banner"] = "<file " + file.FileName + ">";
                res = await ctx.Call("webinars.updateRegistration", shown, () => c.Webinars.UpdateRegistrationAsync(q));
                back += "&tab=registration";
                break;
            }
            case "registrant":
            {
                var q = D("room", room, "email", ctx.Param("email"), "first_name", ctx.Param("first_name"), "last_name", ctx.Param("last_name"));
                res = await ctx.Call("webinars.createRegistrant", q, () => c.Webinars.CreateRegistrantAsync(q));
                back += "&tab=registrants";
                break;
            }
            case "registrant-delete":
            {
                var q = D("room", room);
                var ids = Ints(ctx.Params("registrant_ids"));
                if (ids.Count > 0) q["registrant_ids"] = ids;
                else q["registrant_id"] = ctx.Param("registrant_id");
                res = await ctx.Call("webinars.deleteRegistrants", q, () => c.Webinars.DeleteRegistrantsAsync(q));
                back += "&tab=registrants";
                break;
            }
            case "resend":
            {
                var q = D("room", room, "registrant_id", ctx.Param("registrant_id"));
                res = await ctx.Call("webinars.resendRegistrantEmail", q, () => c.Webinars.ResendRegistrantEmailAsync(q));
                back += "&tab=registrants";
                break;
            }
            case "import":
            {
                var q = await ImportBody(ctx, room);
                back += "&tab=registrants";
                if (!q.ContainsKey("registrants") && !q.ContainsKey("contact_group_id"))
                {
                    ctx.Flash("danger", "Nothing to import", "Paste some lines, choose a CSV file or pick a contact group.");
                    return p.Redirect(back);
                }
                res = await ctx.Call("webinars.importRegistrants", q, () => c.Webinars.ImportRegistrantsAsync(q));
                if (res != null) message = ImportSummary(res.Value);
                break;
            }
            case "person-add":
            {
                var q = D("room", room, "name", ctx.Param("name"), "role", ctx.Param("role", "panelist"),
                    "initial_destination", ctx.Param("initial_destination", "main"), "notify", ctx.Param("notify") != "");
                if (ctx.Param("email") != "") q["email"] = ctx.Param("email");
                res = await ctx.Call("webinars.addParticipant", q, () => c.Webinars.AddParticipantAsync(q));
                back += "&tab=people";
                break;
            }
            case "person-update":
            {
                var q = D("room", room, "participant_id", ctx.Param("participant_id"), "role", ctx.Param("role"),
                    "initial_destination", ctx.Param("initial_destination"));
                res = await ctx.Call("webinars.updateParticipant", q, () => c.Webinars.UpdateParticipantAsync(q));
                back += "&tab=people";
                break;
            }
            case "person-remove":
            {
                var q = D("room", room, "participant_id", ctx.Param("participant_id"));
                res = await ctx.Call("webinars.removeParticipant", q, () => c.Webinars.RemoveParticipantAsync(q));
                back += "&tab=people";
                break;
            }
        }
        if (res == null && Pages.IsPlanError(ctx)) ctx.Flash("warning", "Webinars need the Webinar plan", ctx.LastError);
        else if (res == null && ctx.LastStatus == 404 && op.StartsWith("person-", StringComparison.Ordinal))
            ctx.Flash("info", "People isn't available yet", "Your Meet Hour server doesn't offer the webinar participants API yet.");
        else Pages.FlashResult(ctx, res, "Saved", message ?? J.Str(res, "message"));
        return p.Redirect(back);
    }

    /// <summary>The scheduleWebinar body from the schedule form.</summary>
    public static Dictionary<string, object?> ScheduleBody(Ctx ctx)
    {
        var visitors = ctx.Param("visitors") != "";
        var q = D("title", ctx.Param("title"), "topic", ctx.Param("title"),
            "startAt", ctx.Param("startAt").Replace('T', ' ') + ":00", "endAt", ctx.Param("endAt").Replace('T', ' ') + ":00",
            "timezone", ctx.Param("timezone", "UTC"), "setup", D("visitors", visitors), "notify", ctx.Param("notify") != "");
        if (visitors) q["visitorsToggleMode"] = "new-guests-only";
        var people = new List<Dictionary<string, object?>>();
        foreach (var line in ctx.Param("people").Split('\n'))
        {
            var parts = line.Trim().Split(',');
            if (parts.Length >= 2 && parts[0].Trim() != "")
                people.Add(D("name", parts[0].Trim(), "email", parts[1].Trim(), "role", parts.Length > 2 ? parts[2].Trim() : "panelist"));
        }
        if (people.Count > 0) q["people"] = people;
        if (ctx.Param("videoUrl") != "") { q["videoSource"] = "url"; q["videoUrl"] = ctx.Param("videoUrl"); }
        var mode = ctx.Param("registration_mode", "none");
        var reg = D("mode", mode);
        if (ctx.Param("registration_capacity") != "") reg["capacity"] = ctx.IntParam("registration_capacity", 0);
        if (mode == "external") reg["external_url"] = ctx.Param("registration_external_url");
        q["registration"] = reg;
        return q;
    }

    /// <summary>The updateRegistration body from the Registration tab; the banner goes as a file (multipart).</summary>
    public static async Task<Dictionary<string, object?>> RegistrationBody(Ctx ctx, string room)
    {
        var q = D("room", room, "mode", ctx.Param("mode", "none"), "open", ctx.Param("open") != "", "external_url", ctx.Param("external_url"));
        q["capacity"] = ctx.Param("capacity") == "" ? null : ctx.IntParam("capacity", 0);
        q["closes_at"] = ctx.Param("closes_at") == "" ? null : ctx.Param("closes_at").Replace('T', ' ') + ":00";
        var fields = new Dictionary<string, object?>();
        foreach (var fl in FieldLabels) fields[fl[0]] = ctx.Param("field_" + fl[0], "off");
        q["fields"] = fields;
        q["questions"] = ParseQuestions(ctx.Param("questions"));
        q["highlights"] = NonEmptyLines(ctx.Param("highlights"));
        foreach (var k in new[] { "show_speakers", "show_host", "show_seats_left" }) q[k] = ctx.Param(k) != "";
        var amount = ctx.Param("price_amount");
        q["price"] = double.TryParse(amount, NumberStyles.Float, CultureInfo.InvariantCulture, out var a) && a > 0
            ? D("amount", a, "currency", ctx.Param("price_currency", "usd"))
            : null;
        q["reminders"] = Ints(ctx.Params("reminders"));
        q["remove_banner"] = ctx.Param("remove_banner") != "";
        if (await ctx.Upload("banner") is { } banner) q["banner"] = MeetHourFile.FromBytes(banner.Bytes, banner.FileName, banner.ContentType);
        return q;
    }

    private static async Task<Dictionary<string, object?>> ImportBody(Ctx ctx, string room)
    {
        var q = D("room", room);
        var rows = new List<Dictionary<string, string>>();
        foreach (var line in NonEmptyLines(ctx.Param("paste")))
        {
            var parts = line.Split(',');
            var r = new Dictionary<string, string> { ["email"] = parts[0].Trim(), ["first_name"] = parts.Length > 1 ? parts[1].Trim() : "" };
            if (parts.Length > 2) r["last_name"] = parts[2].Trim();
            rows.Add(r);
        }
        rows.AddRange(Csv.Parse(await ctx.File("csv")));
        if (rows.Count > 0) q["registrants"] = rows;
        if (ctx.Param("contact_group_id") != "") q["contact_group_id"] = ctx.IntParam("contact_group_id", 0);
        return q;
    }

    public static string ImportSummary(JsonElement res)
    {
        string Num(string k) => J.Str(res, k, "data." + k) is { Length: > 0 } v ? v : "0";
        var s = $"Added {Num("added")}, already registered {Num("already")}, skipped {Num("skipped")}.";
        var errors = J.At(res, "errors") ?? J.At(res, "data.errors");
        if (errors is { ValueKind: JsonValueKind.Array } e && e.GetArrayLength() > 0)
            s += " Errors: " + string.Join(", ", e.EnumerateArray().Select(x => J.Str(x, "email") + " (" + J.Str(x, "message") + ")")) + ".";
        return s;
    }

    // ---- export ----

    private static async Task<Page> Export(Ctx ctx, MeetHourClient c, Page p, string room)
    {
        var q = D("room", room);
        string? csv = null;
        var ok = await ctx.Call("webinars.exportRegistrants", q, async () =>
        {
            csv = await c.Webinars.ExportRegistrantsAsync(q);
            return JsonSerializer.SerializeToElement(new Dictionary<string, object?> { ["bytes"] = csv?.Length ?? 0 });
        });
        if (ok == null)
        {
            Pages.FlashResult(ctx, null, "", "");
            return p.Redirect("webinars?webinar=" + Enc(room) + "&tab=registrants");
        }
        var safe = new string(room.Where(ch => char.IsLetterOrDigit(ch) || ch is '_' or '-').ToArray());
        return p.Download("registrants-" + safe + ".csv", "text/csv; charset=utf-8", csv ?? "");
    }

    // ---- helpers ----

    private static Page PlanWarning(Ctx ctx, Page p)
    {
        ctx.Alerts.Clear();
        return p.Add(Ui.Alert("warning", "Webinars need the Webinar plan", ctx.LastError)
            .Set("href", "https://portal.meethour.io/customer/subscription").Set("linkLabel", "Upgrade"));
    }

    /// <summary>"label | type | required | a; b" lines into the API's questions array.</summary>
    public static List<Dictionary<string, object?>> ParseQuestions(string text) =>
        NonEmptyLines(text).Select(line =>
        {
            var parts = line.Split('|');
            return D("label", parts[0].Trim(),
                "type", parts.Length > 1 && parts[1].Trim() != "" ? parts[1].Trim().ToLowerInvariant() : "text",
                "required", parts.Length > 2 && parts[2].Trim().Equals("required", StringComparison.OrdinalIgnoreCase),
                "options", parts.Length > 3 ? parts[3].Split(';').Select(o => o.Trim()).Where(o => o != "").ToList() : new List<string>());
        }).ToList();

    private static string QuestionsText(JsonElement reg)
    {
        if (J.At(reg, "questions") is not { ValueKind: JsonValueKind.Array } qs) return "";
        return string.Join("\n", qs.EnumerateArray().Select(e =>
        {
            var opts = J.At(e, "options") is { ValueKind: JsonValueKind.Array } o ? o.EnumerateArray().Select(x => x.ToString()).ToList() : new List<string>();
            var line = J.Str(e, "label") + " | " + J.Str(e, "type") + " | " + (J.Truthy(J.At(e, "required")) ? "required" : "optional");
            return opts.Count == 0 ? line : line + " | " + string.Join("; ", opts);
        }));
    }

    private static string Lines(JsonElement reg, string key) =>
        J.At(reg, key) is { ValueKind: JsonValueKind.Array } a ? string.Join("\n", a.EnumerateArray().Select(x => x.ToString())) : "";

    private static List<string> NonEmptyLines(string text) =>
        text.Split('\n').Select(l => l.Trim()).Where(l => l != "").ToList();

    /// <summary>Minor units (cents) from the API as "12.50 USD".</summary>
    public static string Money(string minor, string currency)
    {
        if (minor == "") return "";
        var cur = currency.ToLowerInvariant();
        return MajorAmount(minor, cur) + " " + cur.ToUpperInvariant();
    }

    private static string MajorAmount(string minor, string cur)
    {
        if (!double.TryParse(minor, NumberStyles.Float, CultureInfo.InvariantCulture, out var v)) return "";
        return ZeroDecimal.Contains(cur) ? v.ToString("0", CultureInfo.InvariantCulture) : (v / 100).ToString("0.00", CultureInfo.InvariantCulture);
    }

    private static string LocalInput(string t) => t.Length >= 16 ? t[..10] + "T" + t.Substring(11, 5) : "";

    private static List<Ui.C> Pick(List<Ui.C> options, string value)
    {
        foreach (var o in options) o.Set("selected", o.Str("value") == value);
        return options;
    }

    private static List<int> Ints(List<string> values) =>
        values.Select(v => int.TryParse(v.Trim(), out var i) ? (int?)i : null).Where(i => i != null).Select(i => i!.Value).ToList();
}
