package io.meethour.example;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import go.meethour.io.javasdk.Endpoint;
import go.meethour.io.javasdk.Endpoints;
import go.meethour.io.javasdk.MeetHourClient;
import go.meethour.io.javasdk.webhooks.Webhooks;

/**
 * Every page of the example (Web/_shared/PAGES.md). Each method reads the request, calls the SDK through
 * {@link Ctx#call} so the call shows in the page's API panel, and returns the page model. POST handlers return a
 * redirect (post/redirect/get) with a flash message.
 */
public final class Pages {
    /** Conference script release and domain used by the Join page. */
    public static final String CONFERENCE_DOMAIN = Env.get("MEETHOUR_CONFERENCE_DOMAIN", "meethour.io");
    public static final String CONFERENCE_SCRIPT = "https://api.meethour.io/libs/v2.4.6/external_api.min.js";
    private static final int PAGE_SIZE = 10;

    private Pages() {
    }

    // =====================================================================================================
    // Home
    // =====================================================================================================

    public static Page home(Ctx ctx) {
        Page p = new Page("home", "Welcome", "Connect your Meet Hour developer account, then schedule your first meeting.");
        p.action(Ui.link("Next: schedule a meeting", "schedule"));
        MeetHourClient c = client(ctx);
        Ui.C status = Ui.card("Connection", "");
        Ui.C kv = Ui.kv();
        status.child(kv);
        if (c == null) {
            kv.add("items", Ui.item("Status", "Not connected"));
            kv.add("items", Ui.item("Next step", "Add your client ID, client secret, username and password in Settings."));
            status.child(Ui.buttons().add("items", Ui.link("Open Settings", "settings")));
            p.add(Ui.notConnected()).add(status);
            p.add(nextSteps());
            return p;
        }
        JsonObject me = ctx.call("account.getUserDetails", Map.of(), () -> c.account().getUserDetails());
        JsonObject dash = ctx.call("account.getDashboard", Map.of(), () -> c.account().getDashboard());
        p.add(Ui.stats()
                .add("items", Ui.stat("Upcoming meetings", J.str(dash, "data.upcoming_meetings", "data.total_upcoming_meetings",
                        "upcoming_meetings", "data.summary_report.upcoming_meetings", "data.summary_report.total_meetings")))
                .add("items", Ui.stat("Contacts", J.str(dash, "data.total_user_contacts", "total_user_contacts", "data.contacts")))
                .add("items", Ui.stat("Recordings", J.str(dash, "data.total_user_recordings", "total_user_recordings", "data.recordings"))));
        kv.add("items", Ui.item("Status", "Connected"));
        kv.add("items", Ui.item("Name", J.str(me, "data.name", "name")));
        kv.add("items", Ui.item("E-mail", ctx.conn.email()));
        kv.add("items", Ui.item("Plan", J.str(me, "data.subscription_name", "subscription_name")));
        kv.add("items", Ui.item("Time zone", J.str(me, "data.timezone", "timezone")));
        p.add(status).add(nextSteps());
        return p;
    }

    private static Ui.C nextSteps() {
        return Ui.card("Next steps", "").child(Ui.buttons()
                .add("items", Ui.link("Schedule a meeting", "schedule"))
                .add("items", Ui.link("Join a meeting", "join").set("style", "secondary"))
                .add("items", Ui.link("Add contacts", "contacts").set("style", "secondary"))
                .add("items", Ui.link("Set up webhooks", "webhooks").set("style", "secondary"))
                .add("items", Ui.link("Try the API Explorer", "explorer").set("style", "secondary")));
    }

    // =====================================================================================================
    // Settings
    // =====================================================================================================

    public static Page settings(Ctx ctx) {
        Connection conn = ctx.conn;
        if (ctx.isPost()) {
            String op = ctx.param("op");
            if (op.equals("disconnect")) {
                conn.disconnect();
                ctx.flash("success", "Disconnected", "The access token was dropped. Credentials from .env are still filled in.");
                return new Page("settings", "", "").redirect("settings");
            }
            if (op.equals("refresh")) {
                if (conn.refresh(ctx)) {
                    ctx.flash("success", "Token refreshed", "A new access token is stored on the server.");
                    return new Page("settings", "", "").redirect("settings");
                }
            } else {
                conn.clientId = ctx.param("client_id", conn.clientId);
                conn.clientSecret = ctx.param("client_secret", conn.clientSecret);
                conn.username = ctx.param("username", conn.username);
                conn.password = ctx.param("password", conn.password);
                conn.apiKey = ctx.param("api_key", conn.apiKey);
                conn.baseUrl = ctx.param("base_url", conn.baseUrl);
                if (!conn.hasCredentials()) {
                    ctx.alerts.add(Ui.alert("danger", "Missing credentials", "Client ID, client secret, username and password are all required."));
                } else if (conn.connect(ctx)) {
                    ctx.flash("success", "Connected", "Connected as " + conn.email() + ".");
                    return new Page("settings", "", "").redirect("settings");
                }
            }
        }
        Page p = new Page("settings", "Settings", "Your Meet Hour developer credentials. They stay on this server.");
        Ui.C form = Ui.form("settings", "post", "Save & connect");
        form.add("items", Ui.formRow()
                .add("items", Ui.field("text", "client_id", "Client ID", conn.clientId).set("required", true).set("autocomplete", "off"))
                .add("items", Ui.field("password", "client_secret", "Client secret", "")
                        .set("placeholder", conn.clientSecret.isEmpty() ? "" : "Saved — leave empty to keep").set("autocomplete", "off")));
        form.add("items", Ui.formRow()
                .add("items", Ui.field("email", "username", "Username (e-mail)", conn.username).set("required", true))
                .add("items", Ui.field("password", "password", "Password", "")
                        .set("placeholder", conn.password.isEmpty() ? "" : "Saved — leave empty to keep").set("autocomplete", "off")));
        form.add("items", Ui.formRow()
                .add("items", Ui.field("text", "api_key", "API key (conference script)", conn.apiKey)
                        .set("hint", "Used by the Join page to load the Meet Hour conference."))
                .add("items", Ui.field("url", "base_url", "API base URL", conn.baseUrl)));
        form.set("hint", "Defaults come from .env (MEETHOUR_CLIENT_ID, MEETHOUR_CLIENT_SECRET, MEETHOUR_USERNAME, MEETHOUR_PASSWORD, MEETHOUR_API_KEY, MEETHOUR_BASE_URL). Find them in the portal under Developers.");
        p.add(Ui.card("Developer credentials", "").child(form));

        Ui.C status = Ui.card("Connection", "");
        Ui.C kv = Ui.kv();
        kv.add("items", Ui.item("Status", conn.isConnected() ? "Connected" : "Not connected"));
        kv.add("items", Ui.item("Account", conn.email()));
        kv.add("items", Ui.item("Client secret", conn.clientSecret.isEmpty() ? "Not set" : "Set (hidden)"));
        kv.add("items", Ui.item("Webhook secret", conn.webhookSecret.isEmpty() ? "Not set (MEETHOUR_WEBHOOK_SECRET)" : "Set (hidden)"));
        status.child(kv);
        Ui.C buttons = Ui.buttons();
        buttons.add("items", Ui.post("Refresh token", "settings", Map.of("op", "refresh"), "").set("style", "secondary"));
        buttons.add("items", Ui.post("Disconnect", "settings", Map.of("op", "disconnect"), "Disconnect from Meet Hour? The access token is dropped.").set("style", "danger"));
        if (conn.isConnected()) {
            status.child(buttons);
        }
        p.add(status);
        return p;
    }

    // =====================================================================================================
    // Meetings
    // =====================================================================================================

    public static Page meetings(Ctx ctx) {
        MeetHourClient c = client(ctx);
        if (ctx.isPost()) {
            return meetingAction(ctx, c);
        }
        Page p = new Page("meetings", "Meetings", "Upcoming, past, missed and archived meetings.");
        p.action(Ui.link("Schedule a meeting", "schedule"));
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        String view = ctx.param("view");
        if (!view.isEmpty()) {
            meetingDetails(ctx, c, p, view);
            return p;
        }
        String tab = ctx.param("tab", "upcoming");
        int page = Math.max(1, ctx.intParam("page", 1));
        Ui.C tabs = Ui.tabs();
        String[][] lists = {
            {"upcoming", "Upcoming", "meetings.upcomingMeetings", "No upcoming meetings", "Schedule one and it appears here."},
            {"completed", "Completed", "meetings.completedMeetings", "No completed meetings yet", "Meetings you've held appear here."},
            {"missed", "Missed", "meetings.missedMeetings", "Nothing missed", "Meetings nobody joined appear here."},
            {"archived", "Archived", "meetings.archivedMeetings", "No archived meetings", "Archive a meeting to move it here."},
        };
        for (String[] l : lists) {
            int pg = l[0].equals(tab) ? page : 1;
            Map<String, Object> q = m("limit", PAGE_SIZE, "page", pg);
            JsonObject res = ctx.call(l[2], q, () -> {
                switch (l[0]) {
                    case "completed": return c.meetings().completedMeetings(q);
                    case "missed": return c.meetings().missedMeetings(q);
                    case "archived": return c.meetings().archivedMeetings(q);
                    default: return c.meetings().upcomingMeetings(q);
                }
            });
            Ui.C table = Ui.table("Topic", "Starts", "Duration", "Type", "");
            for (JsonObject mt : J.list(res, "meetings")) {
                String id = J.str(mt, "meeting_id");
                Ui.C row = Ui.row();
                row.add("cells", Ui.cell(J.str(mt, "topic", "meeting_name")).set("sub", id).set("subMono", true));
                row.add("cells", Ui.cell(when(J.str(mt, "start_time", "meeting_date"))).set("sub", J.str(mt, "timezone")));
                row.add("cells", Ui.cell(duration(mt)));
                row.add("cells", Ui.cell("").set("badge", recurring(mt)));
                boolean mine = isOrganizer(ctx, mt);
                if (!l[0].equals("completed") && !l[0].equals("archived")) {
                    row.add("actions", Ui.link("Join", "join?meeting_id=" + enc(id) + pcodeParam(mt)).set("sm", true));
                }
                row.add("actions", Ui.link("View", "meetings?view=" + enc(id)).set("style", "secondary").set("sm", true));
                if (mine) {
                    // Organizers edit, archive or delete their meetings (cancelMeeting is the invitee's decline).
                    if (l[0].equals("upcoming")) {
                        row.add("actions", Ui.link("Edit", "schedule?meeting_id=" + enc(id)).set("style", "secondary").set("sm", true));
                    }
                    if (!l[0].equals("archived")) {
                        row.add("actions", Ui.post("Archive", "meetings", Map.of("op", "archive", "id", J.str(mt, "id"), "tab", l[0]),
                                "Archive this meeting?").set("style", "ghost").set("sm", true));
                    }
                    row.add("actions", Ui.post("Delete", "meetings", Map.of("op", "delete", "meeting_id", id, "tab", l[0]),
                            "Delete this meeting? This can't be undone.").set("style", "ghost").set("sm", true));
                } else if (l[0].equals("upcoming")) {
                    row.add("actions", Ui.post("Decline", "meetings", Map.of("op", "decline", "meeting_id", id, "tab", l[0]),
                            "Decline this invitation? The organizer is told.").set("style", "ghost").set("sm", true));
                }
                table.add("rows", row);
            }
            table.set("emptyState", Ui.empty(l[3], l[4]));
            table.set("pagination", pagination(res, pg, "meetings?tab=" + l[0] + "&page="));
            tabs.add("tabs", Ui.tab("tab-" + l[0], l[1], l[0].equals(tab)).child(table));
        }
        p.add(Ui.card("", "").child(tabs));
        return p;
    }

    private static Page meetingAction(Ctx ctx, MeetHourClient c) {
        String op = ctx.param("op");
        String back = "meetings?tab=" + ctx.param("tab", "upcoming");
        if (c == null) {
            return new Page("meetings", "", "").redirect("meetings");
        }
        String id = ctx.param("meeting_id");
        JsonObject res = null;
        switch (op) {
            case "decline": {
                // cancelMeeting declines an invitation; the API refuses it (403) for the organizer.
                Map<String, Object> q = m("meeting_id", id);
                res = ctx.call("meetings.cancelMeeting", q, () -> c.meetings().cancelMeeting(q));
                break;
            }
            case "delete": {
                Map<String, Object> q = m("meeting_id", id);
                res = ctx.call("meetings.deleteMeeting", q, () -> c.meetings().deleteMeeting(q));
                break;
            }
            case "archive": {
                Map<String, Object> q = m("id", ctx.param("id"));
                res = ctx.call("meetings.archiveMeeting", q, () -> c.meetings().archiveMeeting(q));
                break;
            }
            case "delete-occurrence": {
                Map<String, Object> q = m("meeting_id", id, "occurrence_id", ctx.param("occurrence_id"));
                res = ctx.call("meetings.deleteOccurrence", q, () -> c.meetings().deleteOccurrence(q));
                back = "meetings?view=" + enc(id);
                break;
            }
            case "update-occurrence": {
                String[] t = time12(ctx.param("time"));
                Map<String, Object> q = m("meeting_id", id, "occurrence_id", ctx.param("occurrence_id"),
                        "meeting_date", dmy(ctx.param("date")), "meeting_time", t[0], "meeting_meridiem", t[1],
                        "timezone", ctx.param("timezone"));
                res = ctx.call("meetings.updateOccurrence", q, () -> c.meetings().updateOccurrence(q));
                back = "meetings?view=" + enc(id);
                break;
            }
            default:
                break;
        }
        flashResult(ctx, res, "Done", J.str(res, "message"));
        return new Page("meetings", "", "").redirect(back);
    }

