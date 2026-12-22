using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using MeetHour;

namespace MeethourExample.Example;

/// <summary>
/// Every page of the example (Web/_shared/PAGES.md). Each method reads the request, calls the SDK through
/// <see cref="Ctx.Call"/> so the call shows in the page's API panel, and returns the page model. POST handlers return
/// a redirect (post/redirect/get) with a flash message.
/// </summary>
public static class Pages
{
    /// <summary>Conference domain and script used by the Join page.</summary>
    public static readonly string ConferenceDomain = Env.Get("MEETHOUR_CONFERENCE_DOMAIN", "meethour.io");
    public const string ConferenceScript = "https://api.meethour.io/libs/v2.4.6/external_api.min.js";
    private const int PageSize = 10;

    // ==================================================================================================== Home

    public static async Task<Page> Home(Ctx ctx)
    {
        var p = new Page("home", "Welcome", "Connect your Meet Hour developer account, then schedule your first meeting.");
        p.Action(Ui.Link("Next: schedule a meeting", "schedule"));
        var c = await Client(ctx);
        var status = Ui.Card("Connection", "");
        var kv = Ui.Kv();
        status.Child(kv);
        if (c == null)
        {
            kv.Add("items", Ui.Item("Status", "Not connected"));
            kv.Add("items", Ui.Item("Next step", "Add your client ID, client secret, username and password in Settings."));
            status.Child(Ui.Buttons().Add("items", Ui.Link("Open Settings", "settings")));
            return p.Add(Ui.NotConnected()).Add(status).Add(NextSteps());
        }
        var me = await ctx.Call("account.getUserDetails", new { }, () => c.Account.GetUserDetailsAsync());
        var dash = await ctx.Call("account.getDashboard", new { }, () => c.Account.GetDashboardAsync());
        p.Add(Ui.Stats()
            .Add("items", Ui.Stat("Upcoming meetings", J.Str(dash, "data.upcoming_meetings", "data.total_upcoming_meetings",
                "upcoming_meetings", "data.summary_report.upcoming_meetings", "data.summary_report.total_meetings")))
            .Add("items", Ui.Stat("Contacts", J.Str(dash, "data.total_user_contacts", "total_user_contacts", "data.contacts")))
            .Add("items", Ui.Stat("Recordings", J.Str(dash, "data.total_user_recordings", "total_user_recordings", "data.recordings"))));
        kv.Add("items", Ui.Item("Status", "Connected"));
        kv.Add("items", Ui.Item("Name", J.Str(me, "data.name", "name")));
        kv.Add("items", Ui.Item("E-mail", ctx.Conn.Email));
        kv.Add("items", Ui.Item("Plan", J.Str(me, "data.subscription_name", "subscription_name")));
        kv.Add("items", Ui.Item("Time zone", J.Str(me, "data.timezone", "timezone")));
        return p.Add(status).Add(NextSteps());
    }

    private static Ui.C NextSteps() => Ui.Card("Next steps", "").Child(Ui.Buttons()
        .Add("items", Ui.Link("Schedule a meeting", "schedule"))
        .Add("items", Ui.Link("Join a meeting", "join").Set("style", "secondary"))
        .Add("items", Ui.Link("Add contacts", "contacts").Set("style", "secondary"))
        .Add("items", Ui.Link("Set up webhooks", "webhooks").Set("style", "secondary"))
        .Add("items", Ui.Link("Try the API Explorer", "explorer").Set("style", "secondary")));

    // ==================================================================================================== Settings

