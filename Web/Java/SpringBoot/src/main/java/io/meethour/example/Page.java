package io.meethour.example;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** What a template renders: the shell (title, nav, connection badge) and the page's components. */
public final class Page extends Ui.C {
    private static final long serialVersionUID = 1L;

    /** Breadcrumb label per nav key (the nav key is also the page's icon name). */
    private static final Map<String, String> NAV_LABELS = Map.ofEntries(
            Map.entry("home", "Home"), Map.entry("settings", "Settings"), Map.entry("meetings", "Meetings"),
            Map.entry("schedule", "Schedule"), Map.entry("join", "Join"), Map.entry("contacts", "Contacts"),
            Map.entry("hosts", "Hosts"), Map.entry("recordings", "Recordings"), Map.entry("transcriptions", "Transcriptions"),
            Map.entry("analytics", "Analytics"), Map.entry("webinars", "Webinars"), Map.entry("subscription", "Subscription"),
            Map.entry("notifications", "Notifications"), Map.entry("webhooks", "Webhooks"), Map.entry("explorer", "API Explorer"));

    public Page(String nav, String title, String subtitle) {
        set("nav", nav).set("title", title).set("subtitle", subtitle);
        set("components", new ArrayList<Object>()).set("headerActions", new ArrayList<Object>());
    }

    public Page add(Ui.C component) {
        add("components", component);
        return this;
    }

    public Page action(Ui.C action) {
        add("headerActions", action);
        return this;
    }

    public Page redirect(String to) {
        set("redirect", to);
        return this;
    }

    /** A file to send instead of a page (the registrants CSV export). */
    public Page download(String filename, String contentType, String content) {
        set("downloadName", filename).set("downloadType", contentType).set("downloadContent", content == null ? "" : content);
        return this;
    }

    public boolean isDownload() {
        return containsKey("downloadName");
    }

    public String redirectTo() {
        return str("redirect");
    }

    /** Adds the connection badge, alerts, field errors and the API panel. Call once before rendering. */
    @SuppressWarnings("unchecked")
    public Page finish(Ctx ctx) {
        Connection conn = ctx.conn;
        set("stack", Stack.NAME);
        String nav = str("nav");
        set("crumb", NAV_LABELS.getOrDefault(nav, str("title")));
        set("crumbParent", nav.equals("schedule") || nav.equals("join"));
        set("connected", conn.isConnected());
        set("connectedAs", conn.email());
        List<Object> top = new ArrayList<>();
        if (conn.flash != null) {
            top.add(conn.flash);
            conn.flash = null;
        }
        top.addAll(ctx.alerts);
        set("alerts", top);
        set("calls", ctx.calls);
        List<String> methods = new ArrayList<>();
        for (Map<String, Object> call : ctx.calls) {
            methods.add((String) call.get("method"));
        }
        set("methods", String.join(", ", methods));
        for (Object c : (List<Object>) get("components")) {
            markErrors(c, ctx);
        }
        return this;
    }

    @SuppressWarnings("unchecked")
    private static void markErrors(Object node, Ctx ctx) {
        if (!(node instanceof Map)) {
            return;
        }
        Map<String, Object> m = (Map<String, Object>) node;
        if ("field".equals(m.get("kind")) && m.get("name") != null) {
            String err = ctx.fieldErrors.get(m.get("name").toString().replace("[]", ""));
            if (err != null) {
                m.put("error", err);
            }
        }
        for (String key : new String[] {"items", "children", "tabs", "side", "stage"}) {
            Object list = m.get(key);
            if (list instanceof List) {
                for (Object child : (List<Object>) list) {
                    markErrors(child, ctx);
                }
            }
        }
    }
}