    private static void meetingDetails(Ctx ctx, MeetHourClient c, Page p, String meetingId) {
        Map<String, Object> q = m("meeting_id", meetingId);
        JsonObject res = ctx.call("meetings.viewMeeting", q, () -> c.meetings().viewMeeting(q));
        p.set("title", "Meetings");
        p.action(Ui.link("Back to meetings", "meetings").set("style", "secondary"));
        if (res == null) {
            return;
        }
        JsonObject mt = J.obj(res, "meeting", "data.meeting", "data");
        JsonObject settings = J.obj(mt, "settings");
        Ui.C card = Ui.card(J.str(mt, "topic", "meeting_name"), "Meeting details");
        Ui.C kv = Ui.kv();
        kv.add("items", Ui.item("Meeting ID", meetingId).set("mono", true).set("copy", meetingId));
        kv.add("items", Ui.item("Passcode", J.str(mt, "passcode")).set("mono", true));
        kv.add("items", Ui.item("Starts", when(J.str(mt, "start_time", "meeting_date"))));
        kv.add("items", Ui.item("Time zone", J.str(mt, "timezone")));
        kv.add("items", Ui.item("Duration", duration(mt)));
        kv.add("items", Ui.item("Agenda", J.str(mt, "agenda")));
        kv.add("items", Ui.item("Repeats", recurring(mt)));
        String link = J.str(mt, "joinURL", "join_url", "meeting_link", "url");
        if (!link.isEmpty()) {
            kv.add("items", Ui.item("Join link", link).set("href", link).set("copy", link));
        }
        kv.add("items", Ui.item("Organizer", J.str(res, "organizer.name", "owner_name", "organizer.email")));
        String[][] tools = {{"Whiteboard", "WHITE_BOARD"}, {"LivePad", "LIVEPAD"}, {"Presentation mode", "PRESENTATION_MODE"},
            {"Share audio", "SHARE_AUDIO"}, {"Share video", "SHARE_VIDEO"}, {"Guest join", "ALLOW_GUEST"},
            {"Lobby", "ENABLE_LOBBY"}, {"Join anytime", "JOIN_ANYTIME"}};
        for (String[] t : tools) {
            kv.add("items", Ui.item(t[0], onOff(settings, t[1])));
        }
        card.child(kv);
        Ui.C buttons = Ui.buttons()
                .add("items", Ui.link("Join", "join?meeting_id=" + enc(meetingId) + pcodeParam(mt)))
                .add("items", Ui.link("Analytics", "analytics?meeting_id=" + enc(meetingId)).set("style", "secondary"));
        if (isOrganizer(ctx, mt)) {
            buttons.add("items", Ui.link("Edit", "schedule?meeting_id=" + enc(meetingId)).set("style", "secondary"))
                    .add("items", Ui.post("Archive", "meetings", Map.of("op", "archive", "id", J.str(mt, "id")), "Archive this meeting?").set("style", "ghost"))
                    .add("items", Ui.post("Delete", "meetings", Map.of("op", "delete", "meeting_id", meetingId), "Delete this meeting? This can't be undone.").set("style", "ghost"));
        } else {
            buttons.add("items", Ui.post("Decline", "meetings", Map.of("op", "decline", "meeting_id", meetingId), "Decline this invitation? The organizer is told.").set("style", "ghost"));
        }
        card.child(buttons);
        p.add(card);

        List<JsonObject> attendees = J.list(res, "meeting_attendees", "data.meeting_attendees");
        if (!attendees.isEmpty()) {
            Ui.C t = Ui.table("Attendee", "E-mail", "Role");
            for (JsonObject a : attendees) {
                Ui.C row = Ui.row();
                row.add("cells", Ui.cell(J.str(a, "name", "first_name", "firstname")));
                row.add("cells", Ui.cell(J.str(a, "email")));
                row.add("cells", Ui.cell("").set("badge", J.truthy(a.get("is_host")) || J.str(a, "role").equalsIgnoreCase("moderator") ? "Moderator" : "Participant"));
                t.add("rows", row);
            }
            p.add(Ui.card("Attendees", "").child(t));
        }

        List<JsonObject> occ = J.list(res, "occurrences", "data.occurrences");
        if (!occ.isEmpty()) {
            String editing = ctx.param("occurrence");
            Ui.C t = Ui.table("Occurrence", "Starts", "");
            for (JsonObject o : occ) {
                String oid = J.str(o, "occurrence_id", "id");
                Ui.C row = Ui.row();
                row.add("cells", Ui.cell(oid).set("mono", true));
                row.add("cells", Ui.cell(when(J.str(o, "start_time", "occurrence_date", "meeting_date", "date"))));
                row.add("actions", Ui.link("Edit this occurrence", "meetings?view=" + enc(meetingId) + "&occurrence=" + enc(oid))
                        .set("style", "secondary").set("sm", true));
                row.add("actions", Ui.post("Delete this occurrence", "meetings",
                        Map.of("op", "delete-occurrence", "meeting_id", meetingId, "occurrence_id", oid),
                        "Delete this occurrence? The rest of the series stays.").set("style", "ghost").set("sm", true));
                t.add("rows", row);
            }
            Ui.C card2 = Ui.card("Occurrences", "Recurring meeting");
            card2.child(t);
            if (!editing.isEmpty()) {
                Ui.C f = Ui.form("meetings", "post", "Save this occurrence");
                f.add("items", Ui.field("hidden", "op", "", "update-occurrence"));
                f.add("items", Ui.field("hidden", "meeting_id", "", meetingId));
                f.add("items", Ui.field("hidden", "occurrence_id", "", editing));
                f.add("items", Ui.formRow()
                        .add("items", Ui.field("date", "date", "Date", "").set("required", true))
                        .add("items", Ui.field("time", "time", "Time", "").set("required", true))
                        .add("items", Ui.field("text", "timezone", "Time zone", J.str(mt, "timezone")).set("required", true)));
                card2.child(Ui.text("Edit occurrence " + editing));
                card2.child(f);
            }
            p.add(card2);
        }
    }

    // =====================================================================================================
    // Schedule
    // =====================================================================================================

    public static Page schedule(Ctx ctx) {
        MeetHourClient c = client(ctx);
        String meetingId = ctx.param("meeting_id");
        boolean editing = !meetingId.isEmpty();
        Page p = new Page("schedule", "Schedule", "Create a meeting now, or schedule one for later.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        if (ctx.isPost()) {
            Map<String, Object> body = meetingBody(ctx);
            JsonObject res;
            if (editing) {
                body.put("meeting_id", meetingId);
                res = ctx.call("meetings.editMeeting", body, () -> c.meetings().editMeeting(body));
            } else {
                res = ctx.call("meetings.scheduleMeeting", body, () -> c.meetings().scheduleMeeting(body));
            }
            if (res != null) {
                JsonObject d = J.obj(res, "data", "meeting");
                String id = J.str(d, "meeting_id");
                if (id.isEmpty()) {
                    id = editing ? meetingId : J.str(res, "meeting_id");
                }
                Ui.C card = Ui.card("", "");
                card.child(Ui.alert("success", editing ? "Meeting updated" : "Meeting scheduled", "Share the link or choose how to join."));
                Ui.C kv = Ui.kv();
                kv.add("items", Ui.item("Meeting name", J.str(d, "topic", "meeting_name").isEmpty() ? ctx.param("meeting_name") : J.str(d, "topic", "meeting_name")));
                kv.add("items", Ui.item("Meeting ID", id).set("mono", true).set("copy", id));
                kv.add("items", Ui.item("Passcode", ctx.param("passcode", J.str(d, "passcode"))).set("mono", true));
                String link = J.str(d, "joinURL", "join_url", "meeting_link");
                if (link.isEmpty()) {
                    link = "https://" + CONFERENCE_DOMAIN + "/" + id + (J.str(d, "pcode").isEmpty() ? "" : "?pcode=" + J.str(d, "pcode"));
                }
                kv.add("items", Ui.item("Join link", link).set("href", link).set("copy", link));
                card.child(kv);
                card.child(Ui.buttons()
                        .add("items", Ui.link("Choose how to join", "join?meeting_id=" + enc(id) + pcodeParam(d)))
                        .add("items", Ui.link("View meeting", "meetings?view=" + enc(id)).set("style", "secondary"))
                        .add("items", Ui.link("Schedule another", "schedule").set("style", "secondary")));
                p.add(card);
                return p;
            }
        }
        // Defaults, or the meeting being edited.
        Map<String, String> v = new LinkedHashMap<>();
        java.time.LocalDateTime start = java.time.LocalDateTime.now().plusHours(1).withMinute(0);
        v.put("meeting_name", "");
        v.put("passcode", String.valueOf(100000 + new java.util.Random().nextInt(900000)));
        v.put("agenda", "");
        v.put("date", start.toLocalDate().toString());
        v.put("time", String.format("%02d:00", start.getHour()));
        v.put("duration_hr", "1");
        v.put("duration_min", "0");
        v.put("timezone", "UTC");
        v.put("recurring_type", "");
        v.put("repeat_interval", "1");
        v.put("endBy", "END_DATETIME");
        v.put("end_date_time", "");
        v.put("end_times", "5");
        v.put("monthlyByDay", "1");
        List<String> chosenDays = new ArrayList<>();
        JsonObject settings = new JsonObject();
        if (editing) {
            p.set("subtitle", "Edit the meeting and save it.");
            Map<String, Object> q = m("meeting_id", meetingId);
            JsonObject res = ctx.call("meetings.viewMeeting", q, () -> c.meetings().viewMeeting(q));
            JsonObject mt = J.obj(res, "meeting", "data.meeting", "data");
            settings = J.obj(mt, "settings");
            v.put("meeting_name", J.str(mt, "topic", "meeting_name"));
            v.put("passcode", J.str(mt, "passcode"));
            v.put("agenda", J.str(mt, "agenda"));
            String st = J.str(mt, "start_time");
            if (st.length() >= 16) {
                v.put("date", st.substring(0, 10));
                v.put("time", st.substring(11, 16));
            }
            v.put("timezone", J.str(mt, "timezone").isEmpty() ? "UTC" : J.str(mt, "timezone"));
            int minutes = minutes(mt);
            v.put("duration_hr", String.valueOf(minutes / 60));
            v.put("duration_min", String.valueOf(minutes % 60 / 15 * 15));
            // Keep the recurrence: an edit without it turns the series into a one-time meeting.
            if (J.truthy(mt.get("is_recurring"))) {
                v.put("recurring_type", recurrenceKey(J.str(mt, "recurrence_type", "recurring_type")));
                v.put("repeat_interval", J.str(mt, "repeat_interval").isEmpty() ? "1" : J.str(mt, "repeat_interval"));
                if (!J.str(mt, "end_times").isEmpty()) {
                    v.put("endBy", "END_TIMES");
                    v.put("end_times", J.str(mt, "end_times"));
                } else if (J.str(mt, "end_date_time").length() >= 10) {
                    v.put("end_date_time", J.str(mt, "end_date_time").substring(0, 10));
                }
                if (!J.str(mt, "monthly_day").isEmpty()) {
                    v.put("monthlyByDay", J.str(mt, "monthly_day"));
                }
                for (String d : J.str(mt, "weekly_days").split(",")) {
                    if (!d.isBlank()) {
                        chosenDays.add(d.trim());
                    }
                }
            }
        }
        if (ctx.isPost()) {
            for (String k : v.keySet()) {
                v.put(k, ctx.param(k, v.get(k)));
            }
            chosenDays = ctx.params("weeklyWeekDays");
        }

        JsonObject tz = ctx.call("utility.getTimezones", Map.of(), () -> c.utility().getTimezones());
        List<Ui.C> tzOptions = new ArrayList<>();
        for (JsonObject t : J.list(tz, "timezones")) {
            String value = J.str(t, "value", "tz", "timezone", "name");
            tzOptions.add(Ui.option(value, J.str(t, "name", "label", "value")));
        }
        if (tzOptions.isEmpty()) {
            tzOptions.add(Ui.option(v.get("timezone"), v.get("timezone")));
        }
        Map<String, Object> cq = m("limit", 100, "page", 1);
        JsonObject contacts = ctx.call("contacts.listContacts", cq, () -> c.contacts().listContacts(cq));

        Ui.C f = Ui.form(editing ? "schedule?meeting_id=" + enc(meetingId) : "schedule", "post", editing ? "Save meeting" : "Schedule a meeting");
        f.set("cancel", "meetings");
        f.add("items", Ui.formRow()
                .add("items", Ui.field("text", "meeting_name", "Meeting name", v.get("meeting_name")).set("required", true).set("placeholder", "Weekly sync"))
                .add("items", Ui.field("text", "passcode", "Passcode", v.get("passcode")).set("required", !editing).set("minlength", 6)));
        f.add("items", Ui.field("textarea", "agenda", "Agenda", v.get("agenda")));
        List<Ui.C> hours = new ArrayList<>();
        for (int h = 0; h <= 12; h++) {
            hours.add(Ui.option(String.valueOf(h), h + " h"));
        }
        f.add("items", Ui.formRow()
                .add("items", Ui.field("date", "date", "Date", v.get("date")).set("required", true))
                .add("items", Ui.field("time", "time", "Time", v.get("time")).set("required", true))
                .add("items", Ui.select("duration_hr", "Hours", v.get("duration_hr"), hours))
                .add("items", Ui.select("duration_min", "Minutes", v.get("duration_min"), Ui.options("0", "0 min", "15", "15 min", "30", "30 min", "45", "45 min")))
                .add("items", Ui.select("timezone", "Time zone", v.get("timezone"), tzOptions)));

        Ui.C people = Ui.fieldset("Participants and moderators");
        List<JsonObject> cl = J.list(contacts, "contacts");
        if (cl.isEmpty()) {
            people.set("hint", "No contacts yet. Add some on the Contacts page to invite them.");
        } else {
            Ui.C attend = Ui.checks().set("label", "Participants");
            Ui.C hosts = Ui.checks().set("label", "Moderators");
            List<String> chosenA = ctx.params("attend");
            List<String> chosenH = ctx.params("hostusers");
            for (JsonObject ct : cl) {
                String id = J.str(ct, "id");
                String name = (J.str(ct, "firstname", "first_name") + " " + J.str(ct, "lastname", "last_name")).trim();
                String label = name.isEmpty() ? J.str(ct, "email") : name + " (" + J.str(ct, "email") + ")";
                attend.add("items", Ui.check("attend", id, label, chosenA.contains(id)));
                hosts.add("items", Ui.check("hostusers", id, label, chosenH.contains(id)));
            }
            people.add("items", attend).add("items", hosts);
        }
        f.add("items", people);

        Ui.C rep = Ui.fieldset("Repeat");
        rep.add("items", Ui.formRow()
                .add("items", Ui.select("recurring_type", "Repeats", v.get("recurring_type"),
                        Ui.options("", "Does not repeat", "daily", "Daily", "weekly", "Weekly", "monthly", "Monthly")))
                .add("items", Ui.field("number", "repeat_interval", "Every", v.get("repeat_interval")).set("min", 1).set("max", 15))
                .add("items", Ui.select("endBy", "Ends", v.get("endBy"),
                        Ui.options("END_DATETIME", "On a date", "END_TIMES", "After a number of times")))
                .add("items", Ui.field("date", "end_date_time", "End date", v.get("end_date_time")))
                .add("items", Ui.field("number", "end_times", "Times", v.get("end_times")).set("min", 1)));
        Ui.C days = Ui.checks().set("label", "Weekdays (weekly)");
        String[] names = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};
        for (int i = 0; i < 7; i++) {
            days.add("items", Ui.check("weeklyWeekDays", String.valueOf(i + 1), names[i], chosenDays.contains(String.valueOf(i + 1))));
        }
        rep.add("items", days);
        rep.add("items", Ui.formRow()
                .add("items", Ui.field("number", "monthlyByDay", "Day of month (monthly)", v.get("monthlyByDay")).set("min", 1).set("max", 31)));
        rep.set("hint", "Weekly needs at least one weekday. An end date can be at most 3 months ahead.");
        f.add("items", rep);

