package io.meethour.example;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import go.meethour.io.javasdk.MeetHourClient;
import go.meethour.io.javasdk.MeetHourFile;

/**
 * The Webinars page (Web/_shared/PAGES.md): the list, the schedule form, and one webinar's tabs: Overview,
 * Registration, Registrants, Payments and People. Every call goes through the SDK's {@code client.webinars()}.
 */
public final class Webinars {
    static final String[] ROLES = {"moderator", "panelist", "presenter", "participant", "visitor"};
    static final String[] FIELD_KEYS = {"phone", "org", "job_title", "country"};
    static final String[][] FIELD_LABELS = {{"phone", "Phone"}, {"org", "Organization"}, {"job_title", "Job title"}, {"country", "Country"}};
    static final String[][] REMINDERS = {{"1440", "1 day before"}, {"60", "1 hour before"}, {"15", "15 minutes before"}};
    static final String[] TABS = {"overview", "registration", "registrants", "payments", "people"};
    /** Currencies without minor units; every other amount from the API is in cents (or the like). */
    private static final Set<String> ZERO_DECIMAL = Set.of("jpy", "krw", "vnd", "clp", "isk", "ugx", "xaf", "xof", "pyg", "rwf");

    private Webinars() {
    }

    public static Page page(Ctx ctx) {
        MeetHourClient c = Pages.client(ctx);
        Page p = new Page("webinars", "Webinars", "Webinars with registration, panelists and an audience.");
        if (c == null) {
            return p.add(Ui.notConnected());
        }
        String room = ctx.param("webinar", ctx.param("room"));
        if (ctx.isPost()) {
            return post(ctx, c, p, room);
        }
        if (!room.isEmpty() && ctx.param("export").equals("csv")) {
            return export(ctx, c, p, room);
        }
        return room.isEmpty() ? list(ctx, c, p) : detail(ctx, c, p, room);
    }

    // ---- list and schedule form ----

    private static Page list(Ctx ctx, MeetHourClient c, Page p) {
        JsonObject list = ctx.call("webinars.listWebinars", Map.of(), () -> c.webinars().listWebinars());
        if (list == null && Pages.isPlanError(ctx)) {
            return planWarning(ctx, p);
        }
        Ui.C t = Ui.table("Webinar", "Starts", "Ends", "");
        for (JsonObject w : J.list(list, "webinars", "schedules", "data")) {
            String r = J.str(w, "room", "meeting_id");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(w, "title", "topic")).set("sub", r).set("subMono", true));
            row.add("cells", Ui.cell(Pages.when(J.str(w, "startAt", "start_at", "start_time"))));
            row.add("cells", Ui.cell(Pages.when(J.str(w, "endAt", "end_at", "end_time"))));
            row.add("actions", Ui.link("Open", "webinars?webinar=" + Pages.enc(r)).set("style", "secondary").set("sm", true));
            row.add("actions", Ui.post("Delete", "webinars", Map.of("op", "delete", "webinar", r), "Delete this webinar?").set("style", "ghost").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No webinars yet", "Schedule one below."));
        p.add(Ui.card("Webinars", "").child(t));
        p.add(Ui.text("Schedule a webinar").set("heading", true));
        p.add(scheduleForm(ctx));
        return p;
    }

    static Ui.C scheduleForm(Ctx ctx) {
        java.time.LocalDateTime start = java.time.LocalDateTime.now().plusDays(1).withMinute(0).withSecond(0).withNano(0);
        Ui.C f = Ui.form("webinars", "post", "Schedule webinar").set("cls", "mh-schedule-main");
        f.add("items", Ui.field("hidden", "op", "", "schedule"));
        f.add("items", Ui.section(1, "Basics")
                .add("items", Ui.field("text", "title", "Title", "").set("required", true))
                .add("items", Ui.field("url", "videoUrl", "Video URL (optional)", "").set("hint", "A pre-recorded video to play instead of a live stage.")));
        f.add("items", Ui.section(2, "When")
                .add("items", Ui.formRow()
                        .add("items", Ui.field("datetime-local", "startAt", "Starts", start.toString().substring(0, 16)).set("required", true))
                        .add("items", Ui.field("datetime-local", "endAt", "Ends", start.plusHours(1).toString().substring(0, 16)).set("required", true))
                        .add("items", Ui.field("text", "timezone", "Time zone", "UTC").set("required", true))));
        f.add("items", Ui.section(3, "People")
                .add("items", Ui.field("textarea", "people", "People (one per line: name, e-mail, role)", "")
                        .set("placeholder", "Anna Lee, anna@example.com, panelist\nRaj Kumar, raj@example.com, presenter")
                        .set("hint", "Roles: moderator, panelist, presenter, participant, visitor."))
                .add("items", Ui.checks()
                        .add("items", Ui.check("visitors", "1", "Audience (visitors: watch without joining the stage)", true))
                        .add("items", Ui.check("notify", "1", "Notify people (e-mail their role links)", false))));
        f.add("items", Ui.section(4, "Registration")
                .add("items", Ui.formRow()
                        .add("items", Ui.select("registration_mode", "Registration", "none",
                                Ui.options("none", "No registration", "page", "Meet Hour registration page", "external", "External registration")))
                        .add("items", Ui.field("number", "registration_capacity", "Capacity", "").set("min", 1).set("hint", "Leave empty for no limit."))
                        .add("items", Ui.field("url", "registration_external_url", "External registration URL", ""))));
        return f;
    }

