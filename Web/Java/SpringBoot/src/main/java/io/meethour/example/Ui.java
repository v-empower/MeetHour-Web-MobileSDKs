package io.meethour.example;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The page model the templates render with the shared UI kit (Web/_shared/layout.html). A page is a list of
 * components; each component is a map with a "type" and its own keys, so JSP and Thymeleaf can both read it.
 */
public final class Ui {
    private Ui() {
    }

    /** A component, row, cell, field or action. */
    public static class C extends LinkedHashMap<String, Object> {
        private static final long serialVersionUID = 1L;

        public C set(String key, Object value) {
            put(key, value);
            return this;
        }

        @SuppressWarnings("unchecked")
        public C add(String listKey, Object item) {
            ((List<Object>) computeIfAbsent(listKey, k -> new ArrayList<>())).add(item);
            return this;
        }

        /** Adds a child component (cards, tabs, modals and forms hold children). */
        public C child(Object item) {
            return add("children", item);
        }

        public String str(String key) {
            Object v = get(key);
            return v == null ? "" : v.toString();
        }
    }

    public static C c(String type) {
        return new C().set("type", type);
    }

    // ---- components ----

    public static C alert(String kind, String title, String text) {
        return c("alert").set("kind", kind).set("title", title).set("text", text);
    }

    public static C card(String title, String subtitle) {
        return c("card").set("title", title).set("subtitle", subtitle);
    }

    public static C stats() {
        return c("stats");
    }

    public static C stat(String label, Object value) {
        return new C().set("label", label).set("value", value == null || value.toString().isEmpty() ? "—" : value.toString());
    }

    public static C table(String... columns) {
        C t = c("table").set("columns", List.of(columns)).set("rows", new ArrayList<>());
        return t;
    }

    public static C row() {
        return new C().set("cells", new ArrayList<>()).set("actions", new ArrayList<>());
    }

    public static C cell(String text) {
        return new C().set("text", text);
    }

    public static C kv() {
        return c("kv").set("items", new ArrayList<>());
    }

    public static C item(String key, String value) {
        return new C().set("key", key).set("value", value == null || value.isEmpty() ? "—" : value);
    }

    public static C code(String text) {
        return c("code").set("text", text);
    }

    public static C text(String text) {
        return c("text").set("text", text);
    }

    public static C empty(String title, String text) {
        return c("empty").set("title", title).set("text", text);
    }

    public static C tabs() {
        return c("tabs");
    }

    public static C tab(String id, String label, boolean selected) {
        return new C().set("id", id).set("label", label).set("selected", selected);
    }

    public static C buttons() {
        return c("buttons");
    }

    public static C modal(String id, String title) {
        return c("modal").set("id", id).set("title", title);
    }

    public static C video(String src) {
        return c("video").set("src", src);
    }

    // ---- actions ----

    public static C link(String label, String href) {
        return new C().set("label", label).set("href", href).set("style", "");
    }

    /** A button that POSTs hidden fields to {@code action}, optionally after a confirm dialog. */
    public static C post(String label, String action, Map<String, String> fields, String confirm) {
        return new C().set("label", label).set("post", action).set("fields", fields).set("confirm", confirm).set("style", "");
    }

    public static C copy(String text) {
        return new C().set("label", "Copy").set("copy", text).set("style", "ghost");
    }

    public static C opens(String label, String modalId) {
        return new C().set("label", label).set("modal", modalId).set("style", "");
    }

    // ---- forms ----

    public static C form(String action, String method, String submit) {
        return c("form").set("action", action).set("method", method).set("submit", submit).set("items", new ArrayList<>());
    }

    public static C field(String type, String name, String label, String value) {
        return new C().set("kind", "field").set("type", type).set("name", name).set("label", label)
                .set("value", value == null ? "" : value).set("id", "f-" + name.replaceAll("[^A-Za-z0-9_-]", ""));
    }

    public static C select(String name, String label, String value, List<C> options) {
        for (C o : options) {
            o.set("selected", o.str("value").equals(value));
        }
        return field("select", name, label, value).set("options", options);
    }

    public static C option(String value, String label) {
        return new C().set("value", value).set("label", label).set("selected", false);
    }

