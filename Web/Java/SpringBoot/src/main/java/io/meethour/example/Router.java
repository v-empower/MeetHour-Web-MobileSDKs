package io.meethour.example;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

/** Path to page. Unexpected errors become an alert on the page, never a stack trace. */
public final class Router {
    public static final Map<String, Function<Ctx, Page>> PAGES = new LinkedHashMap<>();

    static {
        PAGES.put("", Pages::home);
        PAGES.put("settings", Pages::settings);
        PAGES.put("meetings", Pages::meetings);
        PAGES.put("schedule", Pages::schedule);
        PAGES.put("join", Pages::join);
        PAGES.put("contacts", Pages::contacts);
        PAGES.put("hosts", Pages::hosts);
        PAGES.put("recordings", Pages::recordings);
        PAGES.put("transcriptions", Pages::transcriptions);
        PAGES.put("analytics", Pages::analytics);
        PAGES.put("webinars", Pages::webinars);
        PAGES.put("subscription", Pages::subscription);
        PAGES.put("notifications", Pages::notifications);
        PAGES.put("webhooks", Pages::webhooks);
        PAGES.put("explorer", Pages::explorer);
    }

    private Router() {
    }

    public static Page handle(String name, Ctx ctx) {
        return handle(name, PAGES.get(name), ctx);
    }

    public static Page handle(String name, Function<Ctx, Page> fn, Ctx ctx) {
        if (fn == null) {
            Page p = new Page("", "Not found", "There is no page at this address.");
            p.add(Ui.buttons().add("items", Ui.link("Go home", "./")));
            return p.finish(ctx);
        }
        try {
            Page page = fn.apply(ctx);
            return page.redirectTo().isEmpty() && !page.isDownload() ? page.finish(ctx) : page;
        } catch (RuntimeException e) {
            Page p = new Page(name.isEmpty() ? "home" : name, "Something went wrong", "The page could not be built.");
            ctx.alerts.add(Ui.alert("danger", "Unexpected error", e.getClass().getSimpleName() + (e.getMessage() == null ? "" : ": " + e.getMessage())));
            return p.finish(ctx);
        }
    }
}