    // ---- one webinar ----

    private static Page detail(Ctx ctx, MeetHourClient c, Page p, String room) {
        p.action(Ui.link("Back to webinars", "webinars").set("style", "secondary"));
        String tab = ctx.param("tab", "overview");
        Map<String, Object> q = Pages.m("room", room);
        JsonObject w = ctx.call("webinars.viewWebinar", q, () -> c.webinars().viewWebinar(q));
        if (w == null && Pages.isPlanError(ctx)) {
            return planWarning(ctx, p);
        }
        Ui.C tabs = Ui.tabs();
        tabs.add("tabs", Ui.tab("tab-overview", "Overview", tab.equals("overview")).child(overview(ctx, c, w, room)));
        tabs.add("tabs", Ui.tab("tab-registration", "Registration", tab.equals("registration")).child(registration(ctx, c, room)));
        tabs.add("tabs", Ui.tab("tab-registrants", "Registrants", tab.equals("registrants")).child(registrants(ctx, c, room)));
        tabs.add("tabs", Ui.tab("tab-payments", "Payments", tab.equals("payments")).child(payments(ctx, c, room)));
        tabs.add("tabs", Ui.tab("tab-people", "People", tab.equals("people")).child(people(ctx, c, room)));
        String title = J.str(w, "schedule.title", "data.schedule.title", "meeting.topic", "data.title");
        p.add(Ui.card(title.isEmpty() ? "Webinar " + room : title, room).child(tabs));
        return p;
    }

    private static Ui.C overview(Ctx ctx, MeetHourClient c, JsonObject w, String room) {
        JsonObject d = J.obj(w, "schedule", "data.schedule", "data", "webinar");
        Ui.C box = Ui.c("group");
        Ui.C kv = Ui.kv();
        kv.add("items", Ui.item("Room", room).set("mono", true).set("copy", room));
        kv.add("items", Ui.item("Starts", Pages.when(J.str(d, "startAt", "start_at", "start_time"))));
        kv.add("items", Ui.item("Ends", Pages.when(J.str(d, "endAt", "end_at", "end_time"))));
        kv.add("items", Ui.item("Time zone", J.str(d, "timezone")));
        kv.add("items", Ui.item("Registration", Pages.humanize(J.str(w, "registration.mode", "data.registration.mode"))));
        String joinUrl = J.str(w, "joinURL", "data.joinURL");
        if (!joinUrl.isEmpty()) {
            kv.add("items", Ui.item("Join link", joinUrl).set("href", joinUrl).set("copy", joinUrl));
        }
        box.child(kv);
        Ui.C links = Ui.kv();
        for (String role : ROLES) {
            Map<String, Object> tq = Pages.m("room", room, "role", role);
            JsonObject tok = ctx.call("webinars.webinarToken", tq, () -> c.webinars().webinarToken(tq));
            String url = J.str(tok, "joinURL", "data.joinURL", "data.url", "url");
            String token = J.str(tok, "jwt", "data.jwt", "token", "data.token");
            if (url.isEmpty() && !token.isEmpty()) {
                url = "https://" + Pages.CONFERENCE_DOMAIN + "/" + room + "?jwt=" + token;
            }
            links.add("items", Ui.item(Pages.humanize(role), url).set("href", url).set("copy", url));
        }
        box.child(Ui.text("Role links").set("heading", true)).child(links);
        box.child(Ui.buttons().add("items", Ui.post("Delete webinar", "webinars", Map.of("op", "delete", "webinar", room),
                "Delete this webinar? People with links can no longer join.").set("style", "danger")));
        return box;
    }

