package go.meethour.io.android.sdktest.pages;

import android.view.View;
import android.widget.LinearLayout;

import com.google.android.material.chip.ChipGroup;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/**
 * Webhooks: Meet Hour delivers events to a server, not to a phone, so your token backend receives them (it checks the
 * X-Signature with the SDK's verifySignature) and this page lists what it got from {@code GET <backend>/webhooks/events}.
 */
public class WebhooksPage extends Page {
    private final List<JsonObject> events = new ArrayList<>();
    private boolean loading;
    private String error;
    private JsonObject shown;

    public WebhooksPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Webhooks";
    }

    @Override
    public String subtitle() {
        return "Events Meet Hour sends to your backend.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_swap_horiz;
    }

    @Override
    protected boolean needsConnection() {
        return false;
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        session.background(() -> session.backend().fetchWebhookEvents(), list -> {
            if (!isAlive()) {
                return;
            }
            events.clear();
            events.addAll(list);
            loading = false;
            render();
        }, e -> {
            if (!isAlive()) {
                return;
            }
            loading = false;
            error = Session.describeError(e);
            render();
        });
    }

    @Override
    protected void build(LinearLayout body) {
        String receiver = Format.webhookReceiverUrl(session.getBackendUrl());
        LinearLayout setup = ui.card(body, "Receiver");
        ui.muted(setup, "Paste this URL in the portal: Developers > Webhook Setup.");
        ui.kvCopy(setup, "Receiver URL", receiver);
        ui.kv(setup, "Signature header", "X-Signature (hex HMAC-SHA256 of the raw body)");
        ui.kv(setup, "Signing secret", "MEETHOUR_WEBHOOK_SECRET in your backend's .env");
        ui.kv(setup, "Events", "GET " + session.getBackendUrl() + "/webhooks/events");
        if (receiver.contains("10.0.2.2") || receiver.contains("localhost") || receiver.contains("127.0.0.1")) {
            ui.alert(setup, "Meet Hour can't reach a local address. Use a tunnel (for example ngrok or cloudflared) to your "
                    + "backend and paste its URL with /webhooks/meethour.", Ui.Kind.WARNING);
        }
        ui.button(setup, loading ? "Loading…" : "Refresh events", Ui.Style.OUTLINED, v -> load()).setEnabled(!loading);

        if (error != null) {
            ui.alert(body, error, Ui.Kind.DANGER);
        }
        ui.label(body, "LAST 50 EVENTS").setPadding(ui.dp(4), 0, 0, ui.dp(6));
        LinearLayout list = ui.listCard(body);
        if (events.isEmpty() && loading) {
            ui.loading(list);
        } else if (events.isEmpty()) {
            ui.empty(list, "No events yet. Events appear here as Meet Hour delivers them to your backend.");
        }
        for (JsonObject e : events) {
            boolean verified = J.truthy(J.at(e, "verified"));
            String sig = J.strOr(e, verified ? "valid" : "invalid", "signature");
            List<View> badges = Collections.singletonList(ui.badge(verified ? "Valid signature" : Format.humanize(sig),
                    verified ? Ui.Kind.SUCCESS : sig.startsWith("not checked") ? Ui.Kind.WARNING : Ui.Kind.DANGER));
            LinearLayout row = ui.listRow(list, null, J.strOr(e, "unknown", "type", "event_type"),
                    J.str(e, "id", "event_id") + " · " + Format.formatWhen(J.str(e, "receivedAt", "received_at", "timestamp")), badges, null);
            row.setOnClickListener(v -> {
                shown = e;
                render();
            });
        }
        JsonObject payload = shown != null ? shown : events.isEmpty() ? null : events.get(0);
        if (payload != null) {
            LinearLayout card = ui.card(body, "Payload: " + J.strOr(payload, "unknown", "type", "event_type"));
            JsonElement p = J.at(payload, "payload");
            ui.code(card, J.pretty(p == null ? payload : p));
            ChipGroup b = ui.flow(card);
            ui.button(b, "Copy", Ui.Style.OUTLINED, v -> ui.copy("payload", J.pretty(p == null ? payload : p)));
        }
    }
}