    public static async Task<Page> Settings(Ctx ctx)
    {
        var conn = ctx.Conn;
        if (ctx.IsPost)
        {
            var op = ctx.Param("op");
            if (op == "disconnect")
            {
                conn.Disconnect();
                ctx.Flash("success", "Disconnected", "The access token was dropped. Credentials from .env are still filled in.");
                return new Page("settings", "", "").Redirect("settings");
            }
            if (op == "refresh")
            {
                if (await conn.Refresh(ctx))
                {
                    ctx.Flash("success", "Token refreshed", "A new access token is stored on the server.");
                    return new Page("settings", "", "").Redirect("settings");
                }
            }
            else
            {
                conn.ClientId = ctx.Param("client_id", conn.ClientId);
                conn.ClientSecret = ctx.Param("client_secret", conn.ClientSecret);
                conn.Username = ctx.Param("username", conn.Username);
                conn.Password = ctx.Param("password", conn.Password);
                conn.ApiKey = ctx.Param("api_key", conn.ApiKey);
                conn.BaseUrl = ctx.Param("base_url", conn.BaseUrl);
                if (!conn.HasCredentials)
                    ctx.Alerts.Add(Ui.Alert("danger", "Missing credentials", "Client ID, client secret, username and password are all required."));
                else if (await conn.Connect(ctx))
                {
                    ctx.Flash("success", "Connected", "Connected as " + conn.Email + ".");
                    return new Page("settings", "", "").Redirect("settings");
                }
            }
        }
        var p = new Page("settings", "Settings", "Your Meet Hour developer credentials. They stay on this server.");
        var form = Ui.Form("settings", "post", "Save & connect");
        form.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "client_id", "Client ID", conn.ClientId).Set("required", true).Set("autocomplete", "off"))
            .Add("items", Ui.Field("password", "client_secret", "Client secret", "")
                .Set("placeholder", conn.ClientSecret == "" ? "" : "Saved — leave empty to keep").Set("autocomplete", "off")));
        form.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("email", "username", "Username (e-mail)", conn.Username).Set("required", true))
            .Add("items", Ui.Field("password", "password", "Password", "")
                .Set("placeholder", conn.Password == "" ? "" : "Saved — leave empty to keep").Set("autocomplete", "off")));
        form.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "api_key", "API key (conference script)", conn.ApiKey)
                .Set("hint", "Used by the Join page to load the Meet Hour conference."))
            .Add("items", Ui.Field("url", "base_url", "API base URL", conn.BaseUrl)));
        form.Set("hint", "Defaults come from .env (MEETHOUR_CLIENT_ID, MEETHOUR_CLIENT_SECRET, MEETHOUR_USERNAME, MEETHOUR_PASSWORD, MEETHOUR_API_KEY, MEETHOUR_BASE_URL). Find them in the portal under Developers.");
        p.Add(Ui.Card("Developer credentials", "").Child(form));

        var status = Ui.Card("Connection", "");
        var kv = Ui.Kv();
        kv.Add("items", Ui.Item("Status", conn.IsConnected ? "Connected" : "Not connected"));
        kv.Add("items", Ui.Item("Account", conn.Email));
        kv.Add("items", Ui.Item("Client secret", conn.ClientSecret == "" ? "Not set" : "Set (hidden)"));
        kv.Add("items", Ui.Item("Webhook secret", conn.WebhookSecret == "" ? "Not set (MEETHOUR_WEBHOOK_SECRET)" : "Set (hidden)"));
        status.Child(kv);
        if (conn.IsConnected)
        {
            status.Child(Ui.Buttons()
                .Add("items", Ui.Post("Refresh token", "settings", H("op", "refresh"), "").Set("style", "secondary"))
                .Add("items", Ui.Post("Disconnect", "settings", H("op", "disconnect"), "Disconnect from Meet Hour? The access token is dropped.").Set("style", "danger")));
        }
        return p.Add(status);
    }

    // ==================================================================================================== Meetings

    public static async Task<Page> Meetings(Ctx ctx)
    {
        var c = await Client(ctx);
        if (ctx.IsPost) return await MeetingAction(ctx, c);
        var p = new Page("meetings", "Meetings", "Upcoming, past, missed and archived meetings.");
        p.Action(Ui.Link("Schedule a meeting", "schedule"));
        if (c == null) return p.Add(Ui.NotConnected());
        var view = ctx.Param("view");
        if (view != "")
        {
            await MeetingDetails(ctx, c, p, view);
            return p;
        }
        var tab = ctx.Param("tab", "upcoming");
        var page = Math.Max(1, ctx.IntParam("page", 1));
        var tabs = Ui.Tabs();
        string[][] lists =
        {
            new[] { "upcoming", "Upcoming", "meetings.upcomingMeetings", "No upcoming meetings", "Schedule one and it appears here." },
            new[] { "completed", "Completed", "meetings.completedMeetings", "No completed meetings yet", "Meetings you've held appear here." },
            new[] { "missed", "Missed", "meetings.missedMeetings", "Nothing missed", "Meetings nobody joined appear here." },
            new[] { "archived", "Archived", "meetings.archivedMeetings", "No archived meetings", "Archive a meeting to move it here." },
        };
        foreach (var l in lists)
        {
            var pg = l[0] == tab ? page : 1;
            var q = D("limit", PageSize, "page", pg);
            var res = await ctx.Call(l[2], q, () => l[0] switch
            {
                "completed" => c.Meetings.CompletedMeetingsAsync(q),
                "missed" => c.Meetings.MissedMeetingsAsync(q),
                "archived" => c.Meetings.ArchivedMeetingsAsync(q),
                _ => c.Meetings.UpcomingMeetingsAsync(q),
            });
            var table = Ui.Table("Topic", "Starts", "Duration", "Type", "");
            foreach (var mt in J.List(res, "meetings"))
            {
                var id = J.Str(mt, "meeting_id");
                var row = Ui.Row();
                row.Add("cells", Ui.Cell(J.Str(mt, "topic", "meeting_name")).Set("sub", id).Set("subMono", true));
                row.Add("cells", Ui.Cell(When(J.Str(mt, "start_time", "meeting_date"))).Set("sub", J.Str(mt, "timezone")));
                row.Add("cells", Ui.Cell(Duration(mt)));
                row.Add("cells", Ui.Cell("").Set("badge", Recurring(mt)));
                var mine = IsOrganizer(ctx, mt);
                if (l[0] != "completed" && l[0] != "archived")
                    row.Add("actions", Ui.Link("Join", "join?meeting_id=" + Enc(id) + PcodeParam(mt)).Set("sm", true));
                row.Add("actions", Ui.Link("View", "meetings?view=" + Enc(id)).Set("style", "secondary").Set("sm", true));
                if (mine)
                {
                    // Organizers edit, archive or delete their meetings (cancelMeeting is the invitee's decline).
                    if (l[0] == "upcoming")
                        row.Add("actions", Ui.Link("Edit", "schedule?meeting_id=" + Enc(id)).Set("style", "secondary").Set("sm", true));
                    if (l[0] != "archived")
                        row.Add("actions", Ui.Post("Archive", "meetings", H("op", "archive", "id", J.Str(mt, "id"), "tab", l[0]),
                            "Archive this meeting?").Set("style", "ghost").Set("sm", true));
                    row.Add("actions", Ui.Post("Delete", "meetings", H("op", "delete", "meeting_id", id, "tab", l[0]),
                        "Delete this meeting? This can't be undone.").Set("style", "ghost").Set("sm", true));
                }
                else if (l[0] == "upcoming")
                    row.Add("actions", Ui.Post("Decline", "meetings", H("op", "decline", "meeting_id", id, "tab", l[0]),
                        "Decline this invitation? The organizer is told.").Set("style", "ghost").Set("sm", true));
                table.Add("rows", row);
            }
            table.Set("emptyState", Ui.Empty(l[3], l[4]));
            table.Set("pagination", Pagination(res, pg, "meetings?tab=" + l[0] + "&page="));
            tabs.Add("tabs", Ui.Tab("tab-" + l[0], l[1], l[0] == tab).Child(table));
        }
        return p.Add(Ui.Card("", "").Child(tabs));
    }

    private static async Task<Page> MeetingAction(Ctx ctx, MeetHourClient? c)
    {
        var op = ctx.Param("op");
        var back = "meetings?tab=" + ctx.Param("tab", "upcoming");
        if (c == null) return new Page("meetings", "", "").Redirect("meetings");
        var id = ctx.Param("meeting_id");
        JsonElement? res = null;
        switch (op)
        {
            case "decline":
            {
                // cancelMeeting declines an invitation; the API refuses it (403) for the organizer.
                var q = D("meeting_id", id);
                res = await ctx.Call("meetings.cancelMeeting", q, () => c.Meetings.CancelMeetingAsync(q));
                break;
            }
            case "delete":
            {
                var q = D("meeting_id", id);
                res = await ctx.Call("meetings.deleteMeeting", q, () => c.Meetings.DeleteMeetingAsync(q));
                break;
            }
            case "archive":
            {
                var q = D("id", ctx.Param("id"));
                res = await ctx.Call("meetings.archiveMeeting", q, () => c.Meetings.ArchiveMeetingAsync(q));
                break;
            }
            case "delete-occurrence":
            {
                var q = D("meeting_id", id, "occurrence_id", ctx.Param("occurrence_id"));
                res = await ctx.Call("meetings.deleteOccurrence", q, () => c.Meetings.DeleteOccurrenceAsync(q));
                back = "meetings?view=" + Enc(id);
                break;
            }
            case "update-occurrence":
            {
                var t = Time12(ctx.Param("time"));
                var q = D("meeting_id", id, "occurrence_id", ctx.Param("occurrence_id"), "meeting_date", Dmy(ctx.Param("date")),
                    "meeting_time", t[0], "meeting_meridiem", t[1], "timezone", ctx.Param("timezone"));
                res = await ctx.Call("meetings.updateOccurrence", q, () => c.Meetings.UpdateOccurrenceAsync(q));
                back = "meetings?view=" + Enc(id);
                break;
            }
        }
        FlashResult(ctx, res, "Done", J.Str(res, "message"));
        return new Page("meetings", "", "").Redirect(back);
    }

    private static async Task MeetingDetails(Ctx ctx, MeetHourClient c, Page p, string meetingId)
    {
        var q = D("meeting_id", meetingId);
        var res = await ctx.Call("meetings.viewMeeting", q, () => c.Meetings.ViewMeetingAsync(q));
        p.Action(Ui.Link("Back to meetings", "meetings").Set("style", "secondary"));
        if (res == null) return;
        var mt = J.Obj(res, "meeting", "data.meeting", "data");
        var settings = J.Obj(mt, "settings");
        var card = Ui.Card(J.Str(mt, "topic", "meeting_name"), "Meeting details");
        var kv = Ui.Kv();
        kv.Add("items", Ui.Item("Meeting ID", meetingId).Set("mono", true).Set("copy", meetingId));
        kv.Add("items", Ui.Item("Passcode", J.Str(mt, "passcode")).Set("mono", true));
        kv.Add("items", Ui.Item("Starts", When(J.Str(mt, "start_time", "meeting_date"))));
        kv.Add("items", Ui.Item("Time zone", J.Str(mt, "timezone")));
        kv.Add("items", Ui.Item("Duration", Duration(mt)));
        kv.Add("items", Ui.Item("Agenda", J.Str(mt, "agenda")));
        kv.Add("items", Ui.Item("Repeats", Recurring(mt)));
        var link = J.Str(mt, "joinURL", "join_url", "meeting_link", "url");
        if (link != "") kv.Add("items", Ui.Item("Join link", link).Set("href", link).Set("copy", link));
        kv.Add("items", Ui.Item("Organizer", J.Str(res, "organizer.name", "owner_name", "organizer.email")));
        string[][] tools =
        {
            new[] { "Whiteboard", "WHITE_BOARD" }, new[] { "LivePad", "LIVEPAD" }, new[] { "Presentation mode", "PRESENTATION_MODE" },
            new[] { "Share audio", "SHARE_AUDIO" }, new[] { "Share video", "SHARE_VIDEO" }, new[] { "Guest join", "ALLOW_GUEST" },
            new[] { "Lobby", "ENABLE_LOBBY" }, new[] { "Join anytime", "JOIN_ANYTIME" },
        };
        foreach (var t in tools) kv.Add("items", Ui.Item(t[0], OnOff(settings, t[1])));
        card.Child(kv);
        var buttons = Ui.Buttons()
            .Add("items", Ui.Link("Join", "join?meeting_id=" + Enc(meetingId) + PcodeParam(mt)))
            .Add("items", Ui.Link("Analytics", "analytics?meeting_id=" + Enc(meetingId)).Set("style", "secondary"));
        if (IsOrganizer(ctx, mt))
            buttons.Add("items", Ui.Link("Edit", "schedule?meeting_id=" + Enc(meetingId)).Set("style", "secondary"))
                .Add("items", Ui.Post("Archive", "meetings", H("op", "archive", "id", J.Str(mt, "id")), "Archive this meeting?").Set("style", "ghost"))
                .Add("items", Ui.Post("Delete", "meetings", H("op", "delete", "meeting_id", meetingId), "Delete this meeting? This can't be undone.").Set("style", "ghost"));
        else
            buttons.Add("items", Ui.Post("Decline", "meetings", H("op", "decline", "meeting_id", meetingId), "Decline this invitation? The organizer is told.").Set("style", "ghost"));
        card.Child(buttons);
        p.Add(card);

        var attendees = J.List(res, "meeting_attendees", "data.meeting_attendees");
        if (attendees.Count > 0)
        {
            var t = Ui.Table("Attendee", "E-mail", "Role");
            foreach (var a in attendees)
            {
                var row = Ui.Row();
                row.Add("cells", Ui.Cell(J.Str(a, "name", "first_name", "firstname")));
                row.Add("cells", Ui.Cell(J.Str(a, "email")));
                row.Add("cells", Ui.Cell("").Set("badge", J.Truthy(J.At(a, "is_host")) || J.Str(a, "role").Equals("moderator", StringComparison.OrdinalIgnoreCase) ? "Moderator" : "Participant"));
                t.Add("rows", row);
            }
            p.Add(Ui.Card("Attendees", "").Child(t));
        }

        var occ = J.List(res, "occurrences", "data.occurrences");
        if (occ.Count > 0)
        {
            var editing = ctx.Param("occurrence");
            var t = Ui.Table("Occurrence", "Starts", "");
            foreach (var o in occ)
            {
                var oid = J.Str(o, "occurrence_id", "id");
                var row = Ui.Row();
                row.Add("cells", Ui.Cell(oid).Set("mono", true));
                row.Add("cells", Ui.Cell(When(J.Str(o, "start_time", "occurrence_date", "meeting_date", "date"))));
                row.Add("actions", Ui.Link("Edit this occurrence", "meetings?view=" + Enc(meetingId) + "&occurrence=" + Enc(oid))
                    .Set("style", "secondary").Set("sm", true));
                row.Add("actions", Ui.Post("Delete this occurrence", "meetings",
                    H("op", "delete-occurrence", "meeting_id", meetingId, "occurrence_id", oid),
                    "Delete this occurrence? The rest of the series stays.").Set("style", "ghost").Set("sm", true));
                t.Add("rows", row);
            }
            var card2 = Ui.Card("Occurrences", "Recurring meeting").Child(t);
            if (editing != "")
            {
                var f = Ui.Form("meetings", "post", "Save this occurrence");
                f.Add("items", Ui.Field("hidden", "op", "", "update-occurrence"));
                f.Add("items", Ui.Field("hidden", "meeting_id", "", meetingId));
                f.Add("items", Ui.Field("hidden", "occurrence_id", "", editing));
                f.Add("items", Ui.FormRow()
                    .Add("items", Ui.Field("date", "date", "Date", "").Set("required", true))
                    .Add("items", Ui.Field("time", "time", "Time", "").Set("required", true))
                    .Add("items", Ui.Field("text", "timezone", "Time zone", J.Str(mt, "timezone")).Set("required", true)));
                card2.Child(Ui.Text("Edit occurrence " + editing));
                card2.Child(f);
            }
            p.Add(card2);
        }
    }

    // ==================================================================================================== Schedule

    public static async Task<Page> Schedule(Ctx ctx)
    {
        var c = await Client(ctx);
        var meetingId = ctx.Param("meeting_id");
        var editing = meetingId != "";
        var p = new Page("schedule", "Schedule", "Create a meeting now, or schedule one for later.");
        if (c == null) return p.Add(Ui.NotConnected());
        if (ctx.IsPost)
        {
            var body = MeetingBody(ctx);
            JsonElement? res;
            if (editing)
            {
                body["meeting_id"] = meetingId;
                res = await ctx.Call("meetings.editMeeting", body, () => c.Meetings.EditMeetingAsync(body));
            }
            else res = await ctx.Call("meetings.scheduleMeeting", body, () => c.Meetings.ScheduleMeetingAsync(body));
            if (res != null)
            {
                var d = J.Obj(res, "data", "meeting");
                var id = J.Str(d, "meeting_id");
                if (id == "") id = editing ? meetingId : J.Str(res, "meeting_id");
                var card = Ui.Card("", "");
                card.Child(Ui.Alert("success", editing ? "Meeting updated" : "Meeting scheduled", "Share the link or choose how to join."));
                var kv = Ui.Kv();
                var name = J.Str(d, "topic", "meeting_name");
                kv.Add("items", Ui.Item("Meeting name", name == "" ? ctx.Param("meeting_name") : name));
                kv.Add("items", Ui.Item("Meeting ID", id).Set("mono", true).Set("copy", id));
                kv.Add("items", Ui.Item("Passcode", ctx.Param("passcode", J.Str(d, "passcode"))).Set("mono", true));
                var link = J.Str(d, "joinURL", "join_url", "meeting_link");
                if (link == "") link = "https://" + ConferenceDomain + "/" + id + (J.Str(d, "pcode") == "" ? "" : "?pcode=" + J.Str(d, "pcode"));
                kv.Add("items", Ui.Item("Join link", link).Set("href", link).Set("copy", link));
                card.Child(kv);
                card.Child(Ui.Buttons()
                    .Add("items", Ui.Link("Choose how to join", "join?meeting_id=" + Enc(id) + PcodeParam(d)))
                    .Add("items", Ui.Link("View meeting", "meetings?view=" + Enc(id)).Set("style", "secondary"))
                    .Add("items", Ui.Link("Schedule another", "schedule").Set("style", "secondary")));
                return p.Add(card);
            }
        }
        var start = DateTime.Now.AddHours(1);
        var v = new Dictionary<string, string>
        {
            ["meeting_name"] = "",
            ["passcode"] = Random.Shared.Next(100000, 1000000).ToString(CultureInfo.InvariantCulture),
            ["agenda"] = "",
            ["date"] = start.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            ["time"] = start.ToString("HH", CultureInfo.InvariantCulture) + ":00",
            ["duration_hr"] = "1",
            ["duration_min"] = "0",
            ["timezone"] = "UTC",
            ["recurring_type"] = "",
            ["repeat_interval"] = "1",
            ["endBy"] = "END_DATETIME",
            ["end_date_time"] = "",
            ["end_times"] = "5",
            ["monthlyByDay"] = "1",
        };
        var chosenDays = new List<string>();
        var settings = J.Obj(null);
        if (editing)
        {
            p.Set("subtitle", "Edit the meeting and save it.");
            var q = D("meeting_id", meetingId);
            var res = await ctx.Call("meetings.viewMeeting", q, () => c.Meetings.ViewMeetingAsync(q));
            var mt = J.Obj(res, "meeting", "data.meeting", "data");
            settings = J.Obj(mt, "settings");
            v["meeting_name"] = J.Str(mt, "topic", "meeting_name");
            v["passcode"] = J.Str(mt, "passcode");
            v["agenda"] = J.Str(mt, "agenda");
            var st = J.Str(mt, "start_time");
            if (st.Length >= 16) { v["date"] = st[..10]; v["time"] = st.Substring(11, 5); }
            v["timezone"] = J.Str(mt, "timezone") == "" ? "UTC" : J.Str(mt, "timezone");
            var minutes = Minutes(mt);
            v["duration_hr"] = (minutes / 60).ToString(CultureInfo.InvariantCulture);
            v["duration_min"] = (minutes % 60 / 15 * 15).ToString(CultureInfo.InvariantCulture);
            // Keep the recurrence: an edit without it turns the series into a one-time meeting.
            if (J.Truthy(J.At(mt, "is_recurring")))
            {
                v["recurring_type"] = RecurrenceKey(J.Str(mt, "recurrence_type", "recurring_type"));
                v["repeat_interval"] = J.Str(mt, "repeat_interval") == "" ? "1" : J.Str(mt, "repeat_interval");
                if (J.Str(mt, "end_times") != "") { v["endBy"] = "END_TIMES"; v["end_times"] = J.Str(mt, "end_times"); }
                else if (J.Str(mt, "end_date_time").Length >= 10) v["end_date_time"] = J.Str(mt, "end_date_time")[..10];
                if (J.Str(mt, "monthly_day") != "") v["monthlyByDay"] = J.Str(mt, "monthly_day");
                chosenDays = J.Str(mt, "weekly_days").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
            }
        }
        if (ctx.IsPost)
        {
            foreach (var k in v.Keys.ToList()) v[k] = ctx.Param(k, v[k]);
            chosenDays = ctx.Params("weeklyWeekDays");
        }

        var tz = await ctx.Call("utility.getTimezones", new { }, () => c.Utility.GetTimezonesAsync());
        var tzOptions = J.List(tz, "timezones").Select(t => Ui.Option(J.Str(t, "value", "tz", "timezone", "name"), J.Str(t, "name", "label", "value"))).ToList();
        if (tzOptions.Count == 0) tzOptions.Add(Ui.Option(v["timezone"], v["timezone"]));
        var cq = D("limit", 100, "page", 1);
        var contacts = await ctx.Call("contacts.listContacts", cq, () => c.Contacts.ListContactsAsync(cq));

        var f = Ui.Form(editing ? "schedule?meeting_id=" + Enc(meetingId) : "schedule", "post", editing ? "Save meeting" : "Schedule a meeting");
        f.Set("cancel", "meetings");
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "meeting_name", "Meeting name", v["meeting_name"]).Set("required", true).Set("placeholder", "Weekly sync"))
            .Add("items", Ui.Field("text", "passcode", "Passcode", v["passcode"]).Set("required", !editing).Set("minlength", 6)));
        f.Add("items", Ui.Field("textarea", "agenda", "Agenda", v["agenda"]));
        var hours = Enumerable.Range(0, 13).Select(h => Ui.Option(h.ToString(CultureInfo.InvariantCulture), h + " h")).ToList();
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("date", "date", "Date", v["date"]).Set("required", true))
            .Add("items", Ui.Field("time", "time", "Time", v["time"]).Set("required", true))
            .Add("items", Ui.Select("duration_hr", "Hours", v["duration_hr"], hours))
            .Add("items", Ui.Select("duration_min", "Minutes", v["duration_min"], Ui.Options("0", "0 min", "15", "15 min", "30", "30 min", "45", "45 min")))
            .Add("items", Ui.Select("timezone", "Time zone", v["timezone"], tzOptions)));

        var people = Ui.Fieldset("Participants and moderators");
        var cl = J.List(contacts, "contacts");
        if (cl.Count == 0) people.Set("hint", "No contacts yet. Add some on the Contacts page to invite them.");
        else
        {
            var attend = Ui.Checks().Set("label", "Participants");
            var hosts = Ui.Checks().Set("label", "Moderators");
            var chosenA = ctx.Params("attend");
            var chosenH = ctx.Params("hostusers");
            foreach (var ct in cl)
            {
                var id = J.Str(ct, "id");
                var name = (J.Str(ct, "firstname", "first_name") + " " + J.Str(ct, "lastname", "last_name")).Trim();
                var label = name == "" ? J.Str(ct, "email") : name + " (" + J.Str(ct, "email") + ")";
                attend.Add("items", Ui.Check("attend", id, label, chosenA.Contains(id)));
                hosts.Add("items", Ui.Check("hostusers", id, label, chosenH.Contains(id)));
            }
            people.Add("items", attend).Add("items", hosts);
        }
        f.Add("items", people);

        var rep = Ui.Fieldset("Repeat");
        rep.Add("items", Ui.FormRow()
            .Add("items", Ui.Select("recurring_type", "Repeats", v["recurring_type"],
                Ui.Options("", "Does not repeat", "daily", "Daily", "weekly", "Weekly", "monthly", "Monthly")))
            .Add("items", Ui.Field("number", "repeat_interval", "Every", v["repeat_interval"]).Set("min", 1).Set("max", 15))
            .Add("items", Ui.Select("endBy", "Ends", v["endBy"],
                Ui.Options("END_DATETIME", "On a date", "END_TIMES", "After a number of times")))
            .Add("items", Ui.Field("date", "end_date_time", "End date", v["end_date_time"]))
            .Add("items", Ui.Field("number", "end_times", "Times", v["end_times"]).Set("min", 1)));
        var days = Ui.Checks().Set("label", "Weekdays (weekly)");
        string[] names = { "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat" };
        for (var i = 0; i < 7; i++)
            days.Add("items", Ui.Check("weeklyWeekDays", (i + 1).ToString(CultureInfo.InvariantCulture), names[i], chosenDays.Contains((i + 1).ToString(CultureInfo.InvariantCulture))));
        rep.Add("items", days);
        rep.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("number", "monthlyByDay", "Day of month (monthly)", v["monthlyByDay"]).Set("min", 1).Set("max", 31)));
        rep.Set("hint", "Weekly needs at least one weekday. An end date can be at most 3 months ahead.");
        f.Add("items", rep);

        var post = ctx.IsPost;
        var opts = ctx.Params("options");
        bool On(string key) => J.Truthy(J.At(settings, key));
        var o = Ui.Fieldset("Options");
        o.Add("items", Ui.Checks()
            .Add("items", Ui.Check("options", "ALLOW_GUEST", "Guest join", post ? opts.Contains("ALLOW_GUEST") : !editing || On("ALLOW_GUEST")))
            .Add("items", Ui.Check("options", "ENABLE_LOBBY", "Lobby", post ? opts.Contains("ENABLE_LOBBY") : On("ENABLE_LOBBY")))
            .Add("items", Ui.Check("options", "JOIN_ANYTIME", "Join anytime", post ? opts.Contains("JOIN_ANYTIME") : !editing || On("JOIN_ANYTIME")))
            .Add("items", Ui.Check("enable_visitors_mode", "1", "Visitors mode", post && ctx.Param("enable_visitors_mode") != ""))
            .Add("items", Ui.Check("send_calendar_invite", "1", "Send calendar invite", !post || ctx.Param("send_calendar_invite") != "")));
        o.Add("items", Ui.FormRow().Add("items", Ui.Select("default_recording_storage", "Recording storage",
            ctx.Param("default_recording_storage", "Local"), Ui.Options("Local", "Meet Hour cloud", "Dropbox", "Dropbox", "OneDrive", "OneDrive", "Custom", "Custom (S3)"))));
        f.Add("items", o);

        var tools = Ui.Fieldset("Meeting tools");
        tools.Add("items", Ui.Checks()
            .Add("items", Ui.Check("options", "WHITE_BOARD", "Whiteboard", post ? opts.Contains("WHITE_BOARD") : !editing || On("WHITE_BOARD")))
            .Add("items", Ui.Check("options", "LIVEPAD", "LivePad", post ? opts.Contains("LIVEPAD") : !editing || On("LIVEPAD")))
            .Add("items", Ui.Check("presentation_mode", "1", "Presentation mode", post ? ctx.Param("presentation_mode") != "" : !editing || OnOff(settings, "PRESENTATION_MODE") == "On"))
            .Add("items", Ui.Check("share_audio", "1", "Share audio", post ? ctx.Param("share_audio") != "" : !editing || OnOff(settings, "SHARE_AUDIO") == "On"))
            .Add("items", Ui.Check("share_video", "1", "Share video", post ? ctx.Param("share_video") != "" : !editing || OnOff(settings, "SHARE_VIDEO") == "On")));
        tools.Set("hint", "Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video in the meeting.");
        f.Add("items", tools);
        return p.Add(Ui.Card(editing ? "Edit meeting " + meetingId : "New meeting", "").Child(f));
    }

    /// <summary>The scheduleMeeting / editMeeting body from the form.</summary>
    private static Dictionary<string, object?> MeetingBody(Ctx ctx)
    {
        var t = Time12(ctx.Param("time"));
        var b = D("meeting_name", ctx.Param("meeting_name"), "passcode", ctx.Param("passcode"), "agenda", ctx.Param("agenda"),
            "meeting_date", Dmy(ctx.Param("date")), "meeting_time", t[0], "meeting_meridiem", t[1],
            "duration_hr", ctx.IntParam("duration_hr", 1), "duration_min", ctx.IntParam("duration_min", 0),
            "timezone", ctx.Param("timezone", "UTC"), "attend", Ints(ctx.Params("attend")), "hostusers", Ints(ctx.Params("hostusers")),
            "options", ctx.Params("options"),
            "presentation_mode", ctx.Param("presentation_mode") == "" ? 0 : 1,
            "share_audio", ctx.Param("share_audio") == "" ? 0 : 1,
            "share_video", ctx.Param("share_video") == "" ? 0 : 1,
            "enable_visitors_mode", ctx.Param("enable_visitors_mode") == "" ? 0 : 1,
            "send_calendar_invite", ctx.Param("send_calendar_invite") == "" ? 0 : 1,
            "default_recording_storage", ctx.Param("default_recording_storage", "Local"));
        var type = ctx.Param("recurring_type");
        if (type != "")
        {
            b["is_recurring"] = 1;
            b["recurring_type"] = type;
            b["repeat_interval"] = ctx.IntParam("repeat_interval", 1);
            var endBy = ctx.Param("endBy", "END_DATETIME");
            b["endBy"] = endBy;
            if (endBy == "END_TIMES") b["end_times"] = ctx.IntParam("end_times", 5);
            else b["end_date_time"] = Dmy(ctx.Param("end_date_time"));
            if (type == "weekly") b["weeklyWeekDays"] = Ints(ctx.Params("weeklyWeekDays"));
            if (type == "monthly") { b["monthlyBy"] = "BYMONTHDAY"; b["monthlyByDay"] = ctx.IntParam("monthlyByDay", 1); }
        }
        return b;
    }

    // ==================================================================================================== Join

    public static async Task<Page> Join(Ctx ctx)
    {
        var p = new Page("join", "Join", "Choose a meeting and how you want to join.");
        var meetingId = ctx.Param("meeting_id");
        if (meetingId.StartsWith("http", StringComparison.Ordinal))
        {
            var path = Regex.Replace(meetingId, "^https?://[^/]+/", "");
            meetingId = path.Contains('?') ? path[..path.IndexOf('?')] : path;
        }
        var asRole = ctx.Param("as");
        var c = await Client(ctx);
        if (meetingId != "" && asRole != "")
        {
            var jwt = "";
            var pcode = ctx.Param("pcode");
            if (c != null && pcode == "")
            {
                var q = D("meeting_id", meetingId);
                var view = await ctx.Call("meetings.viewMeeting", q, () => c.Meetings.ViewMeetingAsync(q));
                pcode = J.Str(view, "meeting.pcode", "data.meeting.pcode", "meeting.encrypted_passcode");
            }
            if (asRole != "guest")
            {
                if (c == null) p.Add(Ui.NotConnected());
                else
                {
                    var q = D("meeting_id", meetingId);
                    if (asRole == "participant") q["contact_id"] = ctx.Param("contact_id");
                    var res = await ctx.Call("meetings.generateJwt", q, () => c.Meetings.GenerateJwtAsync(q));
                    jwt = J.Str(res, "jwt", "data.jwt");
                }
            }
            if (ctx.Conn.ApiKey == "")
                p.Add(Ui.Alert("warning", "No API key", "Set MEETHOUR_API_KEY (or the API key in Settings) to load the conference script."));
            if (asRole == "guest" || jwt != "")
            {
                p.Add(Ui.Make("conference").Set("domain", ConferenceDomain).Set("room", meetingId).Set("jwt", jwt)
                    .Set("pcode", pcode).Set("apiKey", ctx.Conn.ApiKey).Set("script", ConferenceScript + "?apiKey=" + Enc(ctx.Conn.ApiKey)));
            }
            return p.Add(Ui.Buttons().Add("items", Ui.Link("Join another meeting", "join").Set("style", "secondary")));
        }
        var f = Ui.Form("join", "get", "Join");
        f.Add("items", Ui.Field("text", "meeting_id", "Meeting ID or join link", meetingId).Set("required", true).Set("placeholder", "MH1234567890"));
        if (ctx.Param("pcode") != "") f.Add("items", Ui.Field("hidden", "pcode", "", ctx.Param("pcode")));
        f.Add("items", Ui.Select("as", "Join as", "moderator",
            Ui.Options("moderator", "Moderator (JWT for your account)", "participant", "Participant (JWT for a contact)", "guest", "Guest (no JWT)")));
        var contactOptions = new List<Ui.C> { Ui.Option("", "Choose a contact") };
        if (c != null)
        {
            var cq = D("limit", 100, "page", 1);
            var contacts = await ctx.Call("contacts.listContacts", cq, () => c.Contacts.ListContactsAsync(cq));
            contactOptions.AddRange(J.List(contacts, "contacts").Select(ct => Ui.Option(J.Str(ct, "id"), J.Str(ct, "email"))));
        }
        f.Add("items", Ui.Select("contact_id", "Contact (participant only)", ctx.Param("contact_id"), contactOptions));
        f.Set("hint", "Moderator and Participant call generateJwt on this server; Guest joins without a token.");
        if (c == null)
            p.Add(Ui.Alert("warning", "Not connected", "You can still join as a guest. Connect in Settings to join as moderator or participant.")
                .Set("href", "settings").Set("linkLabel", "Open Settings"));
        return p.Add(Ui.Card("Meeting", "").Child(f));
    }

    // ==================================================================================================== Contacts

    public static async Task<Page> Contacts(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("contacts", "Contacts", "People you can invite to meetings.");
        if (c == null) return p.Add(Ui.NotConnected());
        if (ctx.IsPost) return await ContactAction(ctx, c);
        p.Action(Ui.Opens("Add contact", "add-contact"));
        var tab = ctx.Param("tab", "contacts");
        var search = ctx.Param("q");
        var page = Math.Max(1, ctx.IntParam("page", 1));
        JsonElement? res;
        if (search != "")
        {
            var q = D("search_string", search);
            res = await ctx.Call("contacts.searchContacts", q, () => c.Contacts.SearchContactsAsync(q));
        }
        else
        {
            var q = D("limit", PageSize, "page", page);
            res = await ctx.Call("contacts.listContacts", q, () => c.Contacts.ListContactsAsync(q));
        }
        var groups = await ctx.Call("contacts.listGroups", new { }, () => c.Contacts.ListGroupsAsync());
        var groupList = J.List(groups, "groups");

        var tabs = Ui.Tabs();
        var contactsTab = Ui.Tab("tab-contacts", "Contacts", tab != "groups");
        var sf = Ui.Form("contacts", "get", "Search").Set("inline", true);
        sf.Add("items", Ui.Field("search", "q", "Search contacts", search).Set("placeholder", "Name or e-mail"));
        contactsTab.Child(sf);
        var table = Ui.Table("Name", "E-mail", "Phone", "");
        table.Set("selectForm", "bulk-form");
        JsonElement? editingContact = null;
        var editId = ctx.Param("edit");
        foreach (var ct in J.List(res, "contacts"))
        {
            var id = J.Str(ct, "id");
            if (id == editId) editingContact = ct;
            var row = Ui.Row().Set("select", id);
            row.Add("cells", Ui.Cell((J.Str(ct, "firstname", "first_name") + " " + J.Str(ct, "lastname", "last_name")).Trim()));
            row.Add("cells", Ui.Cell(J.Str(ct, "email")));
            row.Add("cells", Ui.Cell(J.Str(ct, "phone")));
            row.Add("actions", Ui.Link("Edit", "contacts?edit=" + Enc(id) + "&page=" + page).Set("style", "secondary").Set("sm", true));
            row.Add("actions", Ui.Post("Delete", "contacts", H("op", "delete", "contact_id", id), "Delete this contact?").Set("style", "ghost").Set("sm", true));
            table.Add("rows", row);
        }
        table.Set("emptyState", Ui.Empty(search == "" ? "No contacts yet" : "No contacts match", "Add a contact to invite people to meetings."));
        if (search == "") table.Set("pagination", Pagination(res, page, "contacts?page="));
        contactsTab.Child(table);
        var groupOptions = groupList.Select(g => Ui.Option(J.Str(g, "id", "group_id"), J.Str(g, "name"))).ToList();
        if (groupOptions.Count > 0)
        {
            var bulk = Ui.Form("contacts", "post", "Add selected to group").Set("id", "bulk-form").Set("inline", true);
            bulk.Add("items", Ui.Field("hidden", "op", "", "add-to-group"));
            bulk.Add("items", Ui.Select("group_id", "Group", "", groupOptions));
            contactsTab.Child(bulk);
        }
        tabs.Add("tabs", contactsTab);

        var groupsTab = Ui.Tab("tab-groups", "Groups", tab == "groups");
        var gt = Ui.Table("Group", "Description", "");
        foreach (var g in groupList)
        {
            var gid = J.Str(g, "id", "group_id");
            var count = J.Str(g, "contacts_count", "total_contacts");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(g, "name")).Set("sub", count == "" ? "" : count + " contacts"));
            row.Add("cells", Ui.Cell(J.Str(g, "description")));
            row.Add("actions", Ui.Link("Members", "contacts?tab=groups&group=" + Enc(gid)).Set("style", "secondary").Set("sm", true));
            row.Add("actions", Ui.Post("Delete", "contacts", H("op", "delete-group", "group_id", gid), "Delete this group? Its contacts stay.")
                .Set("style", "ghost").Set("sm", true));
            gt.Add("rows", row);
        }
        gt.Set("emptyState", Ui.Empty("No groups yet", "Groups let you invite several contacts at once."));
        groupsTab.Child(gt);
        var gf = Ui.Form("contacts", "post", "Add group");
        gf.Add("items", Ui.Field("hidden", "op", "", "add-group"));
        gf.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "name", "Group name", "").Set("required", true))
            .Add("items", Ui.Field("text", "description", "Description", "")));
        groupsTab.Child(Ui.Text("New group").Set("heading", true)).Child(gf);

        var groupId = ctx.Param("group");
        if (groupId != "")
        {
            groupsTab.Set("selected", true);
            contactsTab.Set("selected", false);
            var q = D("group_id", groupId, "limit", 50, "page", 1);
            var members = await ctx.Call("contacts.listGroupContacts", q, () => c.Contacts.ListGroupContactsAsync(q));
            var gname = groupList.Where(g => J.Str(g, "id", "group_id") == groupId).Select(g => J.Str(g, "name")).FirstOrDefault() ?? "";
            var mt = Ui.Table("Member", "E-mail", "");
            foreach (var ct in J.List(members, "contacts", "group_contacts", "members"))
            {
                var id = J.Str(ct, "id", "contact_id");
                var row = Ui.Row();
                row.Add("cells", Ui.Cell((J.Str(ct, "firstname", "first_name") + " " + J.Str(ct, "lastname", "last_name")).Trim()));
                row.Add("cells", Ui.Cell(J.Str(ct, "email")));
                row.Add("actions", Ui.Post("Remove", "contacts", H("op", "remove-from-group", "group_id", groupId, "contact_id", id),
                    "Remove this contact from the group?").Set("style", "ghost").Set("sm", true));
                mt.Add("rows", row);
            }
            mt.Set("emptyState", Ui.Empty("No members", "Select contacts on the Contacts tab and add them to this group, or import a CSV."));
            var card = Ui.Card("Group: " + gname, "Members, CSV import and details").Child(mt);
            var imp = Ui.Form("contacts", "post", "Import CSV").Set("multipart", true);
            imp.Add("items", Ui.Field("hidden", "op", "", "import"));
            imp.Add("items", Ui.Field("hidden", "group_id", "", groupId));
            imp.Add("items", Ui.Field("file", "csv", "CSV file", "").Set("accept", ".csv,text/csv").Set("required", true)
                .Set("hint", "First row is the header: email, firstname, lastname, phone."));
            card.Child(imp);
            var eg = Ui.Form("contacts", "post", "Save group");
            eg.Add("items", Ui.Field("hidden", "op", "", "edit-group"));
            eg.Add("items", Ui.Field("hidden", "group_id", "", groupId));
            eg.Add("items", Ui.FormRow().Add("items", Ui.Field("text", "name", "Group name", gname).Set("required", true))
                .Add("items", Ui.Field("text", "description", "Description", "")));
            card.Child(eg);
            groupsTab.Child(card);
        }
        tabs.Add("tabs", groupsTab);
        p.Add(Ui.Card("", "").Child(tabs));
        p.Add(Ui.Modal("add-contact", "Add contact").Child(ContactForm(null)));
        if (editingContact != null) p.Add(Ui.Modal("edit-contact", "Edit contact").Set("open", true).Child(ContactForm(editingContact)));
        return p;
    }

    private static Ui.C ContactForm(JsonElement? ct)
    {
        var f = Ui.Form("contacts", "post", ct == null ? "Add contact" : "Save contact");
        f.Add("items", Ui.Field("hidden", "op", "", ct == null ? "add" : "edit"));
        if (ct != null) f.Add("items", Ui.Field("hidden", "contact_id", "", J.Str(ct, "id")));
        var sfx = ct == null ? "" : "-edit";
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "firstname", "First name", J.Str(ct, "firstname", "first_name")).Set("required", true).Set("id", "f-firstname" + sfx))
            .Add("items", Ui.Field("text", "lastname", "Last name", J.Str(ct, "lastname", "last_name")).Set("id", "f-lastname" + sfx)));
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("email", "email", "E-mail", J.Str(ct, "email")).Set("required", true).Set("id", "f-email" + sfx))
            .Add("items", Ui.Field("tel", "phone", "Phone", J.Str(ct, "phone")).Set("id", "f-phone" + sfx)));
        return f;
    }

    private static async Task<Page> ContactAction(Ctx ctx, MeetHourClient c)
    {
        var back = "contacts";
        JsonElement? res = null;
        switch (ctx.Param("op"))
        {
            case "add":
            {
                var q = D("firstname", ctx.Param("firstname"), "lastname", ctx.Param("lastname"), "email", ctx.Param("email"), "phone", ctx.Param("phone"));
                res = await ctx.Call("contacts.addContact", q, () => c.Contacts.AddContactAsync(q));
                break;
            }
            case "edit":
            {
                var q = D("contact_id", ctx.Param("contact_id"), "firstname", ctx.Param("firstname"), "lastname", ctx.Param("lastname"),
                    "email", ctx.Param("email"), "phone", ctx.Param("phone"));
                res = await ctx.Call("contacts.editContact", q, () => c.Contacts.EditContactAsync(q));
                break;
            }
            case "delete":
            {
                var q = D("contact_id", ctx.Param("contact_id"));
                res = await ctx.Call("contacts.deleteContact", q, () => c.Contacts.DeleteContactAsync(q));
                break;
            }
            case "add-to-group":
            {
                var q = D("group_id", ctx.Param("group_id"), "contact_id", Ints(ctx.Params("contact_id")));
                res = await ctx.Call("contacts.addContactsToGroup", q, () => c.Contacts.AddContactsToGroupAsync(q));
                back = "contacts?tab=groups&group=" + Enc(ctx.Param("group_id"));
                break;
            }
            case "remove-from-group":
            {
                var q = D("group_id", ctx.Param("group_id"), "contact_id", Ints(new List<string> { ctx.Param("contact_id") }));
                res = await ctx.Call("contacts.removeContactsFromGroup", q, () => c.Contacts.RemoveContactsFromGroupAsync(q));
                back = "contacts?tab=groups&group=" + Enc(ctx.Param("group_id"));
                break;
            }
            case "add-group":
            {
                var q = D("name", ctx.Param("name"), "description", ctx.Param("description"));
                res = await ctx.Call("contacts.addGroup", q, () => c.Contacts.AddGroupAsync(q));
                back = "contacts?tab=groups";
                break;
            }
            case "edit-group":
            {
                var q = D("group_id", ctx.Param("group_id"), "name", ctx.Param("name"), "description", ctx.Param("description"));
                res = await ctx.Call("contacts.editGroup", q, () => c.Contacts.EditGroupAsync(q));
                back = "contacts?tab=groups&group=" + Enc(ctx.Param("group_id"));
                break;
            }
            case "delete-group":
            {
                var q = D("group_id", ctx.Param("group_id"));
                res = await ctx.Call("contacts.deleteGroup", q, () => c.Contacts.DeleteGroupAsync(q));
                back = "contacts?tab=groups";
                break;
            }
            case "import":
            {
                var rows = Csv.Parse(await ctx.File("csv"));
                back = "contacts?tab=groups&group=" + Enc(ctx.Param("group_id"));
                if (rows.Count == 0)
                {
                    ctx.Flash("danger", "Nothing to import", "The CSV needs a header row and at least one contact.");
                    return new Page("contacts", "", "").Redirect(back);
                }
                var q = D("group_id", ctx.Param("group_id"), "contacts", rows);
                res = await ctx.Call("contacts.importGroupContacts", q, () => c.Contacts.ImportGroupContactsAsync(q));
                if (res != null)
                {
                    var added = J.Str(res, "data.added", "added");
                    ctx.Flash("success", "Imported", added == "" ? rows.Count + " rows sent. " + J.Str(res, "message")
                        : "Added " + added + ", created " + J.Str(res, "data.created", "created") + ", skipped " + J.Str(res, "data.skipped", "skipped") + ".");
                    return new Page("contacts", "", "").Redirect(back);
                }
                break;
            }
        }
        FlashResult(ctx, res, "Saved", J.Str(res, "message"));
        return new Page("contacts", "", "").Redirect(back);
    }

    // ==================================================================================================== Hosts

    private static readonly string[] HostPermissions =
    {
        "create_contact", "get_all_contacts", "get_own_contacts", "get_all_recordings", "get_own_recordings", "get_all_analytics",
        "get_own_analytics", "get_all_invoices", "get_own_invoice", "ui_settings", "theme_settings", "config_settings", "developer_settings",
    };

    public static async Task<Page> Hosts(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("hosts", "Hosts", "Licensed hosts on your subscription and what they may do.");
        if (c == null) return p.Add(Ui.NotConnected());
        if (ctx.IsPost)
        {
            var op = ctx.Param("op");
            JsonElement? res = null;
            var back = "hosts";
            if (op == "add")
            {
                var q = D("usercontact_id", ctx.Param("usercontact_id"), "subscription_id", ctx.Param("subscription_id", ctx.Conn.SubscriptionId));
                res = await ctx.Call("hosts.addHost", q, () => c.Hosts.AddHostAsync(q));
            }
            else if (op == "edit")
            {
                var q = D("host_id", ctx.Param("host_id"), "usercontact_id", ctx.Param("usercontact_id"));
                res = await ctx.Call("hosts.editHost", q, () => c.Hosts.EditHostAsync(q));
                back = "hosts?host=" + Enc(ctx.Param("host_id"));
            }
            else if (op == "delete")
            {
                var q = D("host_id", ctx.Param("host_id"));
                res = await ctx.Call("hosts.deleteHost", q, () => c.Hosts.DeleteHostAsync(q));
            }
            else if (op == "permissions")
            {
                var q = D("host_id", ctx.Param("host_id"));
                var on = ctx.Params("perm");
                foreach (var k in HostPermissions) q[k] = on.Contains(k) ? 1 : 0;
                res = await ctx.Call("hosts.saveHostPermissions", q, () => c.Hosts.SaveHostPermissionsAsync(q));
                back = "hosts?host=" + Enc(ctx.Param("host_id"));
            }
            FlashResult(ctx, res, "Saved", J.Str(res, "message"));
            return p.Redirect(back);
        }
        var list = await ctx.Call("hosts.listHosts", new { }, () => c.Hosts.ListHostsAsync());
        var t = Ui.Table("Host", "E-mail", "Status", "");
        foreach (var h in J.List(list, "hosts"))
        {
            var id = J.Str(h, "id", "host_id");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(h, "name", "contact.name", "firstname", "first_name")));
            row.Add("cells", Ui.Cell(J.Str(h, "email", "contact.email")));
            row.Add("cells", Ui.Cell("").Set("badge", J.Str(h, "status") == "" ? "Active" : J.Str(h, "status")));
            row.Add("actions", Ui.Link("Permissions", "hosts?host=" + Enc(id)).Set("style", "secondary").Set("sm", true));
            row.Add("actions", Ui.Post("Remove", "hosts", H("op", "delete", "host_id", id), "Remove this host? Their licence is freed.").Set("style", "ghost").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No hosts yet", "Add a contact as a host to give them a licence."));
        p.Add(Ui.Card("Hosts", "").Child(t));

        var cq = D("limit", 100, "page", 1, "exclude_hosts", 1);
        var contacts = await ctx.Call("contacts.listContacts", cq, () => c.Contacts.ListContactsAsync(cq));
        var contactOptions = J.List(contacts, "contacts").Select(ct => Ui.Option(J.Str(ct, "id"), J.Str(ct, "email"))).ToList();
        var f = Ui.Form("hosts", "post", "Add host");
        f.Add("items", Ui.Field("hidden", "op", "", "add"));
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Select("usercontact_id", "Contact", "", contactOptions).Set("required", true))
            .Add("items", Ui.Field("text", "subscription_id", "Subscription ID", ctx.Conn.SubscriptionId).Set("required", true)));
        f.Set("hint", contactOptions.Count == 0 ? "Add contacts first: a host is a contact with a licence." : "Each host uses one licence of your subscription.");
        p.Add(Ui.Card("Add host from contacts", "").Child(f));

        var hostId = ctx.Param("host");
        if (hostId != "")
        {
            await ctx.Call("hosts.listHostPermissions", new { }, () => c.Hosts.ListHostPermissionsAsync());
            var q = D("host_id", hostId);
            var perms = await ctx.Call("hosts.getHostPermissions", q, () => c.Hosts.GetHostPermissionsAsync(q));
            var current = J.Obj(perms, "data.permissions", "permissions", "data");
            var pf = Ui.Form("hosts", "post", "Save permissions");
            pf.Add("items", Ui.Field("hidden", "op", "", "permissions"));
            pf.Add("items", Ui.Field("hidden", "host_id", "", hostId));
            var checks = Ui.Checks();
            foreach (var k in HostPermissions) checks.Add("items", Ui.Check("perm", k, Humanize(k), J.Truthy(J.At(current, k))));
            pf.Add("items", Ui.Fieldset("Permissions").Add("items", checks));
            var card = Ui.Card("Permissions for host " + hostId, "").Child(pf);
            var ef = Ui.Form("hosts", "post", "Change contact");
            ef.Add("items", Ui.Field("hidden", "op", "", "edit"));
            ef.Add("items", Ui.Field("hidden", "host_id", "", hostId));
            ef.Add("items", Ui.Select("usercontact_id", "Contact", "", contactOptions.Select(o => Ui.Option(o.Str("value"), o.Str("label"))).ToList()).Set("id", "f-usercontact-edit"));
            card.Child(ef);
            p.Add(card);
        }
        return p;
    }

    // ==================================================================================================== Recordings

    public static async Task<Page> Recordings(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("recordings", "Recordings", "Cloud recordings of your meetings.");
        if (c == null) return p.Add(Ui.NotConnected());
        if (ctx.IsPost)
        {
            JsonElement? res;
            if (ctx.Param("op") == "storage")
            {
                var q = D("default_recording_storage", ctx.Param("default_recording_storage"));
                res = await ctx.Call("storage.saveDefaultStorage", q, () => c.Storage.SaveDefaultStorageAsync(q));
            }
            else
            {
                var q = D("recording_id", ctx.Param("recording_id"));
                res = await ctx.Call("recordings.deleteRecording", q, () => c.Recordings.DeleteRecordingAsync(q));
            }
            FlashResult(ctx, res, "Saved", J.Str(res, "message"));
            return p.Redirect("recordings");
        }
        var page = Math.Max(1, ctx.IntParam("page", 1));
        var play = ctx.Param("play");
        if (play != "")
        {
            var q = D("recording_id", play);
            var r = await ctx.Call("recordings.getRecording", q, () => c.Recordings.GetRecordingAsync(q));
            var url = J.Str(r, "data.recording_path", "data.url", "recording_path", "url", "data.download_url", "data.recording_url");
            var name = J.Str(r, "data.recording_name", "recording_name");
            var card = Ui.Card(name == "" ? "Recording " + play : name, "");
            if (url != "")
            {
                card.Child(Ui.Video(url));
                card.Child(Ui.Buttons().Add("items", Ui.Link("Download", url).Set("style", "secondary").Set("download", true)));
            }
            else if (r != null) card.Child(Ui.Text("This recording has no playable URL yet."));
            p.Add(card);
        }
        var lq = D("limit", PageSize, "page", page);
        var res2 = await ctx.Call("recordings.listRecordings", lq, () => c.Recordings.ListRecordingsAsync(lq));
        var t = Ui.Table("Meeting", "Date", "Size", "Duration", "");
        foreach (var r in J.List(res2, "recordings", "meeting_recordings"))
        {
            var id = J.Str(r, "id", "recording_id");
            var url = J.Str(r, "recording_path", "url", "download_url");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(r, "topic", "meeting_name", "recording_name")).Set("sub", J.Str(r, "meeting_id")).Set("subMono", true));
            row.Add("cells", Ui.Cell(J.Str(r, "recording_date", "created_at")));
            row.Add("cells", Ui.Cell(J.Str(r, "size", "recording_size", "file_size")));
            row.Add("cells", Ui.Cell(J.Str(r, "duration", "recording_duration")));
            row.Add("actions", Ui.Link("Play", "recordings?play=" + Enc(id)).Set("sm", true));
            if (url != "") row.Add("actions", Ui.Link("Download", url).Set("style", "secondary").Set("sm", true).Set("download", true));
            row.Add("actions", Ui.Post("Delete", "recordings", H("op", "delete", "recording_id", id), "Delete this recording? This can't be undone.")
                .Set("style", "ghost").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No recordings yet", "Record a meeting and it appears here."));
        t.Set("pagination", Pagination(res2, page, "recordings?page="));
        p.Add(Ui.Card("Recordings", "").Child(t));
        var f = Ui.Form("recordings", "post", "Save default storage").Set("inline", true);
        f.Add("items", Ui.Field("hidden", "op", "", "storage"));
        f.Add("items", Ui.Select("default_recording_storage", "Default storage", "Local",
            Ui.Options("Local", "Meet Hour cloud", "Dropbox", "Dropbox", "OneDrive", "OneDrive", "Custom", "Custom (S3)")));
        return p.Add(Ui.Card("Default recording storage", "Where new recordings are saved.").Child(f));
    }

    // ==================================================================================================== Transcriptions

    public static async Task<Page> Transcriptions(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("transcriptions", "Transcriptions", "Meeting transcripts and your transcription quota.");
        if (c == null) return p.Add(Ui.NotConnected());
        var quota = await ctx.Call("recordings.getTranscriptionQuota", new { }, () => c.Recordings.GetTranscriptionQuotaAsync());
        p.Add(Ui.Stats()
            .Add("items", Ui.Stat("Minutes used", J.Str(quota, "data.used_minutes", "data.used", "used_minutes", "used")))
            .Add("items", Ui.Stat("Minutes left", J.Str(quota, "data.remaining_minutes", "data.remaining", "remaining_minutes", "remaining")))
            .Add("items", Ui.Stat("Quota", J.Str(quota, "data.total_minutes", "data.quota", "total_minutes", "quota"))));
        var view = ctx.Param("view");
        if (view != "")
        {
            var q = D("transcription_id", view);
            var tr = await ctx.Call("recordings.viewTranscription", q, () => c.Recordings.ViewTranscriptionAsync(q));
            if (tr != null)
            {
                var text = J.Str(tr, "data.transcription", "data.text", "transcription", "text", "data.content");
                p.Add(Ui.Card("Transcript " + view, "").Child(Ui.Code(text == "" ? J.Pretty(J.At(tr, "data") ?? tr) : text)));
            }
        }
        var page = Math.Max(1, ctx.IntParam("page", 1));
        var lq = D("limit", PageSize, "page", page);
        var res = await ctx.Call("recordings.listTranscriptions", lq, () => c.Recordings.ListTranscriptionsAsync(lq));
        var t = Ui.Table("Meeting", "Date", "Language", "");
        foreach (var r in J.List(res, "transcriptions"))
        {
            var id = J.Str(r, "id", "transcription_id");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(r, "topic", "meeting_name", "title")).Set("sub", J.Str(r, "meeting_id")).Set("subMono", true));
            row.Add("cells", Ui.Cell(J.Str(r, "created_at", "date")));
            row.Add("cells", Ui.Cell(J.Str(r, "language", "lang")));
            row.Add("actions", Ui.Link("View", "transcriptions?view=" + Enc(id)).Set("style", "secondary").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No transcripts yet", "Turn on transcription in a meeting and the transcript appears here."));
        t.Set("pagination", Pagination(res, page, "transcriptions?page="));
        return p.Add(Ui.Card("Transcripts", "").Child(t));
    }

    // ==================================================================================================== Analytics

    public static async Task<Page> Analytics(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("analytics", "Analytics", "How your meetings are used.");
        if (c == null) return p.Add(Ui.NotConnected());
        var today = DateTime.Today;
        var from = ctx.Param("from_date", today.AddDays(-30).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
        var to = ctx.Param("to_date", today.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
        var f = Ui.Form("analytics", "get", "Apply").Set("inline", true);
        f.Add("items", Ui.Field("date", "from_date", "From", from));
        f.Add("items", Ui.Field("date", "to_date", "To", to));
        p.Add(Ui.Card("Date range", "").Child(f));

        var uq = D("from_date", from, "to_date", to);
        var usage = await ctx.Call("analytics.usageAnalytics", uq, () => c.Analytics.UsageAnalyticsAsync(uq));
        p.Add(Ui.Stats()
            .Add("items", Ui.Stat("Meetings", J.Str(usage, "data.total_meetings", "data.meetings", "total_meetings", "data.summary.total_meetings")))
            .Add("items", Ui.Stat("Minutes", J.Str(usage, "data.total_minutes", "data.minutes", "total_minutes", "data.summary.total_minutes")))
            .Add("items", Ui.Stat("Participants", J.Str(usage, "data.total_participants", "data.participants", "total_participants", "data.summary.total_participants"))));

        var meetingId = ctx.Param("meeting_id");
        if (meetingId != "")
        {
            var q = D("meeting_id", meetingId);
            var a = await ctx.Call("analytics.meetingAnalytics", q, () => c.Analytics.MeetingAnalyticsAsync(q));
            var a13 = await ctx.Call("analytics.meetingAnalyticsV13", q, () => c.Analytics.MeetingAnalyticsV13Async(q));
            var card = Ui.Card("Meeting " + meetingId, "meetingAnalytics and meetingAnalyticsV13").Child(KvFrom(J.Obj(a, "data")));
            if (a13 != null) card.Child(Ui.Code(J.Pretty(J.At(a13, "data") ?? a13)));
            p.Add(card);
        }

        var lq = D("limit", PageSize, "page", 1);
        var list = await ctx.Call("analytics.listAnalytics", lq, () => c.Analytics.ListAnalyticsAsync(lq));
        var t = AutoTable(J.List(list, "analytics", "meetings", "data"), new[]
        {
            new[] { "Meeting", "topic", "meeting_name" }, new[] { "Meeting ID", "meeting_id" }, new[] { "Date", "start_time", "date", "meeting_date" },
            new[] { "Participants", "participants", "total_participants", "participants_count" }, new[] { "Minutes", "duration", "minutes", "total_minutes" },
        });
        foreach (var row in t.Items("rows"))
        {
            var id = row.Str("id");
            if (id != "") row.Add("actions", Ui.Link("Details", "analytics?meeting_id=" + Enc(id) + "&from_date=" + from + "&to_date=" + to).Set("style", "secondary").Set("sm", true));
        }
        t.Set("emptyState", Ui.Empty("No meetings in this range", "Hold a meeting and its analytics appear here."));
        p.Add(Ui.Card("Per-meeting analytics", "").Child(t));

        var fq = D("from_date", from, "to_date", to, "limit", PageSize, "page", 1);
        var fb = await ctx.Call("analytics.meetingFeedback", fq, () => c.Analytics.MeetingFeedbackAsync(fq));
        var ft = AutoTable(J.List(fb, "feedback", "data", "ratings"), new[]
        {
            new[] { "Meeting", "topic", "meeting_name", "meeting_id" }, new[] { "Rating", "rating", "ratings" }, new[] { "Comment", "comment", "comments" },
            new[] { "From", "name", "participant", "email" }, new[] { "Date", "date", "created_at" },
        });
        ft.Set("emptyState", Ui.Empty("No feedback yet", "Ratings participants leave after a meeting appear here."));
        return p.Add(Ui.Card("Feedback", "").Child(ft));
    }

    // ==================================================================================================== Webinars

    public static async Task<Page> Webinars(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("webinars", "Webinars", "Webinars with registration, panelists and an audience.");
        if (c == null) return p.Add(Ui.NotConnected());
        if (ctx.IsPost)
        {
            var op = ctx.Param("op");
            JsonElement? res = null;
            var back = "webinars";
            if (op == "schedule")
            {
                var visitors = ctx.Param("visitors") != "";
                var q = D("title", ctx.Param("title"), "topic", ctx.Param("title"),
                    "startAt", ctx.Param("startAt").Replace('T', ' ') + ":00", "endAt", ctx.Param("endAt").Replace('T', ' ') + ":00",
                    "timezone", ctx.Param("timezone", "UTC"), "setup", D("visitors", visitors));
                if (visitors) q["visitorsToggleMode"] = "new-guests-only";
                // One person per line: name, e-mail, role.
                var people = new List<Dictionary<string, object?>>();
                foreach (var line in ctx.Param("people").Split('\n'))
                {
                    var parts = line.Trim().Split(',');
                    if (parts.Length >= 2 && parts[0].Trim() != "")
                        people.Add(D("name", parts[0].Trim(), "email", parts[1].Trim(), "role", parts.Length > 2 ? parts[2].Trim() : "panelist"));
                }
                if (people.Count > 0) q["people"] = people;
                if (ctx.Param("videoUrl") != "") { q["videoSource"] = "url"; q["videoUrl"] = ctx.Param("videoUrl"); }
                res = await ctx.Call("webinars.scheduleWebinar", q, () => c.Webinars.ScheduleWebinarAsync(q));
                var room = J.Str(res, "room", "data.room", "meeting.meeting_id");
                if (room != "") back = "webinars?room=" + Enc(room);
            }
            else if (op == "delete")
            {
                var q = D("room", ctx.Param("room"));
                res = await ctx.Call("webinars.deleteWebinar", q, () => c.Webinars.DeleteWebinarAsync(q));
            }
            else if (op == "registrant")
            {
                var q = D("room", ctx.Param("room"), "email", ctx.Param("email"), "first_name", ctx.Param("first_name"), "last_name", ctx.Param("last_name"));
                res = await ctx.Call("webinars.createRegistrant", q, () => c.Webinars.CreateRegistrantAsync(q));
                back = "webinars?room=" + Enc(ctx.Param("room"));
            }
            if (res == null && IsPlanError(ctx)) ctx.Flash("warning", "Webinars need the Webinar plan", ctx.LastError);
            else FlashResult(ctx, res, "Saved", J.Str(res, "message"));
            return p.Redirect(back);
        }
        var list = await ctx.Call("webinars.listWebinars", new { }, () => c.Webinars.ListWebinarsAsync());
        if (list == null && IsPlanError(ctx))
        {
            ctx.Alerts.Clear();
            return p.Add(Ui.Alert("warning", "Webinars need the Webinar plan", ctx.LastError)
                .Set("href", "https://portal.meethour.io/customer/subscription").Set("linkLabel", "Upgrade"));
        }
        var roomId = ctx.Param("room");
        if (roomId != "")
        {
            var q = D("room", roomId);
            var w = await ctx.Call("webinars.viewWebinar", q, () => c.Webinars.ViewWebinarAsync(q));
            var d = J.Obj(w, "schedule", "data.schedule", "data", "webinar");
            var title = J.Str(d, "title");
            if (title == "") title = J.Str(w, "meeting.topic", "data.title");
            var card = Ui.Card(title == "" ? "Webinar " + roomId : title, "");
            var kv = Ui.Kv();
            kv.Add("items", Ui.Item("Room", roomId).Set("mono", true).Set("copy", roomId));
            kv.Add("items", Ui.Item("Starts", When(J.Str(d, "startAt", "start_at", "start_time"))));
            kv.Add("items", Ui.Item("Ends", When(J.Str(d, "endAt", "end_at", "end_time"))));
            kv.Add("items", Ui.Item("Time zone", J.Str(d, "timezone")));
            var joinUrl = J.Str(w, "joinURL");
            if (joinUrl != "") kv.Add("items", Ui.Item("Join link", joinUrl).Set("href", joinUrl).Set("copy", joinUrl));
            card.Child(kv);
            var links = Ui.Kv();
            foreach (var role in new[] { "moderator", "panelist", "presenter", "participant", "visitor" })
            {
                var tq = D("room", roomId, "role", role);
                var tok = await ctx.Call("webinars.webinarToken", tq, () => c.Webinars.WebinarTokenAsync(tq));
                var url = J.Str(tok, "joinURL", "data.joinURL", "data.url", "url", "data.join_url");
                var token = J.Str(tok, "data.token", "token", "data.jwt", "jwt");
                if (url == "" && token != "") url = "https://" + ConferenceDomain + "/" + roomId + "?jwt=" + token;
                links.Add("items", Ui.Item(Humanize(role), url).Set("href", url).Set("copy", url));
            }
            card.Child(Ui.Text("Role links").Set("heading", true)).Child(links);
            p.Add(card);

            var rq = D("room", roomId, "limit", 50);
            var regs = await ctx.Call("webinars.listRegistrants", rq, () => c.Webinars.ListRegistrantsAsync(rq));
            var rt = Ui.Table("Name", "E-mail", "Registered");
            foreach (var r in J.List(regs, "registrants", "data"))
            {
                var row = Ui.Row();
                row.Add("cells", Ui.Cell((J.Str(r, "first_name") + " " + J.Str(r, "last_name")).Trim()));
                row.Add("cells", Ui.Cell(J.Str(r, "email")));
                row.Add("cells", Ui.Cell(J.Str(r, "created_at", "registered_at")));
                rt.Add("rows", row);
            }
            rt.Set("emptyState", Ui.Empty("No registrants yet", "Share the visitor link or add a registrant."));
            var rf = Ui.Form("webinars", "post", "Add registrant");
            rf.Add("items", Ui.Field("hidden", "op", "", "registrant"));
            rf.Add("items", Ui.Field("hidden", "room", "", roomId));
            rf.Add("items", Ui.FormRow()
                .Add("items", Ui.Field("text", "first_name", "First name", "").Set("required", true))
                .Add("items", Ui.Field("text", "last_name", "Last name", ""))
                .Add("items", Ui.Field("email", "email", "E-mail", "").Set("required", true)));
            p.Add(Ui.Card("Registrants", "").Child(rt).Child(rf));
        }
        var t = Ui.Table("Webinar", "Starts", "Ends", "");
        foreach (var w in J.List(list, "webinars", "schedules", "data"))
        {
            var r = J.Str(w, "room", "meeting_id");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(w, "title", "topic")).Set("sub", r).Set("subMono", true));
            row.Add("cells", Ui.Cell(When(J.Str(w, "startAt", "start_at", "start_time"))));
            row.Add("cells", Ui.Cell(When(J.Str(w, "endAt", "end_at", "end_time"))));
            row.Add("actions", Ui.Link("View", "webinars?room=" + Enc(r)).Set("style", "secondary").Set("sm", true));
            row.Add("actions", Ui.Post("Delete", "webinars", H("op", "delete", "room", r), "Delete this webinar?").Set("style", "ghost").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No webinars yet", "Schedule one below."));
        p.Add(Ui.Card("Webinars", "").Child(t));

        var start = DateTime.Today.AddDays(1).AddHours(DateTime.Now.Hour);
        var f = Ui.Form("webinars", "post", "Schedule webinar");
        f.Add("items", Ui.Field("hidden", "op", "", "schedule"));
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("text", "title", "Title", "").Set("required", true))
            .Add("items", Ui.Field("text", "timezone", "Time zone", "UTC").Set("required", true)));
        f.Add("items", Ui.FormRow()
            .Add("items", Ui.Field("datetime-local", "startAt", "Starts", start.ToString("yyyy-MM-ddTHH:mm", CultureInfo.InvariantCulture)).Set("required", true))
            .Add("items", Ui.Field("datetime-local", "endAt", "Ends", start.AddHours(1).ToString("yyyy-MM-ddTHH:mm", CultureInfo.InvariantCulture)).Set("required", true)));
        f.Add("items", Ui.Field("textarea", "people", "People (one per line: name, e-mail, role)", "")
            .Set("placeholder", "Anna Lee, anna@example.com, panelist\nRaj Kumar, raj@example.com, presenter")
            .Set("hint", "Roles: moderator, panelist, presenter, participant."));
        f.Add("items", Ui.Field("url", "videoUrl", "Video URL (optional)", "").Set("hint", "A pre-recorded video to play instead of a live stage."));
        f.Add("items", Ui.Checks().Add("items", Ui.Check("visitors", "1", "Visitors mode (large audience)", true)));
        return p.Add(Ui.Card("Schedule a webinar", "").Child(f));
    }

    private static bool IsPlanError(Ctx ctx)
    {
        var e = ctx.LastError.ToLowerInvariant();
        return ctx.LastStatus is 403 or 402 || e.Contains("plan") || e.Contains("upgrade") || e.Contains("subscription");
    }

    // ==================================================================================================== Subscription

    public static async Task<Page> Subscription(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("subscription", "Subscription", "Your plan, licences and billing.");
        if (c == null) return p.Add(Ui.NotConnected());
        if (ctx.IsPost)
        {
            JsonElement? res = null;
            switch (ctx.Param("op"))
            {
                case "quantity":
                {
                    var q = D("qty", ctx.IntParam("qty", 1));
                    res = await ctx.Call("subscriptions.updateLicenceQuantity", q, () => c.Subscriptions.UpdateLicenceQuantityAsync(q));
                    break;
                }
                case "pause":
                {
                    var q = D("months", ctx.IntParam("months", 1));
                    res = await ctx.Call("subscriptions.pauseSubscription", q, () => c.Subscriptions.PauseSubscriptionAsync(q));
                    break;
                }
                case "resume":
                    res = await ctx.Call("subscriptions.resumeSubscription", new { }, () => c.Subscriptions.ResumeSubscriptionAsync());
                    break;
                case "cancel":
                {
                    var q = D("cancel_type", ctx.Param("cancel_type", "end_of_term"));
                    res = await ctx.Call("subscriptions.cancelSubscription", q, () => c.Subscriptions.CancelSubscriptionAsync(q));
                    break;
                }
                case "cancel-change":
                    res = await ctx.Call("subscriptions.cancelScheduledChange", new { }, () => c.Subscriptions.CancelScheduledChangeAsync());
                    break;
                case "switch":
                {
                    var q = D("subscription_id", ctx.Param("subscription_id"));
                    res = await ctx.Call("subscriptions.switchSubscription", q, () => c.Subscriptions.SwitchSubscriptionAsync(q));
                    break;
                }
            }
            FlashResult(ctx, res, "Done", J.Str(res, "message"));
            return p.Redirect("subscription");
        }
        var mine = await ctx.Call("subscriptions.mySubscription", new { }, () => c.Subscriptions.MySubscriptionAsync());
        var features = await ctx.Call("account.getCurrentSubscriptionFeatures", new { }, () => c.Account.GetCurrentSubscriptionFeaturesAsync());
        var plan = J.Obj(mine, "data.subscription", "subscription", "data");
        p.Add(Ui.Stats()
            .Add("items", Ui.Stat("Plan", J.Str(plan, "subscription_name", "name", "plan_name", "plan.name")))
            .Add("items", Ui.Stat("Licences", J.Str(plan, "quantity", "licence_quantity", "licenses", "qty")))
            .Add("items", Ui.Stat("Status", J.Str(plan, "status", "subscription_status"))));
        p.Add(Ui.Card("Plan", "mySubscription").Child(KvFrom(plan)));
        var feat = Ui.Kv();
        var fo = J.Obj(features, "data.features", "features", "data");
        var n = 0;
        foreach (var e in fo.EnumerateObject())
        {
            if (e.Value.ValueKind is JsonValueKind.Object or JsonValueKind.Array || n++ >= 30) continue;
            var raw = J.Str(fo, e.Name);
            feat.Add("items", Ui.Item(Humanize(e.Name), e.Value.ValueKind is JsonValueKind.True or JsonValueKind.False || raw is "0" or "1"
                ? (J.Truthy(e.Value) ? "Yes" : "No") : raw));
        }
        if (n == 0)
            foreach (var f in J.List(features, "features", "data"))
                feat.Add("items", Ui.Item(J.Str(f, "name", "feature", "value"), J.Str(f, "value", "enabled", "status")));
        p.Add(Ui.Card("Features", "getCurrentSubscriptionFeatures").Child(feat));

        var all = await ctx.Call("subscriptions.listUserSubscriptions", new { }, () => c.Subscriptions.ListUserSubscriptionsAsync());
        var t = Ui.Table("Subscription", "Plan", "Status", "");
        foreach (var s in J.List(all, "subscriptions", "data"))
        {
            var id = J.Str(s, "id", "subscription_id");
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(id).Set("mono", true));
            row.Add("cells", Ui.Cell(J.Str(s, "subscription_name", "name", "plan_name")));
            row.Add("cells", Ui.Cell("").Set("badge", J.Str(s, "status")));
            row.Add("actions", Ui.Post("Switch to this", "subscription", H("op", "switch", "subscription_id", id),
                "Switch your active subscription to " + id + "? New meetings use its licences.").Set("style", "secondary").Set("sm", true));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No other subscriptions", ""));
        p.Add(Ui.Card("Your subscriptions", "listUserSubscriptions").Child(t));

        var actions = Ui.Card("Billing actions", "These change your real subscription and billing.");
        var qty = J.Str(plan, "quantity", "licence_quantity", "qty");
        var qf = Ui.Form("subscription", "post", "Update licences").Set("inline", true).Set("confirm", "Change the number of licences? Your next invoice changes.");
        qf.Add("items", Ui.Field("hidden", "op", "", "quantity"));
        qf.Add("items", Ui.Field("number", "qty", "Licences", qty == "" ? "1" : qty).Set("min", 1));
        actions.Child(qf);
        var pf = Ui.Form("subscription", "post", "Pause").Set("inline", true).Set("confirm", "Pause your subscription? Meetings stop working until it resumes.");
        pf.Add("items", Ui.Field("hidden", "op", "", "pause"));
        pf.Add("items", Ui.Select("months", "Pause for", "1", Ui.Options("1", "1 month", "2", "2 months", "3", "3 months")));
        actions.Child(pf);
        var cf = Ui.Form("subscription", "post", "Cancel subscription").Set("inline", true).Set("danger", true)
            .Set("confirm", "Cancel your subscription? Paid features end as chosen.");
        cf.Add("items", Ui.Field("hidden", "op", "", "cancel"));
        cf.Add("items", Ui.Select("cancel_type", "When", "end_of_term", Ui.Options("end_of_term", "At the end of the term", "immediately", "Immediately")));
        actions.Child(cf);
        actions.Child(Ui.Buttons()
            .Add("items", Ui.Link("Preview refund", "subscription?preview=1").Set("style", "secondary"))
            .Add("items", Ui.Post("Resume", "subscription", H("op", "resume"), "Resume your subscription? Billing restarts.").Set("style", "secondary"))
            .Add("items", Ui.Post("Cancel scheduled change", "subscription", H("op", "cancel-change"), "Cancel the scheduled plan change?").Set("style", "secondary")));
        if (ctx.Param("preview") != "")
        {
            var r = await ctx.Call("subscriptions.refundPreview", new { }, () => c.Subscriptions.RefundPreviewAsync());
            if (r != null) actions.Child(Ui.Text("Refund preview").Set("heading", true)).Child(KvFrom(J.Obj(r, "data")));
        }
        return p.Add(actions);
    }

    // ==================================================================================================== Notifications

    private static readonly string[][] NotificationSettings =
    {
        new[] { "email_notification", "E-mail notifications" }, new[] { "participant_notify_email", "E-mail me when participants join" },
        new[] { "push_notification", "Push notifications" }, new[] { "sms_notification", "SMS notifications" },
    };

    public static async Task<Page> Notifications(Ctx ctx)
    {
        var c = await Client(ctx);
        var p = new Page("notifications", "Notifications", "What Meet Hour has told you.");
        if (c == null) return p.Add(Ui.NotConnected());
        if (ctx.IsPost)
        {
            JsonElement? res;
            if (ctx.Param("op") == "read")
            {
                var q = D("ids", Ints(ctx.Params("ids")), "all", 1);
                res = await ctx.Call("notifications.markNotificationsRead", q, () => c.Notifications.MarkNotificationsReadAsync(q));
            }
            else
            {
                var on = ctx.Params("settings");
                var q = new Dictionary<string, object?>();
                foreach (var s in NotificationSettings) q[s[0]] = on.Contains(s[0]) ? 1 : 0;
                res = await ctx.Call("notifications.saveNotificationSettings", q, () => c.Notifications.SaveNotificationSettingsAsync(q));
            }
            FlashResult(ctx, res, "Saved", J.Str(res, "message"));
            return p.Redirect("notifications");
        }
        var page = Math.Max(1, ctx.IntParam("page", 1));
        var lq = D("limit", 20, "page", page);
        var list = await ctx.Call("notifications.notificationCentre", lq, () => c.Notifications.NotificationCentreAsync(lq));
        var t = Ui.Table("Notification", "Received", "");
        var unread = new List<string>();
        foreach (var n in J.List(list, "notifications", "data"))
        {
            var isUnread = !J.Truthy(J.At(n, "is_read")) && !J.Truthy(J.At(n, "read_at")) && !J.Truthy(J.At(n, "read"));
            if (isUnread) unread.Add(J.Str(n, "id"));
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(J.Str(n, "title", "subject", "type")).Set("sub", J.Str(n, "message", "body", "description")));
            row.Add("cells", Ui.Cell(J.Str(n, "created_at", "date")));
            row.Add("cells", Ui.Cell("").Set("badge", isUnread ? "Unread" : "Read").Set("badgeKind", isUnread ? "warning" : "muted"));
            t.Add("rows", row);
        }
        t.Set("emptyState", Ui.Empty("No notifications", "Meet Hour's messages to you appear here."));
        t.Set("pagination", Pagination(list, page, "notifications?page="));
        var card = Ui.Card("Notification centre", unread.Count + " unread");
        card.Set("actions", new List<object> { Ui.Post("Mark all read", "notifications", H("op", "read"), "").Set("style", "secondary").Set("sm", true)
            .Set("multi", new Dictionary<string, List<string>> { ["ids"] = unread }) });
        p.Add(card.Child(t));

        var me = await ctx.Call("account.getUserDetails", new { }, () => c.Account.GetUserDetailsAsync());
        var f = Ui.Form("notifications", "post", "Save settings");
        f.Add("items", Ui.Field("hidden", "op", "", "settings"));
        var checks = Ui.Checks();
        foreach (var s in NotificationSettings)
            checks.Add("items", Ui.Check("settings", s[0], s[1], J.Truthy(J.At(me, "data." + s[0])) || J.Truthy(J.At(me, s[0]))).Set("switch", true));
        f.Add("items", checks);
        return p.Add(Ui.Card("Settings", "saveNotificationSettings").Child(f));
    }

    // ==================================================================================================== Webhooks

    public static Task<Page> Webhooks(Ctx ctx)
    {
        var p = new Page("webhooks", "Webhooks", "Events Meet Hour sends to this example.");
        var secret = ctx.Conn.WebhookSecret;
        if (ctx.IsPost)
        {
            if (ctx.Param("op") == "clear")
            {
                WebhookStore.Clear();
                ctx.Flash("success", "Cleared", "The event list is empty.");
            }
            else
            {
                var key = secret == "" ? "whsec_test" : secret;
                var body = "{\"event_type\":\"join_meeting\",\"event_id\":\"evt_test_" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                    + "\",\"timestamp\":\"" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture)
                    + "\",\"data\":{\"meeting_id\":\"MH0000000000\",\"attendee\":{\"name\":\"Test attendee\"}}}";
                WebhookStore.Receive(body, MeetHourWebhooks.ComputeSignature(body, key), key);
                ctx.Flash("success", "Test event sent", "A join_meeting event signed with " + (secret == "" ? "the test secret whsec_test" : "your webhook secret") + " was passed to the receiver.");
            }
            return Task.FromResult(p.Redirect("webhooks"));
        }
        var url = ctx.Origin + "/webhooks/receive";
        var setup = Ui.Card("Receiver", "Paste this URL in the portal: Developers > Webhook Setup.");
        var kv = Ui.Kv();
        kv.Add("items", Ui.Item("Receiver URL", url).Set("mono", true).Set("copy", url));
        kv.Add("items", Ui.Item("Signature header", MeetHourWebhooks.SignatureHeader + " (hex HMAC-SHA256 of the raw body)"));
        kv.Add("items", Ui.Item("Signing secret", secret == "" ? "Not set: add MEETHOUR_WEBHOOK_SECRET to .env. Events are rejected until then." : "Set (hidden)"));
        setup.Child(kv);
        setup.Child(Ui.Buttons()
            .Add("items", Ui.Post("Send a signed test event", "webhooks", H("op", "test"), "").Set("style", "secondary"))
            .Add("items", Ui.Post("Clear events", "webhooks", H("op", "clear"), "Clear the event list?").Set("style", "ghost")));
        if (ctx.Origin.Contains("localhost") || ctx.Origin.Contains("127.0.0.1"))
            setup.Child(Ui.Alert("warning", "Local URL", "Meet Hour can't reach localhost. Use a tunnel (for example ngrok or cloudflared) and paste its URL with /webhooks/receive."));
        p.Add(setup);
        var t = Ui.Table("Event", "Received", "Signature", "");
        var events = WebhookStore.All();
        var show = ctx.Param("event");
        WebhookStore.Event? shown = null;
        foreach (var e in events)
        {
            var row = Ui.Row();
            row.Add("cells", Ui.Cell(e.Type).Set("sub", e.EventId).Set("subMono", true));
            row.Add("cells", Ui.Cell(e.ReceivedAt));
            row.Add("cells", Ui.Cell("").Set("badge", e.Verified ? "Valid" : e.Reason).Set("badgeKind", e.Verified ? "success" : "danger"));
            row.Add("actions", Ui.Link("Payload", "webhooks?event=" + e.Seq).Set("style", "secondary").Set("sm", true));
            t.Add("rows", row);
            if (e.Seq.ToString(CultureInfo.InvariantCulture) == show) shown = e;
        }
        shown ??= events.FirstOrDefault();
        t.Set("emptyState", Ui.Empty("No events yet", "Events appear here as Meet Hour delivers them (last 50 are kept)."));
        p.Add(Ui.Card("Last 50 events", "").Child(t));
        if (shown != null) p.Add(Ui.Card("Payload: " + shown.Type, shown.ReceivedAt).Child(Ui.Code(shown.Payload)));
        ctx.Calls.Add(new Dictionary<string, object?>
        {
            ["method"] = "MeetHourWebhooks.VerifySignature / MeetHourWebhooks.ParseEvent",
            ["request"] = "POST " + url + "\n" + MeetHourWebhooks.SignatureHeader + ": <hex>",
            ["response"] = shown?.Payload ?? "",
            ["ok"] = true,
        });
        return Task.FromResult(p);
    }

    // ==================================================================================================== API Explorer

    public static async Task<Page> Explorer(Ctx ctx)
    {
        var p = new Page("explorer", "API Explorer", "Call any endpoint and see the raw request and response.");
        var name = ctx.Param("endpoint", "upcomingMeetings");
        var ep = EndpointCatalog.All.FirstOrDefault(e => e.Name == name) ?? EndpointCatalog.UpcomingMeetings;
        name = ep.Name;
        var groups = EndpointCatalog.All.GroupBy(e => e.Module).OrderBy(g => g.Key, StringComparer.Ordinal)
            .Select(g => (object)new Ui.C().Set("label", g.Key).Set("options", g.Select(e => Ui.Option(e.Name, e.Name).Set("selected", e.Name == name)).ToList()))
            .ToList();
        var pick = Ui.Form("explorer", "get", "Load").Set("inline", true);
        pick.Add("items", Ui.Field("select", "endpoint", "Endpoint", name).Set("groups", groups).Set("autosubmit", true));
        p.Add(Ui.Card("Endpoint", EndpointCatalog.All.Count + " endpoints from the SDK's endpoint table").Child(pick));

        var info = Ui.Kv();
        info.Add("items", Ui.Item("Method", ep.Module + "." + ep.Name).Set("mono", true));
        info.Add("items", Ui.Item("HTTP", ep.Http + " /" + (ep.Versioned ? "api/v1.2/" : "") + ep.Path).Set("mono", true));
        info.Add("items", Ui.Item("Required", string.Join(", ", ep.Required)));
        info.Add("items", Ui.Item("Optional", string.Join(", ", ep.Optional)));
        info.Add("items", Ui.Item("Needs a token", ep.Auth ? "Yes" : "No"));

        var template = new JsonObject();
        foreach (var f in ep.Required)
            if (!(ep.Module == "auth" && f is "client_id" or "client_secret")) template[f] = "";
        var body = ctx.IsPost ? ctx.Param("body") : J.Pretty(JsonSerializer.SerializeToElement(template));
        var form = Ui.Form("explorer?endpoint=" + Enc(name), "post", "Send");
        form.Add("items", Ui.Field("textarea", "body", "JSON body", body).Set("rows", 10).Set("mono", true)
            .Set("hint", ep.Module == "auth" ? "client_id and client_secret are filled in from Settings." : "Prefilled with the required fields."));
        p.Add(Ui.Card(ep.Name, "").Child(info).Child(form));

        if (!ctx.IsPost) return p;
        var c = ep.Auth ? await Client(ctx) : ctx.Conn.Anonymous();
        if (c == null) return p.Add(Ui.NotConnected());
        JsonObject parameters;
        try
        {
            parameters = JsonNode.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body) as JsonObject
                ?? throw new JsonException("The body must be a JSON object.");
        }
        catch (JsonException)
        {
            ctx.FieldErrors["body"] = "Not valid JSON. Check quotes, commas and braces.";
            return p;
        }
        if (ep.Module == "auth")
        {
            parameters.TryAdd("client_id", ctx.Conn.ClientId);
            parameters.TryAdd("client_secret", ctx.Conn.ClientSecret);
        }
        var redacted = parameters.DeepClone().AsObject();
        foreach (var k in new[] { "client_secret", "password", "refresh_token" })
            if (redacted.ContainsKey(k)) redacted[k] = "********";
        var res = await ctx.Call(ep.Module + "." + name + " via SendAsync", redacted, () => c.SendAsync(ep, parameters));
        var output = Ui.Card("Response", "HTTP " + (ctx.LastStatus == 0 ? "— (not sent)" : ctx.LastStatus.ToString(CultureInfo.InvariantCulture)));
        output.Child(Ui.Kv().Add("items", Ui.Item("Request", ep.Http + " " + c.BuildUrl(ep)).Set("mono", true)));
        output.Child(Ui.Code(ctx.Calls[^1]["response"]?.ToString() ?? ""));
        output.Set("badge", res != null ? "Success" : "Error").Set("badgeKind", res != null ? "success" : "danger");
        return p.Add(output);
    }

    // ==================================================================================================== helpers

    /// <summary>The connected SDK client, connecting with .env credentials on first use; null when not connected.</summary>
    private static async Task<MeetHourClient?> Client(Ctx ctx)
    {
        await ctx.Conn.AutoConnect(ctx);
        return ctx.Conn.Client;
    }

    /// <summary>A request body: D("meeting_id", id, "limit", 10).</summary>
    public static Dictionary<string, object?> D(params object?[] kv)
    {
        var output = new Dictionary<string, object?>();
        for (var i = 0; i + 1 < kv.Length; i += 2) output[(string)kv[i]!] = kv[i + 1];
        return output;
    }

    /// <summary>Hidden form fields for a POST button.</summary>
    private static Dictionary<string, string> H(params string[] kv)
    {
        var output = new Dictionary<string, string>();
        for (var i = 0; i + 1 < kv.Length; i += 2) output[kv[i]] = kv[i + 1];
        return output;
    }

    private static void FlashResult(Ctx ctx, JsonElement? res, string title, string message)
    {
        if (res != null) ctx.Flash("success", title, message == "" ? "The request succeeded." : message);
        else if (ctx.Alerts.Count > 0) ctx.Flash("danger", ctx.Alerts[0].Str("title"), ctx.Alerts[0].Str("text"));
    }

    private static string Enc(string? s) => Uri.EscapeDataString(s ?? "");

    private static string PcodeParam(JsonElement mt)
    {
        var pc = J.Str(mt, "pcode", "encrypted_passcode");
        return pc == "" ? "" : "&pcode=" + Enc(pc);
    }

    public static string Duration(JsonElement mt)
    {
        var min = Minutes(mt);
        if (min <= 0) return J.Str(mt, "duration");
        var h = min / 60;
        var m = min % 60;
        return (h > 0 ? h + " h" : "") + (m > 0 ? (h > 0 ? " " : "") + m + " min" : "");
    }

    public static int Minutes(JsonElement mt)
    {
        var h = J.Str(mt, "duration_hr");
        var m = J.Str(mt, "duration_min");
        if (h != "" || m != "") return (int.TryParse(h, out var hi) ? hi : 0) * 60 + (int.TryParse(m, out var mi) ? mi : 0);
        var d = J.Str(mt, "duration");
        if (d.Contains(':'))
        {
            var parts = d.Split(':');
            return int.TryParse(parts[0], out var a) && int.TryParse(parts[1], out var b) ? a * 60 + b : 0;
        }
        return int.TryParse(d, out var x) ? x : 0;
    }

    /// <summary>True when the signed-in user organizes the meeting (or when that can't be told).</summary>
    private static bool IsOrganizer(Ctx ctx, JsonElement mt)
    {
        var owner = J.Str(mt, "user_id", "owner_id");
        return owner == "" || ctx.Conn.UserId == "" || owner == ctx.Conn.UserId;
    }

    /// <summary>The API's recurrence_type (1/2/3 or a name) as the form's value.</summary>
    public static string RecurrenceKey(string type) => type switch
    {
        "1" => "daily",
        "2" => "weekly",
        "3" => "monthly",
        _ => type.ToLowerInvariant(),
    };

    private static string Recurring(JsonElement mt)
    {
        if (!J.Truthy(J.At(mt, "is_recurring"))) return "One-time";
        var t = J.Str(mt, "recurrence_type", "recurring_type");
        return t switch { "1" => "Daily", "2" => "Weekly", "3" => "Monthly", "" => "Recurring", _ => Humanize(t) };
    }

    /// <summary>Options the server treats as on when the key is missing (presentation mode, share audio, share video).</summary>
    private static readonly HashSet<string> OnByDefault = new() { "PRESENTATION_MODE", "SHARE_AUDIO", "SHARE_VIDEO" };

    private static string OnOff(JsonElement settings, string key)
    {
        var v = J.At(settings, key);
        if (v == null && OnByDefault.Contains(key)) return "On";
        if (v == null)
        {
            if (J.At(settings, "options") is { ValueKind: JsonValueKind.Array } opts && opts.EnumerateArray().Any(o => o.ToString() == key)) return "On";
            return "Off";
        }
        return J.Truthy(v) ? "On" : "Off";
    }

    public static string Humanize(string key)
    {
        var s = Regex.Replace(key.Replace('_', ' '), "([a-z])([A-Z])", "$1 $2").Trim().ToLowerInvariant();
        return s.Length == 0 ? s : char.ToUpperInvariant(s[0]) + s[1..];
    }

    /// <summary>"2026-12-24 10:00:00" -> "24 Dec 2026, 10:00 AM"; anything else is shown as it is.</summary>
    public static string When(string apiDateTime) =>
        Regex.IsMatch(apiDateTime, @"^\d{12,}$") // epoch milliseconds (webinar schedules)
            ? DateTimeOffset.FromUnixTimeMilliseconds(long.Parse(apiDateTime, CultureInfo.InvariantCulture)).UtcDateTime.ToString("d MMM yyyy, hh:mm tt", CultureInfo.InvariantCulture) + " UTC"
            : DateTime.TryParseExact(apiDateTime.Trim(), new[] { "yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm" }, CultureInfo.InvariantCulture, DateTimeStyles.None, out var t)
            ? t.ToString("d MMM yyyy, hh:mm tt", CultureInfo.InvariantCulture)
            : apiDateTime;

    /// <summary>"2026-12-24" -> "24-12-2026" (the API accepts d-m-Y).</summary>
    public static string Dmy(string isoDate) =>
        Regex.IsMatch(isoDate, @"^\d{4}-\d{2}-\d{2}$") ? isoDate[8..10] + "-" + isoDate[5..7] + "-" + isoDate[..4] : isoDate;

    /// <summary>"14:30" -> ["02:30", "PM"].</summary>
    public static string[] Time12(string hhmm)
    {
        var m = Regex.Match(hhmm, @"^(\d{1,2}):(\d{2})");
        if (!m.Success) return new[] { hhmm, "AM" };
        var h = int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture);
        var h12 = h % 12 == 0 ? 12 : h % 12;
        return new[] { h12.ToString("00", CultureInfo.InvariantCulture) + ":" + m.Groups[2].Value, h >= 12 ? "PM" : "AM" };
    }

    private static List<int> Ints(List<string> values) =>
        values.Select(v => int.TryParse(v.Trim(), out var i) ? (int?)i : null).Where(i => i != null).Select(i => i!.Value).ToList();

    private static Ui.C Pagination(JsonElement? res, int page, string hrefPrefix)
    {
        var last = int.TryParse(J.Str(res, "total_pages", "data.total_pages", "last_page", "data.last_page"), out var l) ? l : 1;
        var total = J.Str(res, "total_records", "data.total_records", "total", "data.total");
        return new Ui.C().Set("text", "Page " + page + " of " + Math.Max(last, 1) + (total == "" ? "" : " · " + total + " total"))
            .Set("prev", page > 1 ? hrefPrefix + (page - 1) : "")
            .Set("next", page < last ? hrefPrefix + (page + 1) : "");
    }

    /// <summary>A definition list of an object's simple fields.</summary>
    private static Ui.C KvFrom(JsonElement o)
    {
        var kv = Ui.Kv();
        var n = 0;
        foreach (var e in o.EnumerateObject())
        {
            if (n >= 16) break;
            if (e.Value.ValueKind is JsonValueKind.String or JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False)
            {
                kv.Add("items", Ui.Item(Humanize(e.Name), J.Str(o, e.Name) == "" ? e.Value.ToString() : J.Str(o, e.Name)));
                n++;
            }
            else if (e.Value.ValueKind == JsonValueKind.Array && e.Value.GetArrayLength() > 0 && e.Value[0].ValueKind is JsonValueKind.String or JsonValueKind.Number)
            {
                kv.Add("items", Ui.Item(Humanize(e.Name), string.Join(", ", e.Value.EnumerateArray().Select(x => x.ToString()))));
                n++;
            }
        }
        if (n == 0) kv.Add("items", Ui.Item("Details", "No data"));
        return kv;
    }

    /// <summary>
    /// A table over rows whose exact fields vary: each column is {label, path1, path2...}; columns no row has are
    /// dropped. Each row's "id" is set from meeting_id/id for actions.
    /// </summary>
    private static Ui.C AutoTable(List<JsonElement> rows, string[][] columns)
    {
        var used = columns.Where(col => rows.Any(r => J.Str(r, col[1..]) != "")).ToList();
        if (used.Count == 0 && rows.Count > 0)
            used = rows[0].EnumerateObject().Where(e => e.Value.ValueKind is JsonValueKind.String or JsonValueKind.Number)
                .Take(5).Select(e => new[] { Humanize(e.Name), e.Name }).ToList();
        var t = Ui.Table(used.Select(u => u[0]).Append("").ToArray());
        foreach (var r in rows)
        {
            var row = Ui.Row().Set("id", J.Str(r, "meeting_id", "id"));
            foreach (var col in used) row.Add("cells", Ui.Cell(J.Str(r, col[1..])));
            t.Add("rows", row);
        }
        return t;
    }
}