    public static List<C> options(String... valueLabelPairs) {
        List<C> out = new ArrayList<>();
        for (int i = 0; i + 1 < valueLabelPairs.length; i += 2) {
            out.add(option(valueLabelPairs[i], valueLabelPairs[i + 1]));
        }
        return out;
    }

    public static C check(String name, String value, String label, boolean checked) {
        return new C().set("kind", "field").set("type", "checkbox").set("name", name).set("value", value)
                .set("label", label).set("checked", checked);
    }

    public static C formRow() {
        return new C().set("kind", "row").set("items", new ArrayList<>());
    }

    public static C fieldset(String legend) {
        return new C().set("kind", "fieldset").set("legend", legend).set("items", new ArrayList<>());
    }

    public static C checks() {
        return new C().set("kind", "checks").set("items", new ArrayList<>());
    }

    /** A numbered form section (Schedule): 1 Basics, 2 When, 3 People, 4 Meeting tools. */
    public static C section(int step, String legend) {
        return new C().set("kind", "section").set("step", step).set("legend", legend).set("items", new ArrayList<>());
    }

    /** A grid of meeting tool cards; its items come from {@link #tool}. */
    public static C tools() {
        return new C().set("kind", "tools").set("items", new ArrayList<>());
    }

    /** A checkbox shown as a tool card with a small coloured mark (tone: "", warning, success, violet). */
    public static C tool(String name, String value, String label, boolean checked, String mark, String tone) {
        return check(name, value, label, checked).set("mark", mark).set("tone", tone);
    }

    /** Radio cards (Join as); items come from {@link #person}. */
    public static C people(String label) {
        return new C().set("kind", "people").set("label", label).set("items", new ArrayList<>());
    }

    public static C person(String name, String value, String title, String role, String initials, String tone, boolean checked) {
        return new C().set("kind", "person").set("name", name).set("value", value).set("title", title).set("role", role)
                .set("initials", initials).set("tone", tone).set("checked", checked);
    }

    /** The Meetings list (layout.html): rows from {@link #meetingRow}, an empty state and pagination. */
    public static C meetings() {
        return c("meetings").set("rows", new ArrayList<>());
    }

    public static C meetingRow(String day, String time, String title, String href, String meetingId, boolean recurring, boolean organizer) {
        return new C().set("day", day).set("time", time).set("initials", initials(title)).set("title", title).set("href", href)
                .set("meetingId", meetingId).set("recurring", recurring).set("organizer", organizer).set("actions", new ArrayList<>());
    }

    /** The blue "Next meeting" card on Home. */
    public static C nextMeeting(String label, String title, String meta) {
        return c("nextMeeting").set("label", label).set("title", title).set("meta", meta).set("actions", new ArrayList<>());
    }

    public static C quickActions() {
        return c("quickActions").set("items", new ArrayList<>());
    }

    public static C quick(String label, String sub, String href, String icon, String tone) {
        return new C().set("label", label).set("sub", sub).set("href", href).set("icon", icon).set("tone", tone);
    }

    /** Join: a side card (summary, form) and the dark stage that holds the conference. */
    public static C joinLayout() {
        return c("joinLayout").set("side", new ArrayList<>()).set("stage", new ArrayList<>());
    }

    public static C summary(String eyebrow, String title, String meta) {
        return c("summary").set("eyebrow", eyebrow).set("title", title).set("meta", meta);
    }

    /** "Weekly product sync" -> "WP"; anything without letters or digits -> "M". */
    public static String initials(String text) {
        StringBuilder out = new StringBuilder();
        for (String w : (text == null ? "" : text).trim().split("\\s+")) {
            for (int i = 0; i < w.length(); i++) {
                if (Character.isLetterOrDigit(w.charAt(i))) {
                    out.append(Character.toUpperCase(w.charAt(i)));
                    break;
                }
            }
            if (out.length() == 2) {
                break;
            }
        }
        return out.length() == 0 ? "M" : out.toString();
    }

    public static C notConnected() {
        return alert("warning", "Not connected", "Add your Meet Hour developer credentials in Settings (or in .env) to load this page.")
                .set("href", "settings").set("linkLabel", "Open Settings");
    }
}
