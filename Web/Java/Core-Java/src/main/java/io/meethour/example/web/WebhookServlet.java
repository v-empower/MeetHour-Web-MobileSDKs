package io.meethour.example.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

import go.meethour.io.javasdk.webhooks.Webhooks;
import io.meethour.example.Connection;
import io.meethour.example.WebhookStore;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Webhook receiver. Reads the raw body (before any parsing), verifies the X-Signature header with
 * MEETHOUR_WEBHOOK_SECRET and answers 200 for a valid delivery, 401 otherwise. Every delivery is listed on the
 * Webhooks page.
 */
@WebServlet("/webhooks/receive")
public class WebhookServlet extends HttpServlet {
    private static final long serialVersionUID = 1L;

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String raw = new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        boolean ok = WebhookStore.receive(raw, req.getHeader(Webhooks.SIGNATURE_HEADER), Connection.get().webhookSecret);
        resp.setStatus(ok ? 200 : 401);
        resp.setContentType("application/json");
        resp.getWriter().write(ok ? "{\"received\":true}" : "{\"received\":false,\"error\":\"invalid signature\"}");
    }
}
