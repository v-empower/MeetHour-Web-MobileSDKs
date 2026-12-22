package io.meethour.example.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.function.Function;

import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import go.meethour.io.javasdk.webhooks.Webhooks;
import io.meethour.example.Connection;
import io.meethour.example.Ctx;
import io.meethour.example.Page;
import io.meethour.example.Pages;
import io.meethour.example.Router;
import io.meethour.example.WebhookStore;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * One handler per page of Web/_shared/PAGES.md. Each builds the page model with {@link Pages} (where the SDK calls
 * are) and renders templates/page.html. POST handlers redirect back (post/redirect/get).
 */
@Controller
public class PagesController {

    @RequestMapping("/")
    public String home(HttpServletRequest req, Model model) {
        return render("", Pages::home, req, model);
    }

    @RequestMapping("/settings")
    public String settings(HttpServletRequest req, Model model) {
        return render("settings", Pages::settings, req, model);
    }

    @RequestMapping("/meetings")
    public String meetings(HttpServletRequest req, Model model) {
        return render("meetings", Pages::meetings, req, model);
    }

    @RequestMapping("/schedule")
    public String schedule(HttpServletRequest req, Model model) {
        return render("schedule", Pages::schedule, req, model);
    }

    @RequestMapping("/join")
    public String join(HttpServletRequest req, Model model) {
        return render("join", Pages::join, req, model);
    }

    @RequestMapping("/contacts")
    public String contacts(HttpServletRequest req, Model model) {
        return render("contacts", Pages::contacts, req, model);
    }

    @RequestMapping("/hosts")
    public String hosts(HttpServletRequest req, Model model) {
        return render("hosts", Pages::hosts, req, model);
    }

    @RequestMapping("/recordings")
    public String recordings(HttpServletRequest req, Model model) {
        return render("recordings", Pages::recordings, req, model);
    }

    @RequestMapping("/transcriptions")
    public String transcriptions(HttpServletRequest req, Model model) {
        return render("transcriptions", Pages::transcriptions, req, model);
    }

    @RequestMapping("/analytics")
    public String analytics(HttpServletRequest req, Model model) {
        return render("analytics", Pages::analytics, req, model);
    }

    @RequestMapping("/webinars")
    public String webinars(HttpServletRequest req, HttpServletResponse resp, Model model) throws IOException {
        Page page = Router.handle("webinars", Pages::webinars, new Ctx(req));
        if (page.isDownload()) {
            // The registrants CSV export: sent as a file, not a page.
            resp.setContentType(page.str("downloadType"));
            resp.setHeader("Content-Disposition", "attachment; filename=\"" + page.str("downloadName") + "\"");
            resp.getOutputStream().write(page.str("downloadContent").getBytes(StandardCharsets.UTF_8));
            return null;
        }
        if (!page.redirectTo().isEmpty()) {
            return "redirect:/" + page.redirectTo();
        }
        model.addAttribute("page", page);
        return "page";
    }

    @RequestMapping("/subscription")
    public String subscription(HttpServletRequest req, Model model) {
        return render("subscription", Pages::subscription, req, model);
    }

    @RequestMapping("/notifications")
    public String notifications(HttpServletRequest req, Model model) {
        return render("notifications", Pages::notifications, req, model);
    }

    @RequestMapping("/webhooks")
    public String webhooks(HttpServletRequest req, Model model) {
        return render("webhooks", Pages::webhooks, req, model);
    }

    @RequestMapping("/explorer")
    public String explorer(HttpServletRequest req, Model model) {
        return render("explorer", Pages::explorer, req, model);
    }

    /**
     * Webhook receiver: verifies X-Signature against the raw body with MEETHOUR_WEBHOOK_SECRET, answers 200 for a
     * valid delivery and 401 otherwise. Deliveries are listed on the Webhooks page.
     */
    @PostMapping("/webhooks/receive")
    @ResponseBody
    public ResponseEntity<String> receive(HttpServletRequest req,
            @RequestHeader(value = Webhooks.SIGNATURE_HEADER, required = false) String signature) throws IOException {
        // The exact bytes Meet Hour signed: read the stream ourselves (a @RequestBody may be rebuilt from parameters).
        String raw = new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        boolean ok = WebhookStore.receive(raw, signature, Connection.get().webhookSecret);
        return ResponseEntity.status(ok ? 200 : 401).header("Content-Type", "application/json")
                .body(ok ? "{\"received\":true}" : "{\"received\":false,\"error\":\"invalid signature\"}");
    }

    private static String render(String name, Function<Ctx, Page> fn, HttpServletRequest req, Model model) {
        Page page = Router.handle(name, fn, new Ctx(req));
        if (!page.redirectTo().isEmpty()) {
            return "redirect:/" + page.redirectTo();
        }
        model.addAttribute("page", page);
        return "page";
    }
}