        boolean post = ctx.isPost();
        List<String> opts = ctx.params("options");
        Ui.C o = Ui.fieldset("Options");
        o.add("items", Ui.checks()
                .add("items", Ui.check("options", "ALLOW_GUEST", "Guest join", post ? opts.contains("ALLOW_GUEST") : !editing || J.truthy(settings.get("ALLOW_GUEST"))))
                .add("items", Ui.check("options", "ENABLE_LOBBY", "Lobby", post ? opts.contains("ENABLE_LOBBY") : J.truthy(settings.get("ENABLE_LOBBY"))))
                .add("items", Ui.check("options", "JOIN_ANYTIME", "Join anytime", post ? opts.contains("JOIN_ANYTIME") : !editing || J.truthy(settings.get("JOIN_ANYTIME"))))
                .add("items", Ui.check("enable_visitors_mode", "1", "Visitors mode", post && !ctx.param("enable_visitors_mode").isEmpty()))
                .add("items", Ui.check("send_calendar_invite", "1", "Send calendar invite", !post || !ctx.param("send_calendar_invite").isEmpty())));
        o.add("items", Ui.formRow().add("items", Ui.select("default_recording_storage", "Recording storage",
                ctx.param("default_recording_storage", "Local"), Ui.options("Local", "Meet Hour cloud", "Dropbox", "Dropbox", "OneDrive", "OneDrive", "Custom", "Custom (S3)"))));
        f.add("items", o);

