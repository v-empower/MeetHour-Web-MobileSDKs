package go.meethour.io.sdktest.pages

import android.widget.LinearLayout
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/**
 * Webhooks: Meet Hour delivers events to a server, not to a phone, so your token backend receives them (it checks the
 * X-Signature with the SDK's verifySignature) and this page lists what it got from `GET <backend>/webhooks/events`.
 */
class WebhooksPage(activity: MainActivity) : Page(activity) {
    private val events = mutableListOf<JsonObject>()
    private var loading = false
    private var error: String? = null
    private var shown: JsonObject? = null

    override val title get() = "Webhooks"
    override val subtitle get() = "Events Meet Hour sends to your backend."
    override val icon get() = R.drawable.ic_swap_horiz
    override val needsConnection get() = false

    override fun load() {
        loading = true
        error = null
        render()
        session.background({ session.backend().fetchWebhookEvents() }, { list ->
            if (isAlive) {
                events.clear()
                events.addAll(list)
                loading = false
                render()
            }
        }, { e ->
            if (isAlive) {
                loading = false
                error = Session.describeError(e)
                render()
            }
        })
    }

    override fun build(body: LinearLayout) {
        val receiver = Format.webhookReceiverUrl(session.backendUrl)
        val setup = ui.card(body, "Receiver")
        ui.muted(setup, "Paste this URL in the portal: Developers > Webhook Setup.")
        ui.kvCopy(setup, "Receiver URL", receiver)
        ui.kv(setup, "Signature header", "X-Signature (hex HMAC-SHA256 of the raw body)")
        ui.kv(setup, "Signing secret", "MEETHOUR_WEBHOOK_SECRET in your backend's .env")
        ui.kv(setup, "Events", "GET " + session.backendUrl + "/webhooks/events")
        if (receiver.contains("10.0.2.2") || receiver.contains("localhost") || receiver.contains("127.0.0.1")) {
            ui.alert(
                setup,
                "Meet Hour can't reach a local address. Use a tunnel (for example ngrok or cloudflared) to your " +
                    "backend and paste its URL with /webhooks/meethour.",
                Ui.Kind.WARNING,
            )
        }
        ui.button(setup, if (loading) "Loading…" else "Refresh events", Ui.Style.OUTLINED) { load() }.isEnabled = !loading

        error?.let { ui.alert(body, it, Ui.Kind.DANGER) }
        ui.label(body, "LAST 50 EVENTS").setPadding(ui.dp(4), 0, 0, ui.dp(6))
        val list = ui.listCard(body)
        if (events.isEmpty() && loading) {
            ui.loading(list)
        } else if (events.isEmpty()) {
            ui.empty(list, "No events yet. Events appear here as Meet Hour delivers them to your backend.")
        }
        for (e in events) {
            val verified = J.truthy(J.at(e, "verified"))
            val sig = J.strOr(e, if (verified) "valid" else "invalid", "signature")
            val kind = when {
                verified -> Ui.Kind.SUCCESS
                sig.startsWith("not checked") -> Ui.Kind.WARNING
                else -> Ui.Kind.DANGER
            }
            val badges = listOf(ui.badge(if (verified) "Valid signature" else Format.humanize(sig), kind))
            val row = ui.listRow(
                list, null, J.strOr(e, "unknown", "type", "event_type"),
                J.str(e, "id", "event_id") + " · " + Format.formatWhen(J.str(e, "receivedAt", "received_at", "timestamp")), badges, null,
            )
            row.setOnClickListener {
                shown = e
                render()
            }
        }
        val payload = shown ?: events.firstOrNull()
        if (payload != null) {
            val card = ui.card(body, "Payload: " + J.strOr(payload, "unknown", "type", "event_type"))
            val text = J.pretty(J.at(payload, "payload") ?: payload)
            ui.code(card, text)
            val b = ui.flow(card)
            ui.button(b, "Copy", Ui.Style.OUTLINED) { ui.copy("payload", text) }
        }
    }
}