    private static Ui.C registration(Ctx ctx, MeetHourClient c, String room) {
        Map<String, Object> q = Pages.m("room", room);
        JsonObject res = ctx.call("webinars.viewRegistration", q, () -> c.webinars().viewRegistration(q));
        JsonObject reg = J.obj(res, "registration", "data.registration");
        Ui.C box = Ui.c("group");
        Ui.C summary = Ui.kv();
        summary.add("items", Ui.item("Registrants", J.str(reg, "count", "registered", "registrants_count")));
        summary.add("items", Ui.item("Seats left", J.str(reg, "seats_left", "remaining")));
        String banner = J.str(reg, "banner_url");
        if (!banner.isEmpty()) {
            summary.add("items", Ui.item("Banner", banner).set("href", banner));
        }
        box.child(summary);

        Ui.C f = Ui.form("webinars", "post", "Save registration").set("multipart", true);
        f.add("items", Ui.field("hidden", "op", "", "registration"));
        f.add("items", Ui.field("hidden", "webinar", "", room));
        f.add("items", Ui.formRow()
                .add("items", Ui.select("mode", "Registration", J.str(reg, "mode").isEmpty() ? "none" : J.str(reg, "mode"),
                        Ui.options("none", "No registration", "page", "Meet Hour registration page", "external", "External registration")))
                .add("items", Ui.field("url", "external_url", "External URL", J.str(reg, "external_url")))
                .add("items", Ui.field("number", "capacity", "Capacity", J.str(reg, "capacity")).set("min", 1))
                .add("items", Ui.field("datetime-local", "closes_at", "Closes at", localInput(J.str(reg, "closes_at")))));
        f.add("items", Ui.checks().add("items", Ui.check("open", "1", "Open for registration", reg.size() == 0 || J.truthy(reg.get("open")))));

        Ui.C fields = Ui.fieldset("Fields");
        Ui.C fieldRow = Ui.formRow();
        JsonObject current = J.obj(reg, "fields");
        for (String[] fl : FIELD_LABELS) {
            String v = J.str(current, fl[0]);
            fieldRow.add("items", Ui.select("field_" + fl[0], fl[1], v.isEmpty() ? "off" : v,
                    Ui.options("off", "Off", "optional", "Optional", "required", "Required")));
        }
        fields.add("items", fieldRow);
        fields.add("items", Ui.field("textarea", "questions", "Custom questions", questionsText(reg))
                .set("placeholder", "What's your role? | select | required | Developer; Manager\nAnything to ask the speakers? | textarea")
                .set("hint", "One per line: label | type (text, textarea, number, select, checkbox) | required | options separated by ;"));
        f.add("items", fields);

        Ui.C page = Ui.fieldset("Registration page");
        page.add("items", Ui.field("textarea", "highlights", "Highlights (one per line)", lines(reg, "highlights")));
        page.add("items", Ui.checks()
                .add("items", Ui.check("show_speakers", "1", "Show speakers", J.truthy(reg.get("show_speakers"))))
                .add("items", Ui.check("show_host", "1", "Show host", J.truthy(reg.get("show_host"))))
                .add("items", Ui.check("show_seats_left", "1", "Show seats left", J.truthy(reg.get("show_seats_left")))));
        page.add("items", Ui.formRow()
                .add("items", Ui.field("file", "banner", "Banner image", "").set("accept", "image/*"))
                .add("items", Ui.checks().add("items", Ui.check("remove_banner", "1", "Remove the current banner", false))));
        f.add("items", page);

        Ui.C price = Ui.fieldset("Price and reminders");
        JsonObject pr = J.obj(reg, "price");
        price.add("items", Ui.formRow()
                .add("items", Ui.field("number", "price_amount", "Price", majorAmount(pr)).set("min", 0).set("step", "0.01")
                        .set("hint", "Leave empty for a free webinar."))
                .add("items", Ui.select("price_currency", "Currency", J.str(pr, "currency").isEmpty() ? "usd" : J.str(pr, "currency").toLowerCase(Locale.ROOT),
                        Ui.options("usd", "USD", "eur", "EUR", "gbp", "GBP", "inr", "INR", "aud", "AUD", "cad", "CAD", "jpy", "JPY"))));
        Ui.C rem = Ui.checks().set("label", "Reminders");
        List<String> on = new ArrayList<>();
        JsonElement rs = J.at(reg, "reminders");
        if (rs != null && rs.isJsonArray()) {
            for (JsonElement r : rs.getAsJsonArray()) {
                on.add(r.getAsString());
            }
        }
        for (String[] r : REMINDERS) {
            rem.add("items", Ui.check("reminders", r[0], r[1], on.contains(r[0])));
        }
        price.add("items", rem);
        f.add("items", price);
        box.child(f);
        return box;
    }