        Ui.C tools = Ui.fieldset("Meeting tools");
        tools.add("items", Ui.checks()
                .add("items", Ui.check("options", "WHITE_BOARD", "Whiteboard", post ? opts.contains("WHITE_BOARD") : !editing || J.truthy(settings.get("WHITE_BOARD"))))
                .add("items", Ui.check("options", "LIVEPAD", "LivePad", post ? opts.contains("LIVEPAD") : !editing || J.truthy(settings.get("LIVEPAD"))))
                .add("items", Ui.check("presentation_mode", "1", "Presentation mode", post ? !ctx.param("presentation_mode").isEmpty() : !editing || onOff(settings, "PRESENTATION_MODE").equals("On")))
                .add("items", Ui.check("share_audio", "1", "Share audio", post ? !ctx.param("share_audio").isEmpty() : !editing || onOff(settings, "SHARE_AUDIO").equals("On")))
                .add("items", Ui.check("share_video", "1", "Share video", post ? !ctx.param("share_video").isEmpty() : !editing || onOff(settings, "SHARE_VIDEO").equals("On"))));
        tools.set("hint", "Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video in the meeting.");
        f.add("items", tools);
        p.add(Ui.card(editing ? "Edit meeting " + meetingId : "New meeting", "").child(f));
        return p;
    }

    /** The scheduleMeeting / editMeeting body from the form. */
    private static Map<String, Object> meetingBody(Ctx ctx) {
        String[] t = time12(ctx.param("time"));
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("meeting_name", ctx.param("meeting_name"));
        b.put("passcode", ctx.param("passcode"));
        b.put("agenda", ctx.param("agenda"));
        b.put("meeting_date", dmy(ctx.param("date")));
        b.put("meeting_time", t[0]);
        b.put("meeting_meridiem", t[1]);
        b.put("duration_hr", ctx.intParam("duration_hr", 1));
        b.put("duration_min", ctx.intParam("duration_min", 0));
        b.put("timezone", ctx.param("timezone", "UTC"));
        b.put("attend", ints(ctx.params("attend")));
        b.put("hostusers", ints(ctx.params("hostusers")));
        List<String> options = new ArrayList<>(ctx.params("options"));
        b.put("options", options);
        b.put("presentation_mode", ctx.param("presentation_mode").isEmpty() ? 0 : 1);
        b.put("share_audio", ctx.param("share_audio").isEmpty() ? 0 : 1);
        b.put("share_video", ctx.param("share_video").isEmpty() ? 0 : 1);
        b.put("enable_visitors_mode", ctx.param("enable_visitors_mode").isEmpty() ? 0 : 1);
        b.put("send_calendar_invite", ctx.param("send_calendar_invite").isEmpty() ? 0 : 1);
        b.put("default_recording_storage", ctx.param("default_recording_storage", "Local"));
        String type = ctx.param("recurring_type");
        if (!type.isEmpty()) {
            b.put("is_recurring", 1);
            b.put("recurring_type", type);
            b.put("repeat_interval", ctx.intParam("repeat_interval", 1));
            String endBy = ctx.param("endBy", "END_DATETIME");
            b.put("endBy", endBy);
            if (endBy.equals("END_TIMES")) {
                b.put("end_times", ctx.intParam("end_times", 5));
            } else {
                b.put("end_date_time", dmy(ctx.param("end_date_time")));
            }
            if (type.equals("weekly")) {
                b.put("weeklyWeekDays", ints(ctx.params("weeklyWeekDays")));
            }
            if (type.equals("monthly")) {
                b.put("monthlyBy", "BYMONTHDAY");
                b.put("monthlyByDay", ctx.intParam("monthlyByDay", 1));
            }
        }
        return b;
    }

    // =====================================================================================================
    // Join
    // =====================================================================================================

    public static Page join(Ctx ctx) {
        Page p = new Page("join", "Join", "Choose a meeting and how you want to join.");
        String meetingId = ctx.param("meeting_id");
        if (meetingId.startsWith("http")) { // a pasted join link
            String path = meetingId.replaceFirst("^https?://[^/]+/", "");
            meetingId = path.contains("?") ? path.substring(0, path.indexOf('?')) : path;
        }
        String as = ctx.param("as");
        MeetHourClient c = client(ctx);
        if (!meetingId.isEmpty() && !as.isEmpty()) {
            String jwt = "";
            String pcode = ctx.param("pcode");
            if (c != null && pcode.isEmpty()) {
                Map<String, Object> q = m("meeting_id", meetingId);
                JsonObject view = ctx.call("meetings.viewMeeting", q, () -> c.meetings().viewMeeting(q));
                pcode = J.str(view, "meeting.pcode", "data.meeting.pcode", "meeting.encrypted_passcode");
            }
            if (!as.equals("guest")) {
                if (c == null) {
                    p.add(Ui.notConnected());
                } else {
                    Map<String, Object> q = m("meeting_id", meetingId);
                    if (as.equals("participant")) {
                        q.put("contact_id", ctx.param("contact_id"));
                    }
                    JsonObject res = ctx.call("meetings.generateJwt", q, () -> c.meetings().generateJwt(q));
                    jwt = J.str(res, "jwt", "data.jwt");
                }
            }
            if (ctx.conn.apiKey.isEmpty()) {
                p.add(Ui.alert("warning", "No API key", "Set MEETHOUR_API_KEY (or the API key in Settings) to load the conference script."));
            }
            if (as.equals("guest") || !jwt.isEmpty()) {
                p.add(Ui.c("conference").set("domain", CONFERENCE_DOMAIN).set("room", meetingId).set("jwt", jwt)
                        .set("pcode", pcode).set("apiKey", ctx.conn.apiKey)
                        .set("script", CONFERENCE_SCRIPT + "?apiKey=" + enc(ctx.conn.apiKey)));
            }
            p.add(Ui.buttons().add("items", Ui.link("Join another meeting", "join").set("style", "secondary")));
            return p;
        }
        Ui.C f = Ui.form("join", "get", "Join");
        f.add("items", Ui.field("text", "meeting_id", "Meeting ID or join link", meetingId).set("required", true).set("placeholder", "MH1234567890"));
        if (!ctx.param("pcode").isEmpty()) {
            f.add("items", Ui.field("hidden", "pcode", "", ctx.param("pcode")));
        }
        f.add("items", Ui.select("as", "Join as", "moderator",
                Ui.options("moderator", "Moderator (JWT for your account)", "participant", "Participant (JWT for a contact)", "guest", "Guest (no JWT)")));
        List<Ui.C> contactOptions = new ArrayList<>();
        contactOptions.add(Ui.option("", "Choose a contact"));
        if (c != null) {
            Map<String, Object> cq = m("limit", 100, "page", 1);
            JsonObject contacts = ctx.call("contacts.listContacts", cq, () -> c.contacts().listContacts(cq));
            for (JsonObject ct : J.list(contacts, "contacts")) {
                contactOptions.add(Ui.option(J.str(ct, "id"), J.str(ct, "email")));
            }
        }
        f.add("items", Ui.select("contact_id", "Contact (participant only)", ctx.param("contact_id"), contactOptions));
        f.set("hint", "Moderator and Participant call generateJwt on this server; Guest joins without a token.");
        if (c == null) {
            p.add(Ui.alert("warning", "Not connected", "You can still join as a guest. Connect in Settings to join as moderator or participant.")
                    .set("href", "settings").set("linkLabel", "Open Settings"));
        }
        p.add(Ui.card("Meeting", "").child(f));
        return p;
    }

    // =====================================================================================================
    // Contacts
    // =====================================================================================================

    public static Page contacts(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("contacts", "Contacts", "People you can invite to meetings.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        if (ctx.isPost()) {
            return contactAction(ctx, c);
        }
        p.action(Ui.opens("Add contact", "add-contact"));
        String tab = ctx.param("tab", "contacts");
        String search = ctx.param("q");
        int page = Math.max(1, ctx.intParam("page", 1));
        JsonObject res;
        if (!search.isEmpty()) {
            Map<String, Object> q = m("search_string", search);
            res = ctx.call("contacts.searchContacts", q, () -> c.contacts().searchContacts(q));
        } else {
            Map<String, Object> q = m("limit", PAGE_SIZE, "page", page);
            res = ctx.call("contacts.listContacts", q, () -> c.contacts().listContacts(q));
        }
        JsonObject groups = ctx.call("contacts.listGroups", Map.of(), () -> c.contacts().listGroups());
        List<JsonObject> groupList = J.list(groups, "groups");

        Ui.C tabs = Ui.tabs();
        Ui.C contactsTab = Ui.tab("tab-contacts", "Contacts", !tab.equals("groups"));
        Ui.C sf = Ui.form("contacts", "get", "Search").set("inline", true);
        sf.add("items", Ui.field("search", "q", "Search contacts", search).set("placeholder", "Name or e-mail"));
        contactsTab.child(sf);
        Ui.C table = Ui.table("Name", "E-mail", "Phone", "");
        table.set("selectForm", "bulk-form");
        JsonObject editing = null;
        String editId = ctx.param("edit");
        for (JsonObject ct : J.list(res, "contacts")) {
            String id = J.str(ct, "id");
            if (id.equals(editId)) {
                editing = ct;
            }
            Ui.C row = Ui.row().set("select", id);
            row.add("cells", Ui.cell((J.str(ct, "firstname", "first_name") + " " + J.str(ct, "lastname", "last_name")).trim()));
            row.add("cells", Ui.cell(J.str(ct, "email")));
            row.add("cells", Ui.cell(J.str(ct, "phone")));
            row.add("actions", Ui.link("Edit", "contacts?edit=" + enc(id) + "&page=" + page).set("style", "secondary").set("sm", true));
            row.add("actions", Ui.post("Delete", "contacts", Map.of("op", "delete", "contact_id", id), "Delete this contact?")
                    .set("style", "ghost").set("sm", true));
            table.add("rows", row);
        }
        table.set("emptyState", Ui.empty(search.isEmpty() ? "No contacts yet" : "No contacts match", "Add a contact to invite people to meetings."));
        if (search.isEmpty()) {
            table.set("pagination", pagination(res, page, "contacts?page="));
        }
        contactsTab.child(table);
        List<Ui.C> groupOptions = new ArrayList<>();
        for (JsonObject g : groupList) {
            groupOptions.add(Ui.option(J.str(g, "id", "group_id"), J.str(g, "name")));
        }
        if (!groupOptions.isEmpty()) {
            Ui.C bulk = Ui.form("contacts", "post", "Add selected to group").set("id", "bulk-form").set("inline", true);
            bulk.add("items", Ui.field("hidden", "op", "", "add-to-group"));
            bulk.add("items", Ui.select("group_id", "Group", "", groupOptions));
            contactsTab.child(bulk);
        }
        tabs.add("tabs", contactsTab);

        Ui.C groupsTab = Ui.tab("tab-groups", "Groups", tab.equals("groups"));
        Ui.C gt = Ui.table("Group", "Description", "");
        for (JsonObject g : groupList) {
            String gid = J.str(g, "id", "group_id");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(g, "name")).set("sub", J.str(g, "contacts_count", "total_contacts").isEmpty() ? "" : J.str(g, "contacts_count", "total_contacts") + " contacts"));
            row.add("cells", Ui.cell(J.str(g, "description")));
            row.add("actions", Ui.link("Members", "contacts?tab=groups&group=" + enc(gid)).set("style", "secondary").set("sm", true));
            row.add("actions", Ui.post("Delete", "contacts", Map.of("op", "delete-group", "group_id", gid), "Delete this group? Its contacts stay.")
                    .set("style", "ghost").set("sm", true));
            gt.add("rows", row);
        }
        gt.set("emptyState", Ui.empty("No groups yet", "Groups let you invite several contacts at once."));
        groupsTab.child(gt);
        Ui.C gf = Ui.form("contacts", "post", "Add group");
        gf.add("items", Ui.field("hidden", "op", "", "add-group"));
        gf.add("items", Ui.formRow()
                .add("items", Ui.field("text", "name", "Group name", "").set("required", true))
                .add("items", Ui.field("text", "description", "Description", "")));
        groupsTab.child(Ui.text("New group").set("heading", true)).child(gf);

        String groupId = ctx.param("group");
        if (!groupId.isEmpty()) {
            groupsTab.set("selected", true);
            contactsTab.set("selected", false);
            Map<String, Object> q = m("group_id", groupId, "limit", 50, "page", 1);
            JsonObject members = ctx.call("contacts.listGroupContacts", q, () -> c.contacts().listGroupContacts(q));
            String gname = "";
            for (JsonObject g : groupList) {
                if (J.str(g, "id", "group_id").equals(groupId)) {
                    gname = J.str(g, "name");
                }
            }
            Ui.C mt = Ui.table("Member", "E-mail", "");
            for (JsonObject ct : J.list(members, "contacts", "group_contacts", "members")) {
                String id = J.str(ct, "id", "contact_id");
                Ui.C row = Ui.row();
                row.add("cells", Ui.cell((J.str(ct, "firstname", "first_name") + " " + J.str(ct, "lastname", "last_name")).trim()));
                row.add("cells", Ui.cell(J.str(ct, "email")));
                row.add("actions", Ui.post("Remove", "contacts", Map.of("op", "remove-from-group", "group_id", groupId, "contact_id", id),
                        "Remove this contact from the group?").set("style", "ghost").set("sm", true));
                mt.add("rows", row);
            }
            mt.set("emptyState", Ui.empty("No members", "Select contacts on the Contacts tab and add them to this group, or import a CSV."));
            Ui.C card = Ui.card("Group: " + gname, "Members, CSV import and details");
            card.child(mt);
            Ui.C imp = Ui.form("contacts", "post", "Import CSV").set("multipart", true);
            imp.add("items", Ui.field("hidden", "op", "", "import"));
            imp.add("items", Ui.field("hidden", "group_id", "", groupId));
            imp.add("items", Ui.field("file", "csv", "CSV file", "").set("accept", ".csv,text/csv").set("required", true)
                    .set("hint", "First row is the header: email, firstname, lastname, phone."));
            card.child(imp);
            Ui.C eg = Ui.form("contacts", "post", "Save group");
            eg.add("items", Ui.field("hidden", "op", "", "edit-group"));
            eg.add("items", Ui.field("hidden", "group_id", "", groupId));
            eg.add("items", Ui.formRow().add("items", Ui.field("text", "name", "Group name", gname).set("required", true))
                    .add("items", Ui.field("text", "description", "Description", "")));
            card.child(eg);
            groupsTab.child(card);
        }
        tabs.add("tabs", groupsTab);
        p.add(Ui.card("", "").child(tabs));

        Ui.C add = Ui.modal("add-contact", "Add contact").child(contactForm(null));
        p.add(add);
        if (editing != null) {
            p.add(Ui.modal("edit-contact", "Edit contact").set("open", true).child(contactForm(editing)));
        }
        return p;
    }

    private static Ui.C contactForm(JsonObject ct) {
        Ui.C f = Ui.form("contacts", "post", ct == null ? "Add contact" : "Save contact");
        f.add("items", Ui.field("hidden", "op", "", ct == null ? "add" : "edit"));
        if (ct != null) {
            f.add("items", Ui.field("hidden", "contact_id", "", J.str(ct, "id")));
        }
        String sfx = ct == null ? "" : "-edit";
        f.add("items", Ui.formRow()
                .add("items", Ui.field("text", "firstname", "First name", J.str(ct, "firstname", "first_name")).set("required", true).set("id", "f-firstname" + sfx))
                .add("items", Ui.field("text", "lastname", "Last name", J.str(ct, "lastname", "last_name")).set("id", "f-lastname" + sfx)));
        f.add("items", Ui.formRow()
                .add("items", Ui.field("email", "email", "E-mail", J.str(ct, "email")).set("required", true).set("id", "f-email" + sfx))
                .add("items", Ui.field("tel", "phone", "Phone", J.str(ct, "phone")).set("id", "f-phone" + sfx)));
        return f;
    }

    private static Page contactAction(Ctx ctx, MeetHourClient c) {
        String op = ctx.param("op");
        String back = "contacts";
        JsonObject res = null;
        switch (op) {
            case "add": {
                Map<String, Object> q = m("firstname", ctx.param("firstname"), "lastname", ctx.param("lastname"),
                        "email", ctx.param("email"), "phone", ctx.param("phone"));
                res = ctx.call("contacts.addContact", q, () -> c.contacts().addContact(q));
                break;
            }
            case "edit": {
                Map<String, Object> q = m("contact_id", ctx.param("contact_id"), "firstname", ctx.param("firstname"),
                        "lastname", ctx.param("lastname"), "email", ctx.param("email"), "phone", ctx.param("phone"));
                res = ctx.call("contacts.editContact", q, () -> c.contacts().editContact(q));
                break;
            }
            case "delete": {
                Map<String, Object> q = m("contact_id", ctx.param("contact_id"));
                res = ctx.call("contacts.deleteContact", q, () -> c.contacts().deleteContact(q));
                break;
            }
            case "add-to-group": {
                Map<String, Object> q = m("group_id", ctx.param("group_id"), "contact_id", ints(ctx.params("contact_id")));
                res = ctx.call("contacts.addContactsToGroup", q, () -> c.contacts().addContactsToGroup(q));
                back = "contacts?tab=groups&group=" + enc(ctx.param("group_id"));
                break;
            }
            case "remove-from-group": {
                Map<String, Object> q = m("group_id", ctx.param("group_id"), "contact_id", ints(List.of(ctx.param("contact_id"))));
                res = ctx.call("contacts.removeContactsFromGroup", q, () -> c.contacts().removeContactsFromGroup(q));
                back = "contacts?tab=groups&group=" + enc(ctx.param("group_id"));
                break;
            }
            case "add-group": {
                Map<String, Object> q = m("name", ctx.param("name"), "description", ctx.param("description"));
                res = ctx.call("contacts.addGroup", q, () -> c.contacts().addGroup(q));
                back = "contacts?tab=groups";
                break;
            }
            case "edit-group": {
                Map<String, Object> q = m("group_id", ctx.param("group_id"), "name", ctx.param("name"), "description", ctx.param("description"));
                res = ctx.call("contacts.editGroup", q, () -> c.contacts().editGroup(q));
                back = "contacts?tab=groups&group=" + enc(ctx.param("group_id"));
                break;
            }
            case "delete-group": {
                Map<String, Object> q = m("group_id", ctx.param("group_id"));
                res = ctx.call("contacts.deleteGroup", q, () -> c.contacts().deleteGroup(q));
                back = "contacts?tab=groups";
                break;
            }
            case "import": {
                List<Map<String, String>> rows = Csv.parse(ctx.file("csv"));
                back = "contacts?tab=groups&group=" + enc(ctx.param("group_id"));
                if (rows.isEmpty()) {
                    ctx.flash("danger", "Nothing to import", "The CSV needs a header row and at least one contact.");
                    return new Page("contacts", "", "").redirect(back);
                }
                Map<String, Object> q = m("group_id", ctx.param("group_id"), "contacts", rows);
                res = ctx.call("contacts.importGroupContacts", q, () -> c.contacts().importGroupContacts(q));
                if (res != null) {
                    String added = J.str(res, "data.added", "added");
                    ctx.flash("success", "Imported", added.isEmpty() ? rows.size() + " rows sent. " + J.str(res, "message")
                            : "Added " + added + ", created " + J.str(res, "data.created", "created") + ", skipped " + J.str(res, "data.skipped", "skipped") + ".");
                    return new Page("contacts", "", "").redirect(back);
                }
                break;
            }
            default:
                break;
        }
        flashResult(ctx, res, "Saved", J.str(res, "message"));
        return new Page("contacts", "", "").redirect(back);
    }

    // =====================================================================================================
    // Hosts
    // =====================================================================================================

    static final String[] HOST_PERMISSIONS = {"create_contact", "get_all_contacts", "get_own_contacts", "get_all_recordings",
        "get_own_recordings", "get_all_analytics", "get_own_analytics", "get_all_invoices", "get_own_invoice", "ui_settings",
        "theme_settings", "config_settings", "developer_settings"};

    public static Page hosts(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("hosts", "Hosts", "Licensed hosts on your subscription and what they may do.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        if (ctx.isPost()) {
            String op = ctx.param("op");
            JsonObject res = null;
            String back = "hosts";
            if (op.equals("add")) {
                Map<String, Object> q = m("usercontact_id", ctx.param("usercontact_id"), "subscription_id", ctx.param("subscription_id", ctx.conn.subscriptionId()));
                res = ctx.call("hosts.addHost", q, () -> c.hosts().addHost(q));
            } else if (op.equals("edit")) {
                Map<String, Object> q = m("host_id", ctx.param("host_id"), "usercontact_id", ctx.param("usercontact_id"));
                res = ctx.call("hosts.editHost", q, () -> c.hosts().editHost(q));
                back = "hosts?host=" + enc(ctx.param("host_id"));
            } else if (op.equals("delete")) {
                Map<String, Object> q = m("host_id", ctx.param("host_id"));
                res = ctx.call("hosts.deleteHost", q, () -> c.hosts().deleteHost(q));
            } else if (op.equals("permissions")) {
                Map<String, Object> q = m("host_id", ctx.param("host_id"));
                List<String> on = ctx.params("perm");
                for (String k : HOST_PERMISSIONS) {
                    q.put(k, on.contains(k) ? 1 : 0);
                }
                res = ctx.call("hosts.saveHostPermissions", q, () -> c.hosts().saveHostPermissions(q));
                back = "hosts?host=" + enc(ctx.param("host_id"));
            }
            flashResult(ctx, res, "Saved", J.str(res, "message"));
            return p.redirect(back);
        }
        JsonObject res = ctx.call("hosts.listHosts", Map.of(), () -> c.hosts().listHosts());
        Ui.C t = Ui.table("Host", "E-mail", "Status", "");
        for (JsonObject h : J.list(res, "hosts")) {
            String id = J.str(h, "id", "host_id");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(h, "name", "contact.name", "firstname", "first_name")));
            row.add("cells", Ui.cell(J.str(h, "email", "contact.email")));
            row.add("cells", Ui.cell("").set("badge", J.str(h, "status").isEmpty() ? "Active" : J.str(h, "status")));
            row.add("actions", Ui.link("Permissions", "hosts?host=" + enc(id)).set("style", "secondary").set("sm", true));
            row.add("actions", Ui.post("Remove", "hosts", Map.of("op", "delete", "host_id", id), "Remove this host? Their licence is freed.")
                    .set("style", "ghost").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No hosts yet", "Add a contact as a host to give them a licence."));
        p.add(Ui.card("Hosts", "").child(t));

        Map<String, Object> cq = m("limit", 100, "page", 1, "exclude_hosts", 1);
        JsonObject contacts = ctx.call("contacts.listContacts", cq, () -> c.contacts().listContacts(cq));
        List<Ui.C> contactOptions = new ArrayList<>();
        for (JsonObject ct : J.list(contacts, "contacts")) {
            contactOptions.add(Ui.option(J.str(ct, "id"), J.str(ct, "email")));
        }
        Ui.C f = Ui.form("hosts", "post", "Add host");
        f.add("items", Ui.field("hidden", "op", "", "add"));
        f.add("items", Ui.formRow()
                .add("items", Ui.select("usercontact_id", "Contact", "", contactOptions).set("required", true))
                .add("items", Ui.field("text", "subscription_id", "Subscription ID", ctx.conn.subscriptionId()).set("required", true)));
        f.set("hint", contactOptions.isEmpty() ? "Add contacts first: a host is a contact with a licence." : "Each host uses one licence of your subscription.");
        p.add(Ui.card("Add host from contacts", "").child(f));

        String hostId = ctx.param("host");
        if (!hostId.isEmpty()) {
            ctx.call("hosts.listHostPermissions", Map.of(), () -> c.hosts().listHostPermissions());
            Map<String, Object> q = m("host_id", hostId);
            JsonObject perms = ctx.call("hosts.getHostPermissions", q, () -> c.hosts().getHostPermissions(q));
            JsonObject current = J.obj(perms, "data.permissions", "permissions", "data");
            Ui.C pf = Ui.form("hosts", "post", "Save permissions");
            pf.add("items", Ui.field("hidden", "op", "", "permissions"));
            pf.add("items", Ui.field("hidden", "host_id", "", hostId));
            Ui.C checks = Ui.checks();
            for (String k : HOST_PERMISSIONS) {
                checks.add("items", Ui.check("perm", k, humanize(k), J.truthy(current.get(k))));
            }
            pf.add("items", Ui.fieldset("Permissions").add("items", checks));
            Ui.C card = Ui.card("Permissions for host " + hostId, "").child(pf);
            Ui.C ef = Ui.form("hosts", "post", "Change contact");
            ef.add("items", Ui.field("hidden", "op", "", "edit"));
            ef.add("items", Ui.field("hidden", "host_id", "", hostId));
            ef.add("items", Ui.select("usercontact_id", "Contact", "", new ArrayList<>(contactOptions)).set("id", "f-usercontact-edit"));
            card.child(ef);
            p.add(card);
        }
        return p;
    }

    // =====================================================================================================
    // Recordings
    // =====================================================================================================

    public static Page recordings(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("recordings", "Recordings", "Cloud recordings of your meetings.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        if (ctx.isPost()) {
            JsonObject res;
            if (ctx.param("op").equals("storage")) {
                Map<String, Object> q = m("default_recording_storage", ctx.param("default_recording_storage"));
                res = ctx.call("storage.saveDefaultStorage", q, () -> c.storage().saveDefaultStorage(q));
            } else {
                Map<String, Object> q = m("recording_id", ctx.param("recording_id"));
                res = ctx.call("recordings.deleteRecording", q, () -> c.recordings().deleteRecording(q));
            }
            flashResult(ctx, res, "Saved", J.str(res, "message"));
            return p.redirect("recordings");
        }
        int page = Math.max(1, ctx.intParam("page", 1));
        String play = ctx.param("play");
        if (!play.isEmpty()) {
            Map<String, Object> q = m("recording_id", play);
            JsonObject r = ctx.call("recordings.getRecording", q, () -> c.recordings().getRecording(q));
            String url = J.str(r, "data.recording_path", "data.url", "recording_path", "url", "data.download_url", "data.recording_url");
            Ui.C card = Ui.card(J.str(r, "data.recording_name", "recording_name").isEmpty() ? "Recording " + play : J.str(r, "data.recording_name", "recording_name"), "");
            if (!url.isEmpty()) {
                card.child(Ui.video(url));
                card.child(Ui.buttons().add("items", Ui.link("Download", url).set("style", "secondary").set("download", true)));
            } else if (r != null) {
                card.child(Ui.text("This recording has no playable URL yet."));
            }
            p.add(card);
        }
        Map<String, Object> q = m("limit", PAGE_SIZE, "page", page);
        JsonObject res = ctx.call("recordings.listRecordings", q, () -> c.recordings().listRecordings(q));
        Ui.C t = Ui.table("Meeting", "Date", "Size", "Duration", "");
        for (JsonObject r : J.list(res, "recordings", "meeting_recordings")) {
            String id = J.str(r, "id", "recording_id");
            String url = J.str(r, "recording_path", "url", "download_url");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(r, "topic", "meeting_name", "recording_name")).set("sub", J.str(r, "meeting_id")).set("subMono", true));
            row.add("cells", Ui.cell(J.str(r, "recording_date", "created_at")));
            row.add("cells", Ui.cell(J.str(r, "size", "recording_size", "file_size")));
            row.add("cells", Ui.cell(J.str(r, "duration", "recording_duration")));
            row.add("actions", Ui.link("Play", "recordings?play=" + enc(id)).set("sm", true));
            if (!url.isEmpty()) {
                row.add("actions", Ui.link("Download", url).set("style", "secondary").set("sm", true).set("download", true));
            }
            row.add("actions", Ui.post("Delete", "recordings", Map.of("op", "delete", "recording_id", id), "Delete this recording? This can't be undone.")
                    .set("style", "ghost").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No recordings yet", "Record a meeting and it appears here."));
        t.set("pagination", pagination(res, page, "recordings?page="));
        p.add(Ui.card("Recordings", "").child(t));
        Ui.C f = Ui.form("recordings", "post", "Save default storage").set("inline", true);
        f.add("items", Ui.field("hidden", "op", "", "storage"));
        f.add("items", Ui.select("default_recording_storage", "Default storage", "Local",
                Ui.options("Local", "Meet Hour cloud", "Dropbox", "Dropbox", "OneDrive", "OneDrive", "Custom", "Custom (S3)")));
        p.add(Ui.card("Default recording storage", "Where new recordings are saved.").child(f));
        return p;
    }

    // =====================================================================================================
    // Transcriptions
    // =====================================================================================================

    public static Page transcriptions(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("transcriptions", "Transcriptions", "Meeting transcripts and your transcription quota.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        JsonObject quota = ctx.call("recordings.getTranscriptionQuota", Map.of(), () -> c.recordings().getTranscriptionQuota());
        p.add(Ui.stats()
                .add("items", Ui.stat("Minutes used", J.str(quota, "data.used_minutes", "data.used", "used_minutes", "used")))
                .add("items", Ui.stat("Minutes left", J.str(quota, "data.remaining_minutes", "data.remaining", "remaining_minutes", "remaining")))
                .add("items", Ui.stat("Quota", J.str(quota, "data.total_minutes", "data.quota", "total_minutes", "quota"))));
        String view = ctx.param("view");
        if (!view.isEmpty()) {
            Map<String, Object> q = m("transcription_id", view);
            JsonObject t = ctx.call("recordings.viewTranscription", q, () -> c.recordings().viewTranscription(q));
            if (t != null) {
                String text = J.str(t, "data.transcription", "data.text", "transcription", "text", "data.content");
                p.add(Ui.card("Transcript " + view, "").child(Ui.code(text.isEmpty() ? J.pretty(J.at(t, "data") == null ? t : J.at(t, "data")) : text)));
            }
        }
        int page = Math.max(1, ctx.intParam("page", 1));
        Map<String, Object> q = m("limit", PAGE_SIZE, "page", page);
        JsonObject res = ctx.call("recordings.listTranscriptions", q, () -> c.recordings().listTranscriptions(q));
        Ui.C t = Ui.table("Meeting", "Date", "Language", "");
        for (JsonObject r : J.list(res, "transcriptions")) {
            String id = J.str(r, "id", "transcription_id");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(r, "topic", "meeting_name", "title")).set("sub", J.str(r, "meeting_id")).set("subMono", true));
            row.add("cells", Ui.cell(J.str(r, "created_at", "date")));
            row.add("cells", Ui.cell(J.str(r, "language", "lang")));
            row.add("actions", Ui.link("View", "transcriptions?view=" + enc(id)).set("style", "secondary").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No transcripts yet", "Turn on transcription in a meeting and the transcript appears here."));
        t.set("pagination", pagination(res, page, "transcriptions?page="));
        p.add(Ui.card("Transcripts", "").child(t));
        return p;
    }

    // =====================================================================================================
    // Analytics
    // =====================================================================================================

    public static Page analytics(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("analytics", "Analytics", "How your meetings are used.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        java.time.LocalDate today = java.time.LocalDate.now();
        String from = ctx.param("from_date", today.minusDays(30).toString());
        String to = ctx.param("to_date", today.toString());
        Ui.C f = Ui.form("analytics", "get", "Apply").set("inline", true);
        f.add("items", Ui.field("date", "from_date", "From", from));
        f.add("items", Ui.field("date", "to_date", "To", to));
        p.add(Ui.card("Date range", "").child(f));

        Map<String, Object> uq = m("from_date", from, "to_date", to);
        JsonObject usage = ctx.call("analytics.usageAnalytics", uq, () -> c.analytics().usageAnalytics(uq));
        p.add(Ui.stats()
                .add("items", Ui.stat("Meetings", J.str(usage, "data.total_meetings", "data.meetings", "total_meetings", "data.summary.total_meetings")))
                .add("items", Ui.stat("Minutes", J.str(usage, "data.total_minutes", "data.minutes", "total_minutes", "data.summary.total_minutes")))
                .add("items", Ui.stat("Participants", J.str(usage, "data.total_participants", "data.participants", "total_participants", "data.summary.total_participants"))));

        String meetingId = ctx.param("meeting_id");
        if (!meetingId.isEmpty()) {
            Map<String, Object> q = m("meeting_id", meetingId);
            JsonObject a = ctx.call("analytics.meetingAnalytics", q, () -> c.analytics().meetingAnalytics(q));
            JsonObject a13 = ctx.call("analytics.meetingAnalyticsV13", q, () -> c.analytics().meetingAnalyticsV13(q));
            Ui.C card = Ui.card("Meeting " + meetingId, "meetingAnalytics and meetingAnalyticsV13");
            card.child(kvFrom(J.obj(a, "data")));
            if (a13 != null) {
                card.child(Ui.code(J.pretty(J.at(a13, "data") == null ? a13 : J.at(a13, "data"))));
            }
            p.add(card);
        }

        Map<String, Object> lq = m("limit", PAGE_SIZE, "page", 1);
        JsonObject list = ctx.call("analytics.listAnalytics", lq, () -> c.analytics().listAnalytics(lq));
        Ui.C t = autoTable(J.list(list, "analytics", "meetings", "data"),
                new String[][] {{"Meeting", "topic", "meeting_name"}, {"Meeting ID", "meeting_id"}, {"Date", "start_time", "date", "meeting_date"},
                    {"Participants", "participants", "total_participants", "participants_count"}, {"Minutes", "duration", "minutes", "total_minutes"}});
        for (Object r : (List<?>) t.get("rows")) {
            Ui.C row = (Ui.C) r;
            String id = row.str("id");
            if (!id.isEmpty()) {
                row.add("actions", Ui.link("Details", "analytics?meeting_id=" + enc(id) + "&from_date=" + from + "&to_date=" + to).set("style", "secondary").set("sm", true));
            }
        }
        t.set("emptyState", Ui.empty("No meetings in this range", "Hold a meeting and its analytics appear here."));
        p.add(Ui.card("Per-meeting analytics", "").child(t));

        Map<String, Object> fq = m("from_date", from, "to_date", to, "limit", PAGE_SIZE, "page", 1);
        JsonObject fb = ctx.call("analytics.meetingFeedback", fq, () -> c.analytics().meetingFeedback(fq));
        Ui.C ft = autoTable(J.list(fb, "feedback", "data", "ratings"),
                new String[][] {{"Meeting", "topic", "meeting_name", "meeting_id"}, {"Rating", "rating", "ratings"}, {"Comment", "comment", "comments"},
                    {"From", "name", "participant", "email"}, {"Date", "date", "created_at"}});
        ft.set("emptyState", Ui.empty("No feedback yet", "Ratings participants leave after a meeting appear here."));
        p.add(Ui.card("Feedback", "").child(ft));
        return p;
    }

    // =====================================================================================================
    // Webinars
    // =====================================================================================================

    public static Page webinars(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("webinars", "Webinars", "Webinars with registration, panelists and an audience.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        if (ctx.isPost()) {
            String op = ctx.param("op");
            JsonObject res = null;
            String back = "webinars";
            if (op.equals("schedule")) {
                boolean visitors = !ctx.param("visitors").isEmpty();
                Map<String, Object> q = m("title", ctx.param("title"), "topic", ctx.param("title"),
                        "startAt", ctx.param("startAt").replace('T', ' ') + ":00", "endAt", ctx.param("endAt").replace('T', ' ') + ":00",
                        "timezone", ctx.param("timezone", "UTC"), "setup", m("visitors", visitors));
                if (visitors) {
                    q.put("visitorsToggleMode", "new-guests-only");
                }
                // One person per line: name, e-mail, role.
                List<Map<String, Object>> people = new ArrayList<>();
                for (String line : ctx.param("people").split("\\r?\\n")) {
                    String[] parts = line.split(",");
                    if (parts.length >= 2 && !parts[0].isBlank()) {
                        people.add(m("name", parts[0].trim(), "email", parts[1].trim(), "role", parts.length > 2 ? parts[2].trim() : "panelist"));
                    }
                }
                if (!people.isEmpty()) {
                    q.put("people", people);
                }
                if (!ctx.param("videoUrl").isEmpty()) {
                    q.put("videoSource", "url");
                    q.put("videoUrl", ctx.param("videoUrl"));
                }
                res = ctx.call("webinars.scheduleWebinar", q, () -> c.webinars().scheduleWebinar(q));
                String room = J.str(res, "room", "data.room", "meeting.meeting_id");
                if (!room.isEmpty()) {
                    back = "webinars?room=" + enc(room);
                }
            } else if (op.equals("delete")) {
                Map<String, Object> q = m("room", ctx.param("room"));
                res = ctx.call("webinars.deleteWebinar", q, () -> c.webinars().deleteWebinar(q));
            } else if (op.equals("registrant")) {
                Map<String, Object> q = m("room", ctx.param("room"), "email", ctx.param("email"),
                        "first_name", ctx.param("first_name"), "last_name", ctx.param("last_name"));
                res = ctx.call("webinars.createRegistrant", q, () -> c.webinars().createRegistrant(q));
                back = "webinars?room=" + enc(ctx.param("room"));
            }
            if (res == null && isPlanError(ctx)) {
                ctx.flash("warning", "Webinars need the Webinar plan", ctx.lastError);
            } else {
                flashResult(ctx, res, "Saved", J.str(res, "message"));
            }
            return p.redirect(back);
        }
        JsonObject list = ctx.call("webinars.listWebinars", Map.of(), () -> c.webinars().listWebinars());
        if (list == null && isPlanError(ctx)) {
            ctx.alerts.clear();
            p.add(Ui.alert("warning", "Webinars need the Webinar plan", ctx.lastError)
                    .set("href", "https://portal.meethour.io/customer/subscription").set("linkLabel", "Upgrade"));
            return p;
        }
        String room = ctx.param("room");
        if (!room.isEmpty()) {
            Map<String, Object> q = m("room", room);
            JsonObject w = ctx.call("webinars.viewWebinar", q, () -> c.webinars().viewWebinar(q));
            JsonObject d = J.obj(w, "schedule", "data.schedule", "data", "webinar");
            String title = J.str(d, "title");
            if (title.isEmpty()) {
                title = J.str(w, "meeting.topic", "data.title");
            }
            Ui.C card = Ui.card(title.isEmpty() ? "Webinar " + room : title, "");
            Ui.C kv = Ui.kv();
            kv.add("items", Ui.item("Room", room).set("mono", true).set("copy", room));
            kv.add("items", Ui.item("Starts", when(J.str(d, "startAt", "start_at", "start_time"))));
            kv.add("items", Ui.item("Ends", when(J.str(d, "endAt", "end_at", "end_time"))));
            kv.add("items", Ui.item("Time zone", J.str(d, "timezone")));
            String joinUrl = J.str(w, "joinURL");
            if (!joinUrl.isEmpty()) {
                kv.add("items", Ui.item("Join link", joinUrl).set("href", joinUrl).set("copy", joinUrl));
            }
            card.child(kv);
            Ui.C links = Ui.kv();
            for (String role : new String[] {"moderator", "panelist", "presenter", "participant", "visitor"}) {
                Map<String, Object> tq = m("room", room, "role", role);
                JsonObject tok = ctx.call("webinars.webinarToken", tq, () -> c.webinars().webinarToken(tq));
                String url = J.str(tok, "joinURL", "data.joinURL", "data.url", "url", "data.join_url");
                if (url.isEmpty() && !J.str(tok, "data.token", "token", "data.jwt", "jwt").isEmpty()) {
                    url = "https://" + CONFERENCE_DOMAIN + "/" + room + "?jwt=" + J.str(tok, "data.token", "token", "data.jwt", "jwt");
                }
                links.add("items", Ui.item(humanize(role), url).set("href", url).set("copy", url));
            }
            card.child(Ui.text("Role links").set("heading", true)).child(links);
            p.add(card);

            Map<String, Object> rq = m("room", room, "limit", 50);
            JsonObject regs = ctx.call("webinars.listRegistrants", rq, () -> c.webinars().listRegistrants(rq));
            Ui.C rt = Ui.table("Name", "E-mail", "Registered");
            for (JsonObject r : J.list(regs, "registrants", "data")) {
                Ui.C row = Ui.row();
                row.add("cells", Ui.cell((J.str(r, "first_name") + " " + J.str(r, "last_name")).trim()));
                row.add("cells", Ui.cell(J.str(r, "email")));
                row.add("cells", Ui.cell(J.str(r, "created_at", "registered_at")));
                rt.add("rows", row);
            }
            rt.set("emptyState", Ui.empty("No registrants yet", "Share the visitor link or add a registrant."));
            Ui.C rf = Ui.form("webinars", "post", "Add registrant");
            rf.add("items", Ui.field("hidden", "op", "", "registrant"));
            rf.add("items", Ui.field("hidden", "room", "", room));
            rf.add("items", Ui.formRow()
                    .add("items", Ui.field("text", "first_name", "First name", "").set("required", true))
                    .add("items", Ui.field("text", "last_name", "Last name", ""))
                    .add("items", Ui.field("email", "email", "E-mail", "").set("required", true)));
            p.add(Ui.card("Registrants", "").child(rt).child(rf));
        }
        Ui.C t = Ui.table("Webinar", "Starts", "Ends", "");
        for (JsonObject w : J.list(list, "webinars", "schedules", "data")) {
            String r = J.str(w, "room", "meeting_id");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(w, "title", "topic")).set("sub", r).set("subMono", true));
            row.add("cells", Ui.cell(when(J.str(w, "startAt", "start_at", "start_time"))));
            row.add("cells", Ui.cell(when(J.str(w, "endAt", "end_at", "end_time"))));
            row.add("actions", Ui.link("View", "webinars?room=" + enc(r)).set("style", "secondary").set("sm", true));
            row.add("actions", Ui.post("Delete", "webinars", Map.of("op", "delete", "room", r), "Delete this webinar?").set("style", "ghost").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No webinars yet", "Schedule one below."));
        p.add(Ui.card("Webinars", "").child(t));

        java.time.LocalDateTime start = java.time.LocalDateTime.now().plusDays(1).withMinute(0).withSecond(0).withNano(0);
        Ui.C f = Ui.form("webinars", "post", "Schedule webinar");
        f.add("items", Ui.field("hidden", "op", "", "schedule"));
        f.add("items", Ui.formRow()
                .add("items", Ui.field("text", "title", "Title", "").set("required", true))
                .add("items", Ui.field("text", "timezone", "Time zone", "UTC").set("required", true)));
        f.add("items", Ui.formRow()
                .add("items", Ui.field("datetime-local", "startAt", "Starts", start.toString().substring(0, 16)).set("required", true))
                .add("items", Ui.field("datetime-local", "endAt", "Ends", start.plusHours(1).toString().substring(0, 16)).set("required", true)));
        f.add("items", Ui.field("textarea", "people", "People (one per line: name, e-mail, role)", "")
                .set("placeholder", "Anna Lee, anna@example.com, panelist\nRaj Kumar, raj@example.com, presenter")
                .set("hint", "Roles: moderator, panelist, presenter, participant."));
        f.add("items", Ui.field("url", "videoUrl", "Video URL (optional)", "").set("hint", "A pre-recorded video to play instead of a live stage."));
        f.add("items", Ui.checks().add("items", Ui.check("visitors", "1", "Visitors mode (large audience)", true)));
        p.add(Ui.card("Schedule a webinar", "").child(f));
        return p;
    }

    private static boolean isPlanError(Ctx ctx) {
        String e = ctx.lastError == null ? "" : ctx.lastError.toLowerCase();
        return ctx.lastStatus == 403 || ctx.lastStatus == 402 || e.contains("plan") || e.contains("upgrade") || e.contains("subscription");
    }

    // =====================================================================================================
    // Subscription
    // =====================================================================================================

    public static Page subscription(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("subscription", "Subscription", "Your plan, licences and billing.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        if (ctx.isPost()) {
            String op = ctx.param("op");
            JsonObject res = null;
            switch (op) {
                case "quantity": {
                    Map<String, Object> q = m("qty", ctx.intParam("qty", 1));
                    res = ctx.call("subscriptions.updateLicenceQuantity", q, () -> c.subscriptions().updateLicenceQuantity(q));
                    break;
                }
                case "pause": {
                    Map<String, Object> q = m("months", ctx.intParam("months", 1));
                    res = ctx.call("subscriptions.pauseSubscription", q, () -> c.subscriptions().pauseSubscription(q));
                    break;
                }
                case "resume":
                    res = ctx.call("subscriptions.resumeSubscription", Map.of(), () -> c.subscriptions().resumeSubscription());
                    break;
                case "cancel": {
                    Map<String, Object> q = m("cancel_type", ctx.param("cancel_type", "end_of_term"));
                    res = ctx.call("subscriptions.cancelSubscription", q, () -> c.subscriptions().cancelSubscription(q));
                    break;
                }
                case "cancel-change":
                    res = ctx.call("subscriptions.cancelScheduledChange", Map.of(), () -> c.subscriptions().cancelScheduledChange());
                    break;
                case "switch": {
                    Map<String, Object> q = m("subscription_id", ctx.param("subscription_id"));
                    res = ctx.call("subscriptions.switchSubscription", q, () -> c.subscriptions().switchSubscription(q));
                    break;
                }
                default:
                    break;
            }
            flashResult(ctx, res, "Done", J.str(res, "message"));
            return p.redirect("subscription");
        }
        JsonObject mine = ctx.call("subscriptions.mySubscription", Map.of(), () -> c.subscriptions().mySubscription());
        JsonObject features = ctx.call("account.getCurrentSubscriptionFeatures", Map.of(), () -> c.account().getCurrentSubscriptionFeatures());
        JsonObject plan = J.obj(mine, "data.subscription", "subscription", "data");
        p.add(Ui.stats()
                .add("items", Ui.stat("Plan", J.str(plan, "subscription_name", "name", "plan_name", "plan.name")))
                .add("items", Ui.stat("Licences", J.str(plan, "quantity", "licence_quantity", "licenses", "qty")))
                .add("items", Ui.stat("Status", J.str(plan, "status", "subscription_status"))));
        Ui.C card = Ui.card("Plan", "mySubscription");
        card.child(kvFrom(plan));
        p.add(card);
        Ui.C feat = Ui.kv();
        JsonObject fo = J.obj(features, "data.features", "features", "data");
        int n = 0;
        for (Map.Entry<String, JsonElement> e : fo.entrySet()) {
            if (e.getValue().isJsonPrimitive() && n++ < 30) {
                feat.add("items", Ui.item(humanize(e.getKey()), e.getValue().getAsJsonPrimitive().isBoolean() || e.getValue().getAsString().matches("[01]")
                        ? (J.truthy(e.getValue()) ? "Yes" : "No") : e.getValue().getAsString()));
            }
        }
        if (n == 0) {
            for (JsonObject f : J.list(features, "features", "data")) {
                feat.add("items", Ui.item(J.str(f, "name", "feature", "value"), J.str(f, "value", "enabled", "status")));
            }
        }
        p.add(Ui.card("Features", "getCurrentSubscriptionFeatures").child(feat));

        JsonObject all = ctx.call("subscriptions.listUserSubscriptions", Map.of(), () -> c.subscriptions().listUserSubscriptions());
        Ui.C t = Ui.table("Subscription", "Plan", "Status", "");
        for (JsonObject s : J.list(all, "subscriptions", "data")) {
            String id = J.str(s, "id", "subscription_id");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(id).set("mono", true));
            row.add("cells", Ui.cell(J.str(s, "subscription_name", "name", "plan_name")));
            row.add("cells", Ui.cell("").set("badge", J.str(s, "status")));
            row.add("actions", Ui.post("Switch to this", "subscription", Map.of("op", "switch", "subscription_id", id),
                    "Switch your active subscription to " + id + "? New meetings use its licences.").set("style", "secondary").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No other subscriptions", ""));
        p.add(Ui.card("Your subscriptions", "listUserSubscriptions").child(t));

        Ui.C actions = Ui.card("Billing actions", "These change your real subscription and billing.");
        Ui.C qf = Ui.form("subscription", "post", "Update licences").set("inline", true)
                .set("confirm", "Change the number of licences? Your next invoice changes.");
        qf.add("items", Ui.field("hidden", "op", "", "quantity"));
        qf.add("items", Ui.field("number", "qty", "Licences", J.str(plan, "quantity", "licence_quantity", "qty").isEmpty() ? "1" : J.str(plan, "quantity", "licence_quantity", "qty")).set("min", 1));
        actions.child(qf);
        Ui.C pf = Ui.form("subscription", "post", "Pause").set("inline", true)
                .set("confirm", "Pause your subscription? Meetings stop working until it resumes.");
        pf.add("items", Ui.field("hidden", "op", "", "pause"));
        pf.add("items", Ui.select("months", "Pause for", "1", Ui.options("1", "1 month", "2", "2 months", "3", "3 months")));
        actions.child(pf);
        Ui.C cf = Ui.form("subscription", "post", "Cancel subscription").set("inline", true).set("danger", true)
                .set("confirm", "Cancel your subscription? Paid features end as chosen.");
        cf.add("items", Ui.field("hidden", "op", "", "cancel"));
        cf.add("items", Ui.select("cancel_type", "When", "end_of_term", Ui.options("end_of_term", "At the end of the term", "immediately", "Immediately")));
        actions.child(cf);
        actions.child(Ui.buttons()
                .add("items", Ui.link("Preview refund", "subscription?preview=1").set("style", "secondary"))
                .add("items", Ui.post("Resume", "subscription", Map.of("op", "resume"), "Resume your subscription? Billing restarts.").set("style", "secondary"))
                .add("items", Ui.post("Cancel scheduled change", "subscription", Map.of("op", "cancel-change"), "Cancel the scheduled plan change?").set("style", "secondary")));
        if (!ctx.param("preview").isEmpty()) {
            JsonObject r = ctx.call("subscriptions.refundPreview", Map.of(), () -> c.subscriptions().refundPreview());
            if (r != null) {
                actions.child(Ui.text("Refund preview").set("heading", true)).child(kvFrom(J.obj(r, "data")));
            }
        }
        p.add(actions);
        return p;
    }

    // =====================================================================================================
    // Notifications
    // =====================================================================================================

    static final String[][] NOTIFICATION_SETTINGS = {{"email_notification", "E-mail notifications"},
        {"participant_notify_email", "E-mail me when participants join"}, {"push_notification", "Push notifications"},
        {"sms_notification", "SMS notifications"}};

    public static Page notifications(Ctx ctx) {
        MeetHourClient c = client(ctx);
        Page p = new Page("notifications", "Notifications", "What Meet Hour has told you.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        if (ctx.isPost()) {
            JsonObject res;
            if (ctx.param("op").equals("read")) {
                Map<String, Object> q = m("ids", ints(ctx.params("ids")), "all", 1);
                res = ctx.call("notifications.markNotificationsRead", q, () -> c.notifications().markNotificationsRead(q));
            } else {
                Map<String, Object> q = new LinkedHashMap<>();
                List<String> on = ctx.params("settings");
                for (String[] s : NOTIFICATION_SETTINGS) {
                    q.put(s[0], on.contains(s[0]) ? 1 : 0);
                }
                res = ctx.call("notifications.saveNotificationSettings", q, () -> c.notifications().saveNotificationSettings(q));
            }
            flashResult(ctx, res, "Saved", J.str(res, "message"));
            return p.redirect("notifications");
        }
        int page = Math.max(1, ctx.intParam("page", 1));
        Map<String, Object> q = m("limit", 20, "page", page);
        JsonObject res = ctx.call("notifications.notificationCentre", q, () -> c.notifications().notificationCentre(q));
        Ui.C t = Ui.table("Notification", "Received", "");
        List<String> unread = new ArrayList<>();
        for (JsonObject n : J.list(res, "notifications", "data")) {
            boolean isUnread = !J.truthy(n.get("is_read")) && !J.truthy(n.get("read_at")) && !J.truthy(n.get("read"));
            String id = J.str(n, "id");
            if (isUnread) {
                unread.add(id);
            }
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(n, "title", "subject", "type")).set("sub", J.str(n, "message", "body", "description")));
            row.add("cells", Ui.cell(J.str(n, "created_at", "date")));
            row.add("cells", Ui.cell("").set("badge", isUnread ? "Unread" : "Read").set("badgeKind", isUnread ? "warning" : "muted"));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No notifications", "Meet Hour's messages to you appear here."));
        t.set("pagination", pagination(res, page, "notifications?page="));
        Map<String, String> fields = new LinkedHashMap<>();
        fields.put("op", "read");
        Ui.C card = Ui.card("Notification centre", unread.size() + " unread");
        card.set("actions", List.of(Ui.post("Mark all read", "notifications", fields, "").set("style", "secondary").set("sm", true)
                .set("multi", Map.of("ids", unread))));
        card.child(t);
        p.add(card);

        JsonObject me = ctx.call("account.getUserDetails", Map.of(), () -> c.account().getUserDetails());
        Ui.C f = Ui.form("notifications", "post", "Save settings");
        f.add("items", Ui.field("hidden", "op", "", "settings"));
        Ui.C checks = Ui.checks();
        for (String[] s : NOTIFICATION_SETTINGS) {
            checks.add("items", Ui.check("settings", s[0], s[1], J.truthy(J.at(me, "data." + s[0])) || J.truthy(J.at(me, s[0]))).set("switch", true));
        }
        f.add("items", checks);
        p.add(Ui.card("Settings", "saveNotificationSettings").child(f));
        return p;
    }

    // =====================================================================================================
    // Webhooks
    // =====================================================================================================

    public static Page webhooks(Ctx ctx) {
        Page p = new Page("webhooks", "Webhooks", "Events Meet Hour sends to this example.");
        if (ctx.isPost()) {
            if (ctx.param("op").equals("clear")) {
                WebhookStore.clear();
                ctx.flash("success", "Cleared", "The event list is empty.");
            } else {
                String secret = ctx.conn.webhookSecret.isEmpty() ? "whsec_test" : ctx.conn.webhookSecret;
                String body = "{\"event_type\":\"join_meeting\",\"event_id\":\"evt_test_" + System.currentTimeMillis()
                        + "\",\"timestamp\":\"" + java.time.LocalDateTime.now().withNano(0).toString().replace('T', ' ')
                        + "\",\"data\":{\"meeting_id\":\"MH0000000000\",\"attendee\":{\"name\":\"Test attendee\"}}}";
                String sig = Webhooks.computeSignature(body, secret);
                WebhookStore.receive(body, sig, ctx.conn.webhookSecret.isEmpty() ? secret : ctx.conn.webhookSecret);
                ctx.flash("success", "Test event sent", "A join_meeting event signed with " + (ctx.conn.webhookSecret.isEmpty() ? "the test secret whsec_test" : "your webhook secret") + " was passed to the receiver.");
            }
            return p.redirect("webhooks");
        }
        String url = ctx.origin() + "/webhooks/receive";
        Ui.C setup = Ui.card("Receiver", "Paste this URL in the portal: Developers > Webhook Setup.");
        Ui.C kv = Ui.kv();
        kv.add("items", Ui.item("Receiver URL", url).set("mono", true).set("copy", url));
        kv.add("items", Ui.item("Signature header", Webhooks.SIGNATURE_HEADER + " (hex HMAC-SHA256 of the raw body)"));
        kv.add("items", Ui.item("Signing secret", ctx.conn.webhookSecret.isEmpty() ? "Not set: add MEETHOUR_WEBHOOK_SECRET to .env. Events are rejected until then." : "Set (hidden)"));
        setup.child(kv);
        setup.child(Ui.buttons()
                .add("items", Ui.post("Send a signed test event", "webhooks", Map.of("op", "test"), "").set("style", "secondary"))
                .add("items", Ui.post("Clear events", "webhooks", Map.of("op", "clear"), "Clear the event list?").set("style", "ghost")));
        if (ctx.origin().contains("localhost") || ctx.origin().contains("127.0.0.1")) {
            setup.child(Ui.alert("warning", "Local URL", "Meet Hour can't reach localhost. Use a tunnel (for example ngrok or cloudflared) and paste its URL with /webhooks/receive."));
        }
        p.add(setup);
        Ui.C t = Ui.table("Event", "Received", "Signature", "");
        List<WebhookStore.Event> events = WebhookStore.all();
        String show = ctx.param("event");
        WebhookStore.Event shown = null;
        for (WebhookStore.Event e : events) {
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(e.type).set("sub", e.eventId).set("subMono", true));
            row.add("cells", Ui.cell(e.receivedAt));
            row.add("cells", Ui.cell("").set("badge", e.verified ? "Valid" : e.reason).set("badgeKind", e.verified ? "success" : "danger"));
            row.add("actions", Ui.link("Payload", "webhooks?event=" + e.seq).set("style", "secondary").set("sm", true));
            t.add("rows", row);
            if (String.valueOf(e.seq).equals(show)) {
                shown = e;
            }
        }
        if (shown == null && !events.isEmpty()) {
            shown = events.get(0);
        }
        t.set("emptyState", Ui.empty("No events yet", "Events appear here as Meet Hour delivers them (last 50 are kept)."));
        p.add(Ui.card("Last 50 events", "").child(t));
        if (shown != null) {
            p.add(Ui.card("Payload: " + shown.type, shown.receivedAt).child(Ui.code(shown.payload)));
        }
        ctx.calls.add(m("method", "Webhooks.verifySignature / Webhooks.parseEvent", "request", "POST " + url + "\n" + Webhooks.SIGNATURE_HEADER + ": <hex>",
                "response", shown == null ? "" : shown.payload, "ok", true));
        return p;
    }

    // =====================================================================================================
    // API Explorer
    // =====================================================================================================

    public static Page explorer(Ctx ctx) {
        Page p = new Page("explorer", "API Explorer", "Call any endpoint and see the raw request and response.");
        String name = ctx.param("endpoint", "upcomingMeetings");
        Endpoint ep = Endpoints.get(name);
        if (ep == null) {
            ep = Endpoints.get("upcomingMeetings");
            name = ep.getName();
        }
        Map<String, List<Ui.C>> groups = new TreeMap<>();
        for (Endpoint e : Endpoints.all()) {
            groups.computeIfAbsent(e.getModule(), k -> new ArrayList<>()).add(Ui.option(e.getName(), e.getName()).set("selected", e.getName().equals(name)));
        }
        List<Ui.C> optgroups = new ArrayList<>();
        for (Map.Entry<String, List<Ui.C>> g : groups.entrySet()) {
            optgroups.add(new Ui.C().set("label", g.getKey()).set("options", g.getValue()));
        }
        Ui.C pick = Ui.form("explorer", "get", "Load").set("inline", true).set("autosubmit", true);
        pick.add("items", Ui.field("select", "endpoint", "Endpoint", name).set("groups", optgroups).set("autosubmit", true));
        p.add(Ui.card("Endpoint", Endpoints.all().size() + " endpoints from the SDK's endpoint table").child(pick));

        Ui.C info = Ui.kv();
        info.add("items", Ui.item("Method", ep.getModule() + "." + ep.getName()).set("mono", true));
        info.add("items", Ui.item("HTTP", ep.getHttp() + " /" + (ep.isVersioned() ? "api/v1.2/" : "") + ep.getPath()).set("mono", true));
        info.add("items", Ui.item("Required", String.join(", ", ep.getRequired())));
        info.add("items", Ui.item("Optional", String.join(", ", ep.getOptional())));
        info.add("items", Ui.item("Needs a token", ep.isAuth() ? "Yes" : "No"));

        JsonObject template = new JsonObject();
        for (String f : ep.getRequired()) {
            if (!(ep.getModule().equals("auth") && (f.equals("client_id") || f.equals("client_secret")))) {
                template.addProperty(f, "");
            }
        }
        String body = ctx.isPost() ? ctx.param("body") : J.pretty(template);
        Ui.C f = Ui.form("explorer?endpoint=" + enc(name), "post", "Send");
        f.add("items", Ui.field("textarea", "body", "JSON body", body).set("rows", 10).set("mono", true)
                .set("hint", ep.getModule().equals("auth") ? "client_id and client_secret are filled in from Settings." : "Prefilled with the required fields."));
        Ui.C card = Ui.card(ep.getName(), "").child(info).child(f);
        p.add(card);

        if (ctx.isPost()) {
            MeetHourClient c = ep.isAuth() ? client(ctx) : ctx.conn.anonymous();
            if (c == null) {
                p.add(Ui.notConnected());
                return p;
            }
            JsonObject params;
            try {
                params = J.parseObject(body);
            } catch (RuntimeException e) {
                ctx.fieldErrors.put("body", "Not valid JSON. Check quotes, commas and braces.");
                return p;
            }
            if (ep.getModule().equals("auth")) {
                if (!params.has("client_id")) {
                    params.addProperty("client_id", ctx.conn.clientId);
                }
                if (!params.has("client_secret")) {
                    params.addProperty("client_secret", ctx.conn.clientSecret);
                }
            }
            String url = c.urlFor(ep);
            final JsonObject sent = params;
            final String epName = ep.getName();
            JsonObject res = ctx.call(ep.getModule() + "." + name + " via client.call", redact(params), () -> c.call(epName, sent));
            Ui.C out = Ui.card("Response", "HTTP " + (ctx.lastStatus == 0 ? "— (not sent)" : String.valueOf(ctx.lastStatus)));
            out.child(Ui.kv().add("items", Ui.item("Request", ep.getHttp() + " " + url).set("mono", true)));
            Map<String, Object> last = ctx.calls.get(ctx.calls.size() - 1);
            out.child(Ui.code(String.valueOf(last.get("response"))));
            out.set("badge", res != null ? "Success" : "Error").set("badgeKind", res != null ? "success" : "danger");
            p.add(out);
        }
        return p;
    }

    private static JsonObject redact(JsonObject params) {
        JsonObject copy = params.deepCopy();
        for (String k : new String[] {"client_secret", "password", "refresh_token"}) {
            if (copy.has(k)) {
                copy.addProperty(k, "********");
            }
        }
        return copy;
    }

    // =====================================================================================================
    // helpers
    // =====================================================================================================

    /** The connected SDK client, connecting with .env credentials on first use; null when not connected. */
    static MeetHourClient client(Ctx ctx) {
        ctx.conn.autoConnect(ctx);
        return ctx.conn.isConnected() ? ctx.conn.client() : null;
    }

    static Map<String, Object> m(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            out.put((String) kv[i], kv[i + 1]);
        }
        return out;
    }

    static void flashResult(Ctx ctx, JsonObject res, String title, String message) {
        if (res != null) {
            ctx.flash("success", title, message.isEmpty() ? "The request succeeded." : message);
        } else if (!ctx.alerts.isEmpty()) {
            Ui.C a = ctx.alerts.get(0);
            ctx.flash("danger", a.str("title"), a.str("text"));
        }
    }

    static String enc(String s) {
        return java.net.URLEncoder.encode(s == null ? "" : s, java.nio.charset.StandardCharsets.UTF_8);
    }

    static String pcodeParam(JsonObject mt) {
        String pc = J.str(mt, "pcode", "encrypted_passcode");
        return pc.isEmpty() ? "" : "&pcode=" + enc(pc);
    }

    static String duration(JsonObject mt) {
        int min = minutes(mt);
        if (min <= 0) {
            return J.str(mt, "duration");
        }
        return (min / 60 > 0 ? min / 60 + " h" : "") + (min % 60 > 0 ? (min / 60 > 0 ? " " : "") + min % 60 + " min" : "");
    }

    static int minutes(JsonObject mt) {
        String h = J.str(mt, "duration_hr");
        String mm = J.str(mt, "duration_min");
        try {
            if (!h.isEmpty() || !mm.isEmpty()) {
                return (h.isEmpty() ? 0 : Integer.parseInt(h)) * 60 + (mm.isEmpty() ? 0 : Integer.parseInt(mm));
            }
            String d = J.str(mt, "duration");
            if (d.contains(":")) {
                String[] parts = d.split(":");
                return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
            }
            return d.isEmpty() ? 0 : Integer.parseInt(d);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** True when the signed-in user organizes the meeting (or when that can't be told). */
    static boolean isOrganizer(Ctx ctx, JsonObject mt) {
        String owner = J.str(mt, "user_id", "owner_id");
        return owner.isEmpty() || ctx.conn.userId().isEmpty() || owner.equals(ctx.conn.userId());
    }

    /** The API's recurrence_type (1/2/3 or a name) as the form's value. */
    static String recurrenceKey(String type) {
        switch (type) {
            case "1": return "daily";
            case "2": return "weekly";
            case "3": return "monthly";
            default: return type.toLowerCase(java.util.Locale.ROOT);
        }
    }

    static String recurring(JsonObject mt) {
        if (!J.truthy(mt.get("is_recurring"))) {
            return "One-time";
        }
        String t = J.str(mt, "recurrence_type", "recurring_type");
        switch (t) {
            case "1": return "Daily";
            case "2": return "Weekly";
            case "3": return "Monthly";
            case "": return "Recurring";
            default: return humanize(t);
        }
    }

    /** Options the server treats as on when the key is missing (presentation mode, share audio, share video). */
    private static final java.util.Set<String> ON_BY_DEFAULT = java.util.Set.of("PRESENTATION_MODE", "SHARE_AUDIO", "SHARE_VIDEO");

    static String onOff(JsonObject settings, String key) {
        JsonElement v = settings.get(key);
        if (v == null && ON_BY_DEFAULT.contains(key)) {
            return "On";
        }
        if (v == null) {
            JsonElement opts = settings.get("options");
            if (opts != null && opts.isJsonArray()) {
                for (JsonElement o : opts.getAsJsonArray()) {
                    if (o.isJsonPrimitive() && o.getAsString().equals(key)) {
                        return "On";
                    }
                }
            }
            return "Off";
        }
        return J.truthy(v) ? "On" : "Off";
    }

    static String humanize(String key) {
        String s = key.replace('_', ' ').replaceAll("([a-z])([A-Z])", "$1 $2").trim().toLowerCase();
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    /** "2026-12-24 10:00:00" -> "24 Dec 2026, 10:00 AM"; anything else is shown as it is. */
    static String when(String apiDateTime) {
        if (apiDateTime.matches("\\d{12,}")) { // epoch milliseconds (webinar schedules)
            return java.time.Instant.ofEpochMilli(Long.parseLong(apiDateTime)).atZone(java.time.ZoneOffset.UTC)
                    .format(java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy, hh:mm a", java.util.Locale.ENGLISH)) + " UTC";
        }
        try {
            java.time.LocalDateTime t = java.time.LocalDateTime.parse(apiDateTime.trim().replace(' ', 'T'));
            return t.format(java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy, hh:mm a", java.util.Locale.ENGLISH));
        } catch (RuntimeException e) {
            return apiDateTime;
        }
    }

    /** "2026-12-24" -> "24-12-2026" (the API accepts d-m-Y). */
    static String dmy(String isoDate) {
        if (isoDate.matches("\\d{4}-\\d{2}-\\d{2}")) {
            return isoDate.substring(8, 10) + "-" + isoDate.substring(5, 7) + "-" + isoDate.substring(0, 4);
        }
        return isoDate;
    }

    /** "14:30" -> {"02:30", "PM"}. */
    static String[] time12(String hhmm) {
        if (!hhmm.matches("\\d{1,2}:\\d{2}.*")) {
            return new String[] {hhmm, "AM"};
        }
        int h = Integer.parseInt(hhmm.substring(0, hhmm.indexOf(':')));
        String mm = hhmm.substring(hhmm.indexOf(':') + 1, hhmm.indexOf(':') + 3);
        String meridiem = h >= 12 ? "PM" : "AM";
        int h12 = h % 12 == 0 ? 12 : h % 12;
        return new String[] {String.format("%02d:%s", h12, mm), meridiem};
    }

    static List<Integer> ints(List<String> values) {
        List<Integer> out = new ArrayList<>();
        for (String v : values) {
            try {
                out.add(Integer.parseInt(v.trim()));
            } catch (NumberFormatException ignored) {
                // skip
            }
        }
        return out;
    }

    static Ui.C pagination(JsonObject res, int page, String hrefPrefix) {
        String pages = J.str(res, "total_pages", "data.total_pages", "last_page", "data.last_page");
        String total = J.str(res, "total_records", "data.total_records", "total", "data.total");
        int last;
        try {
            last = pages.isEmpty() ? 1 : Integer.parseInt(pages);
        } catch (NumberFormatException e) {
            last = 1;
        }
        Ui.C pg = new Ui.C().set("text", "Page " + page + " of " + Math.max(last, 1) + (total.isEmpty() ? "" : " · " + total + " total"));
        pg.set("prev", page > 1 ? hrefPrefix + (page - 1) : "");
        pg.set("next", page < last ? hrefPrefix + (page + 1) : "");
        return pg;
    }

    /** A definition list of an object's simple fields. */
    static Ui.C kvFrom(JsonObject o) {
        Ui.C kv = Ui.kv();
        int n = 0;
        for (Map.Entry<String, JsonElement> e : o.entrySet()) {
            JsonElement v = e.getValue();
            if (n >= 16) {
                break;
            }
            if (v.isJsonPrimitive()) {
                kv.add("items", Ui.item(humanize(e.getKey()), v.getAsString()));
                n++;
            } else if (v.isJsonArray() && ((JsonArray) v).size() > 0 && ((JsonArray) v).get(0).isJsonPrimitive()) {
                List<String> vals = new ArrayList<>();
                for (JsonElement x : v.getAsJsonArray()) {
                    vals.add(x.getAsString());
                }
                kv.add("items", Ui.item(humanize(e.getKey()), String.join(", ", vals)));
                n++;
            }
        }
        if (n == 0) {
            kv.add("items", Ui.item("Details", "No data"));
        }
        return kv;
    }

    /**
     * A table over rows whose exact fields vary: each column is {label, path1, path2...}; columns no row has are
     * dropped. Each row's "id" is set from meeting_id/id for actions.
     */
    static Ui.C autoTable(List<JsonObject> rows, String[][] columns) {
        List<String[]> used = new ArrayList<>();
        for (String[] col : columns) {
            String[] paths = java.util.Arrays.copyOfRange(col, 1, col.length);
            for (JsonObject r : rows) {
                if (!J.str(r, paths).isEmpty()) {
                    used.add(col);
                    break;
                }
            }
        }
        if (used.isEmpty() && !rows.isEmpty()) {
            for (Map.Entry<String, JsonElement> e : rows.get(0).entrySet()) {
                if (e.getValue().isJsonPrimitive() && used.size() < 5) {
                    used.add(new String[] {humanize(e.getKey()), e.getKey()});
                }
            }
        }
        String[] labels = new String[used.size() + 1];
        for (int i = 0; i < used.size(); i++) {
            labels[i] = used.get(i)[0];
        }
        labels[used.size()] = "";
        Ui.C t = Ui.table(labels);
        for (JsonObject r : rows) {
            Ui.C row = Ui.row().set("id", J.str(r, "meeting_id", "id"));
            for (String[] col : used) {
                row.add("cells", Ui.cell(J.str(r, java.util.Arrays.copyOfRange(col, 1, col.length))));
            }
            t.add("rows", row);
        }
        return t;
    }
}