    private static Ui.C registrants(Ctx ctx, MeetHourClient c, String room) {
        Ui.C box = Ui.c("group");
        String show = ctx.param("registrant");
        if (!show.isEmpty()) {
            Map<String, Object> vq = Pages.m("room", room, "registrant_id", show);
            JsonObject r = ctx.call("webinars.viewRegistrant", vq, () -> c.webinars().viewRegistrant(vq));
            JsonObject reg = J.obj(r, "registrant", "data.registrant");
            if (r != null) {
                Ui.C kv = Ui.kv();
                kv.add("items", Ui.item("Name", (J.str(reg, "first_name") + " " + J.str(reg, "last_name")).trim()));
                kv.add("items", Ui.item("E-mail", J.str(reg, "email")));
                kv.add("items", Ui.item("Registered", J.str(reg, "created_at", "registered_at")));
                String join = J.str(reg, "join_url");
                kv.add("items", Ui.item("Join link", join).set("href", join).set("copy", join));
                box.child(Ui.text("Registrant").set("heading", true)).child(kv);
            }
        }
        Map<String, Object> lq = Pages.m("room", room, "limit", 100);
        JsonObject list = ctx.call("webinars.listRegistrants", lq, () -> c.webinars().listRegistrants(lq));
        Ui.C t = Ui.table("Name", "E-mail", "Registered", "");
        t.set("selectForm", "registrants-bulk").set("selectName", "registrant_ids");
        for (JsonObject r : J.list(list, "registrants", "data")) {
            String id = J.str(r, "id", "registrant_id");
            Ui.C row = Ui.row().set("select", id);
            row.add("cells", Ui.cell((J.str(r, "first_name") + " " + J.str(r, "last_name")).trim()));
            row.add("cells", Ui.cell(J.str(r, "email")));
            row.add("cells", Ui.cell(J.str(r, "created_at", "registered_at")));
            row.add("actions", Ui.link("View", "webinars?webinar=" + Pages.enc(room) + "&tab=registrants&registrant=" + Pages.enc(id)).set("style", "secondary").set("sm", true));
            row.add("actions", Ui.post("Resend e-mail", "webinars", Map.of("op", "resend", "webinar", room, "registrant_id", id), "")
                    .set("style", "ghost").set("sm", true));
            row.add("actions", Ui.post("Delete", "webinars", Map.of("op", "registrant-delete", "webinar", room, "registrant_id", id),
                    "Delete this registrant? Their join link stops working.").set("style", "ghost").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No registrants yet", "Share the registration page, add someone, or import a list."));
        box.child(t);
        Ui.C bulk = Ui.form("webinars", "post", "Delete selected").set("id", "registrants-bulk").set("inline", true).set("danger", true)
                .set("confirm", "Delete the selected registrants?");
        bulk.add("items", Ui.field("hidden", "op", "", "registrant-delete"));
        bulk.add("items", Ui.field("hidden", "webinar", "", room));
        box.child(Ui.buttons()
                .add("items", Ui.link("Export CSV", "webinars?webinar=" + Pages.enc(room) + "&export=csv").set("style", "secondary").set("download", true)))
                .child(bulk);

        Ui.C add = Ui.form("webinars", "post", "Add registrant");
        add.add("items", Ui.field("hidden", "op", "", "registrant"));
        add.add("items", Ui.field("hidden", "webinar", "", room));
        add.add("items", Ui.formRow()
                .add("items", Ui.field("text", "first_name", "First name", "").set("required", true))
                .add("items", Ui.field("text", "last_name", "Last name", ""))
                .add("items", Ui.field("email", "email", "E-mail", "").set("required", true)));
        box.child(Ui.text("Add registrant").set("heading", true)).child(add);

        JsonObject groups = ctx.call("contacts.listGroups", Map.of(), () -> c.contacts().listGroups());
        List<Ui.C> groupOptions = new ArrayList<>();
        groupOptions.add(Ui.option("", "No group"));
        for (JsonObject g : J.list(groups, "groups")) {
            groupOptions.add(Ui.option(J.str(g, "id", "group_id"), J.str(g, "name")));
        }
        Ui.C imp = Ui.form("webinars", "post", "Import").set("multipart", true);
        imp.add("items", Ui.field("hidden", "op", "", "import"));
        imp.add("items", Ui.field("hidden", "webinar", "", room));
        imp.add("items", Ui.field("textarea", "paste", "Paste (one per line: e-mail, first name, last name)", "")
                .set("placeholder", "anna@example.com, Anna, Lee"));
        imp.add("items", Ui.formRow()
                .add("items", Ui.field("file", "csv", "or a CSV file", "").set("accept", ".csv,text/csv").set("hint", "Header row: email, first_name, last_name"))
                .add("items", Ui.select("contact_group_id", "or a contact group", "", groupOptions)));
        box.child(Ui.text("Import registrants").set("heading", true)).child(imp);
        return box;
    }

    private static Ui.C payments(Ctx ctx, MeetHourClient c, String room) {
        Map<String, Object> q = Pages.m("room", room);
        JsonObject res = ctx.call("webinars.listWebinarPayments", q, () -> c.webinars().listWebinarPayments(q));
        Ui.C t = Ui.table("Name", "E-mail", "Amount", "Gateway", "Status", "Paid at");
        for (JsonObject pay : J.list(res, "payments", "data")) {
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(pay, "name")));
            row.add("cells", Ui.cell(J.str(pay, "email")));
            row.add("cells", Ui.cell(money(J.str(pay, "amount"), J.str(pay, "currency"))));
            row.add("cells", Ui.cell(Pages.humanize(J.str(pay, "gateway"))));
            String status = J.str(pay, "status");
            row.add("cells", Ui.cell("").set("badge", Pages.humanize(status))
                    .set("badgeKind", status.equals("paid") || status.equals("succeeded") ? "success" : status.contains("refund") ? "warning" : ""));
            row.add("cells", Ui.cell(Pages.when(J.str(pay, "paid_at"))));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No payments", "Free webinars have no payments. Set a price on the Registration tab to sell seats."));
        return Ui.c("group").child(t);
    }

    private static Ui.C people(Ctx ctx, MeetHourClient c, String room) {
        Ui.C box = Ui.c("group");
        Map<String, Object> q = Pages.m("room", room);
        JsonObject res = ctx.call("webinars.listParticipants", q, () -> c.webinars().listParticipants(q));
        if (res == null && ctx.lastStatus == 404) {
            // The participants endpoints arrive with portal PR #1581; until then the API answers 404.
            if (!ctx.alerts.isEmpty()) {
                ctx.alerts.remove(ctx.alerts.size() - 1);
            }
            return box.child(Ui.alert("info", "People isn't available yet",
                    "Your Meet Hour server doesn't offer the webinar participants API yet. Use the role links on the Overview tab meanwhile."));
        }
        Ui.C t = Ui.table("Name", "Role", "Destination", "");
        for (JsonObject person : J.list(res, "participants", "data")) {
            String id = J.str(person, "id", "participant_id");
            Ui.C row = Ui.row();
            row.add("cells", Ui.cell(J.str(person, "name")).set("sub", J.str(person, "email")));
            row.add("cells", Ui.cell("").set("badge", Pages.humanize(J.str(person, "role"))));
            row.add("cells", Ui.cell(Pages.humanize(J.str(person, "initialDestination", "initial_destination"))));
            String join = J.str(person, "joinUrl", "join_url", "mainJoinUrl");
            if (!join.isEmpty()) {
                row.add("actions", Ui.copy(join).set("label", "Copy link"));
            }
            List<Ui.C> selects = new ArrayList<>();
            selects.add(new Ui.C().set("name", "role").set("label", "Role").set("options",
                    pick(Ui.options("moderator", "Moderator", "panelist", "Panelist", "presenter", "Presenter", "participant", "Participant", "visitor", "Visitor"),
                            J.str(person, "role"))));
            selects.add(new Ui.C().set("name", "initial_destination").set("label", "Destination").set("options",
                    pick(Ui.options("main", "Main", "backstage", "Backstage"), J.str(person, "initialDestination", "initial_destination"))));
            row.add("actions", Ui.post("Save", "webinars", Map.of("op", "person-update", "webinar", room, "participant_id", id), "")
                    .set("selects", selects).set("style", "secondary").set("sm", true));
            row.add("actions", Ui.post("Remove", "webinars", Map.of("op", "person-remove", "webinar", room, "participant_id", id),
                    "Remove this person? Their link stops working and they get a cancellation e-mail.").set("style", "ghost").set("sm", true));
            t.add("rows", row);
        }
        t.set("emptyState", Ui.empty("No people yet", "Add panelists, presenters and moderators below."));
        box.child(t);
        Ui.C f = Ui.form("webinars", "post", "Add person");
        f.add("items", Ui.field("hidden", "op", "", "person-add"));
        f.add("items", Ui.field("hidden", "webinar", "", room));
        f.add("items", Ui.formRow()
                .add("items", Ui.field("text", "name", "Name", "").set("required", true))
                .add("items", Ui.field("email", "email", "E-mail", ""))
                .add("items", Ui.select("role", "Role", "panelist",
                        Ui.options("moderator", "Moderator", "panelist", "Panelist", "presenter", "Presenter", "participant", "Participant", "visitor", "Visitor")))
                .add("items", Ui.select("initial_destination", "Initial destination", "main", Ui.options("main", "Main", "backstage", "Backstage"))));
        f.add("items", Ui.checks().add("items", Ui.check("notify", "1", "Notify (e-mail the role link)", true)));
        box.child(Ui.text("Add person").set("heading", true)).child(f);
        return box;
    }

    // ---- posts ----

    private static Page post(Ctx ctx, MeetHourClient c, Page p, String room) {
        String op = ctx.param("op");
        String back = "webinars?webinar=" + Pages.enc(room);
        JsonObject res = null;
        String message = null;
        switch (op) {
            case "schedule": {
                Map<String, Object> q = scheduleBody(ctx);
                res = ctx.call("webinars.scheduleWebinar", q, () -> c.webinars().scheduleWebinar(q));
                String created = J.str(res, "room", "data.room", "meeting.meeting_id");
                back = created.isEmpty() ? "webinars" : "webinars?webinar=" + Pages.enc(created);
                break;
            }
            case "delete": {
                Map<String, Object> q = Pages.m("room", room);
                res = ctx.call("webinars.deleteWebinar", q, () -> c.webinars().deleteWebinar(q));
                back = "webinars";
                break;
            }
            case "registration": {
                Map<String, Object> q = registrationBody(ctx, room);
                res = ctx.call("webinars.updateRegistration", printable(q), () -> c.webinars().updateRegistration(q));
                back += "&tab=registration";
                break;
            }
            case "registrant": {
                Map<String, Object> q = Pages.m("room", room, "email", ctx.param("email"), "first_name", ctx.param("first_name"),
                        "last_name", ctx.param("last_name"));
                res = ctx.call("webinars.createRegistrant", q, () -> c.webinars().createRegistrant(q));
                back += "&tab=registrants";
                break;
            }
            case "registrant-delete": {
                Map<String, Object> q = Pages.m("room", room);
                List<Integer> ids = Pages.ints(ctx.params("registrant_ids"));
                if (!ids.isEmpty()) {
                    q.put("registrant_ids", ids);
                } else {
                    q.put("registrant_id", ctx.param("registrant_id"));
                }
                res = ctx.call("webinars.deleteRegistrants", q, () -> c.webinars().deleteRegistrants(q));
                back += "&tab=registrants";
                break;
            }
            case "resend": {
                Map<String, Object> q = Pages.m("room", room, "registrant_id", ctx.param("registrant_id"));
                res = ctx.call("webinars.resendRegistrantEmail", q, () -> c.webinars().resendRegistrantEmail(q));
                back += "&tab=registrants";
                break;
            }
            case "import": {
                Map<String, Object> q = importBody(ctx, room);
                back += "&tab=registrants";
                if (!q.containsKey("registrants") && !q.containsKey("contact_group_id")) {
                    ctx.flash("danger", "Nothing to import", "Paste some lines, choose a CSV file or pick a contact group.");
                    return p.redirect(back);
                }
                res = ctx.call("webinars.importRegistrants", q, () -> c.webinars().importRegistrants(q));
                if (res != null) {
                    message = importSummary(res);
                }
                break;
            }
            case "person-add": {
                Map<String, Object> q = Pages.m("room", room, "name", ctx.param("name"), "role", ctx.param("role", "panelist"),
                        "initial_destination", ctx.param("initial_destination", "main"), "notify", !ctx.param("notify").isEmpty());
                if (!ctx.param("email").isEmpty()) {
                    q.put("email", ctx.param("email"));
                }
                res = ctx.call("webinars.addParticipant", q, () -> c.webinars().addParticipant(q));
                back += "&tab=people";
                break;
            }
            case "person-update": {
                Map<String, Object> q = Pages.m("room", room, "participant_id", ctx.param("participant_id"), "role", ctx.param("role"),
                        "initial_destination", ctx.param("initial_destination"));
                res = ctx.call("webinars.updateParticipant", q, () -> c.webinars().updateParticipant(q));
                back += "&tab=people";
                break;
            }
            case "person-remove": {
                Map<String, Object> q = Pages.m("room", room, "participant_id", ctx.param("participant_id"));
                res = ctx.call("webinars.removeParticipant", q, () -> c.webinars().removeParticipant(q));
                back += "&tab=people";
                break;
            }
            default:
                break;
        }
        if (res == null && Pages.isPlanError(ctx)) {
            ctx.flash("warning", "Webinars need the Webinar plan", ctx.lastError);
        } else if (res == null && ctx.lastStatus == 404 && op.startsWith("person-")) {
            ctx.flash("info", "People isn't available yet", "Your Meet Hour server doesn't offer the webinar participants API yet.");
        } else {
            Pages.flashResult(ctx, res, "Saved", message != null ? message : J.str(res, "message"));
        }
        return p.redirect(back);
    }

    /** The scheduleWebinar body from the schedule form. */
    static Map<String, Object> scheduleBody(Ctx ctx) {
        boolean visitors = !ctx.param("visitors").isEmpty();
        Map<String, Object> q = Pages.m("title", ctx.param("title"), "topic", ctx.param("title"),
                "startAt", ctx.param("startAt").replace('T', ' ') + ":00", "endAt", ctx.param("endAt").replace('T', ' ') + ":00",
                "timezone", ctx.param("timezone", "UTC"), "setup", Pages.m("visitors", visitors), "notify", !ctx.param("notify").isEmpty());
        if (visitors) {
            q.put("visitorsToggleMode", "new-guests-only");
        }
        List<Map<String, Object>> people = new ArrayList<>();
        for (String line : ctx.param("people").split("\\r?\\n")) {
            String[] parts = line.split(",");
            if (parts.length >= 2 && !parts[0].isBlank()) {
                people.add(Pages.m("name", parts[0].trim(), "email", parts[1].trim(), "role", parts.length > 2 ? parts[2].trim() : "panelist"));
            }
        }
        if (!people.isEmpty()) {
            q.put("people", people);
        }
        if (!ctx.param("videoUrl").isEmpty()) {
            q.put("videoSource", "url");
            q.put("videoUrl", ctx.param("videoUrl"));
        }
        String mode = ctx.param("registration_mode", "none");
        Map<String, Object> reg = Pages.m("mode", mode);
        if (!ctx.param("registration_capacity").isEmpty()) {
            reg.put("capacity", ctx.intParam("registration_capacity", 0));
        }
        if (mode.equals("external")) {
            reg.put("external_url", ctx.param("registration_external_url"));
        }
        q.put("registration", reg);
        return q;
    }

    /** The updateRegistration body from the Registration tab; the banner goes as a file (multipart). */
    static Map<String, Object> registrationBody(Ctx ctx, String room) {
        Map<String, Object> q = Pages.m("room", room, "mode", ctx.param("mode", "none"), "open", !ctx.param("open").isEmpty(),
                "external_url", ctx.param("external_url"));
        q.put("capacity", ctx.param("capacity").isEmpty() ? null : ctx.intParam("capacity", 0));
        q.put("closes_at", ctx.param("closes_at").isEmpty() ? null : ctx.param("closes_at").replace('T', ' ') + ":00");
        Map<String, Object> fields = new LinkedHashMap<>();
        for (String k : FIELD_KEYS) {
            fields.put(k, ctx.param("field_" + k, "off"));
        }
        q.put("fields", fields);
        q.put("questions", parseQuestions(ctx.param("questions")));
        q.put("highlights", nonEmptyLines(ctx.param("highlights")));
        for (String k : new String[] {"show_speakers", "show_host", "show_seats_left"}) {
            q.put(k, !ctx.param(k).isEmpty());
        }
        String amount = ctx.param("price_amount");
        if (amount.isEmpty() || Double.parseDouble(amount) <= 0) {
            q.put("price", null);
        } else {
            q.put("price", Pages.m("amount", Double.parseDouble(amount), "currency", ctx.param("price_currency", "usd")));
        }
        q.put("reminders", Pages.ints(ctx.params("reminders")));
        q.put("remove_banner", !ctx.param("remove_banner").isEmpty());
        Ctx.Upload banner = ctx.upload("banner");
        if (banner != null) {
            q.put("banner", MeetHourFile.of(banner.bytes, banner.filename, banner.contentType));
        }
        return q;
    }

    static Map<String, Object> importBody(Ctx ctx, String room) {
        Map<String, Object> q = Pages.m("room", room);
        List<Map<String, String>> rows = new ArrayList<>();
        for (String line : nonEmptyLines(ctx.param("paste"))) {
            String[] parts = line.split(",");
            Map<String, String> r = new LinkedHashMap<>();
            r.put("email", parts[0].trim());
            r.put("first_name", parts.length > 1 ? parts[1].trim() : "");
            if (parts.length > 2) {
                r.put("last_name", parts[2].trim());
            }
            rows.add(r);
        }
        rows.addAll(Csv.parse(ctx.file("csv")));
        if (!rows.isEmpty()) {
            q.put("registrants", rows);
        }
        if (!ctx.param("contact_group_id").isEmpty()) {
            q.put("contact_group_id", ctx.intParam("contact_group_id", 0));
        }
        return q;
    }

    static String importSummary(JsonObject res) {
        StringBuilder s = new StringBuilder("Added " + num(res, "added") + ", already registered " + num(res, "already")
                + ", skipped " + num(res, "skipped") + ".");
        JsonElement errors = J.at(res, "errors");
        if (errors == null) {
            errors = J.at(res, "data.errors");
        }
        if (errors != null && errors.isJsonArray() && errors.getAsJsonArray().size() > 0) {
            s.append(" Errors: ");
            List<String> parts = new ArrayList<>();
            for (JsonElement e : errors.getAsJsonArray()) {
                parts.add(J.str(e, "email") + " (" + J.str(e, "message") + ")");
            }
            s.append(String.join(", ", parts)).append('.');
        }
        return s.toString();
    }

    private static String num(JsonObject res, String key) {
        String v = J.str(res, key, "data." + key);
        return v.isEmpty() ? "0" : v;
    }

    // ---- export ----

    private static Page export(Ctx ctx, MeetHourClient c, Page p, String room) {
        Map<String, Object> q = Pages.m("room", room);
        final String[] csv = new String[1];
        JsonObject ok = ctx.call("webinars.exportRegistrants", q, () -> {
            csv[0] = c.webinars().exportRegistrants(q);
            JsonObject o = new JsonObject();
            o.addProperty("bytes", csv[0] == null ? 0 : csv[0].length());
            return o;
        });
        if (ok == null) {
            Pages.flashResult(ctx, null, "", "");
            return p.redirect("webinars?webinar=" + Pages.enc(room) + "&tab=registrants");
        }
        return p.download("registrants-" + room.replaceAll("[^A-Za-z0-9_-]", "") + ".csv", "text/csv; charset=UTF-8", csv[0]);
    }

    // ---- helpers ----

    private static Page planWarning(Ctx ctx, Page p) {
        ctx.alerts.clear();
        return p.add(Ui.alert("warning", "Webinars need the Webinar plan", ctx.lastError)
                .set("href", "https://portal.meethour.io/customer/subscription").set("linkLabel", "Upgrade"));
    }

    /** "label | type | required | a; b" lines into the API's questions array. */
    static List<Map<String, Object>> parseQuestions(String text) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String line : nonEmptyLines(text)) {
            String[] parts = line.split("\\|");
            Map<String, Object> qn = new LinkedHashMap<>();
            qn.put("label", parts[0].trim());
            qn.put("type", parts.length > 1 && !parts[1].isBlank() ? parts[1].trim().toLowerCase(Locale.ROOT) : "text");
            qn.put("required", parts.length > 2 && parts[2].trim().equalsIgnoreCase("required"));
            List<String> options = new ArrayList<>();
            if (parts.length > 3) {
                for (String o : parts[3].split(";")) {
                    if (!o.isBlank()) {
                        options.add(o.trim());
                    }
                }
            }
            qn.put("options", options);
            out.add(qn);
        }
        return out;
    }

    static String questionsText(JsonObject reg) {
        JsonElement qs = J.at(reg, "questions");
        if (qs == null || !qs.isJsonArray()) {
            return "";
        }
        List<String> lines = new ArrayList<>();
        for (JsonElement e : qs.getAsJsonArray()) {
            List<String> opts = new ArrayList<>();
            JsonElement o = J.at(e, "options");
            if (o != null && o.isJsonArray()) {
                for (JsonElement x : (JsonArray) o) {
                    opts.add(x.getAsString());
                }
            }
            String line = J.str(e, "label") + " | " + J.str(e, "type") + " | " + (J.truthy(J.at(e, "required")) ? "required" : "optional");
            lines.add(opts.isEmpty() ? line : line + " | " + String.join("; ", opts));
        }
        return String.join("\n", lines);
    }

    private static String lines(JsonObject reg, String key) {
        JsonElement a = J.at(reg, key);
        if (a == null || !a.isJsonArray()) {
            return "";
        }
        List<String> out = new ArrayList<>();
        for (JsonElement e : a.getAsJsonArray()) {
            out.add(e.isJsonPrimitive() ? e.getAsString() : e.toString());
        }
        return String.join("\n", out);
    }

    static List<String> nonEmptyLines(String text) {
        List<String> out = new ArrayList<>();
        for (String l : text.split("\\r?\\n")) {
            if (!l.isBlank()) {
                out.add(l.trim());
            }
        }
        return out;
    }

    /** Minor units (cents) from the API as "12.50 USD". */
    static String money(String minor, String currency) {
        if (minor.isEmpty()) {
            return "";
        }
        String cur = currency.toLowerCase(Locale.ROOT);
        double v = Double.parseDouble(minor);
        String amount = ZERO_DECIMAL.contains(cur) ? String.format(Locale.ROOT, "%.0f", v) : String.format(Locale.ROOT, "%.2f", v / 100);
        return amount + " " + cur.toUpperCase(Locale.ROOT);
    }

    private static String majorAmount(JsonObject price) {
        String minor = J.str(price, "amount");
        if (minor.isEmpty()) {
            return "";
        }
        String cur = J.str(price, "currency").toLowerCase(Locale.ROOT);
        double v = Double.parseDouble(minor);
        return ZERO_DECIMAL.contains(cur) ? String.format(Locale.ROOT, "%.0f", v) : String.format(Locale.ROOT, "%.2f", v / 100);
    }

    /** "2026-12-24 10:00:00" or an ISO time as a datetime-local value. */
    private static String localInput(String t) {
        return t.length() >= 16 ? t.substring(0, 10) + "T" + t.substring(11, 16) : "";
    }

    private static List<Ui.C> pick(List<Ui.C> options, String value) {
        for (Ui.C o : options) {
            o.set("selected", o.str("value").equals(value));
        }
        return options;
    }

    /** The request as shown in the API panel: the banner file by name, not its bytes. */
    private static Map<String, Object> printable(Map<String, Object> q) {
        Map<String, Object> copy = new LinkedHashMap<>(q);
        Object b = copy.get("banner");
        if (b instanceof MeetHourFile) {
            copy.put("banner", "<file " + ((MeetHourFile) b).getFilename() + ">");
        }
        return copy;
    }
}
