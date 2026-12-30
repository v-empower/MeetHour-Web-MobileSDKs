package go.meethour.io.sdktest.pages

import android.graphics.Typeface
import android.text.InputType
import android.widget.LinearLayout
import com.google.android.material.textfield.TextInputLayout
import com.google.gson.JsonObject
import go.meethour.io.javasdk.Endpoint
import go.meethour.io.javasdk.Endpoints
import go.meethour.io.javasdk.MeetHourClient
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.ApiCall
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/**
 * API Explorer: any endpoint from the Java SDK's endpoint table, called with `client.call(name, body)`, with the
 * raw request and response. The auth endpoints need the client secret, which stays on your backend.
 */
class ExplorerPage(activity: MainActivity) : Page(activity) {
    private var name = "upcomingMeetings"
    private var body: String = template(Endpoints.get(name))
    private var sending = false
    private var result: ApiCall? = null
    private var bodyError: String? = null

    override val title = "API Explorer"

    override val subtitle = "Call any endpoint and see the raw request and response."

    override val icon = R.drawable.ic_code

    override val needsConnection: Boolean
        get() = false

    override val sdkMethods: List<String>
        get() {
            val ep = Endpoints.get(name)
            return listOf(ep.module + "." + ep.name)
        }

    override fun build(body: LinearLayout) {
        val all = endpoints()
        val values = all.map { it.name }
        val labels = all.map { it.module + " · " + it.name }
        val ep = Endpoints.get(name)
        val pick = ui.card(body, "Endpoint")
        ui.muted(pick, "${all.size} endpoints from the SDK's endpoint table.")
        val which = ui.dropdown(pick, "Endpoint", values, labels, name)
        which.setOnChange {
            name = which.value
            this.body = template(Endpoints.get(name))
            result = null
            bodyError = null
            render()
        }
        ui.kv(pick, "Method", ep.module + "." + ep.name)
        ui.kv(pick, "HTTP", ep.http + " /" + (if (ep.isVersioned) "api/v1.2/" else "") + ep.path)
        ui.kv(pick, "Required", ep.required.joinToString(", "))
        ui.kv(pick, "Optional", ep.optional.joinToString(", "))
        ui.kv(pick, "Needs a token", if (ep.isAuth) "Yes" else "No")

        val req = ui.card(body, "Request")
        val secretNeeded = ep.module == "auth"
        if (secretNeeded) {
            ui.alert(req, "This endpoint needs your client secret, which stays on your token backend. Call it there.", Ui.Kind.INFO)
        } else if (!session.isConnected) {
            ui.alert(req, "Connect on the Home screen first: the call uses your access token.", Ui.Kind.INFO)
        }
        val input = ui.field(
            req, "JSON body", this.body,
            InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS,
        )
        input.typeface = Typeface.MONOSPACE
        input.minLines = 6
        bodyError?.let { (input.parent.parent as TextInputLayout).error = it }
        ui.button(req, if (sending) "Sending…" else "Send", Ui.Style.FILLED) { send(ep, Ui.value(input)) }
            .isEnabled = !sending && !secretNeeded && session.isConnected

        result?.let { res ->
            val out = ui.card(body, "Response")
            out.addView(ui.badge(if (res.error == null) "Success" else "Error", if (res.error == null) Ui.Kind.SUCCESS else Ui.Kind.DANGER))
            ui.kv(out, "HTTP", if (res.status == 0) "— (not sent)" else res.status.toString())
            res.error?.let { ui.alert(out, it, Ui.Kind.DANGER) }
            ui.code(out, res.response)
        }
    }

    private fun send(ep: Endpoint, text: String) {
        body = text
        val params: JsonObject
        try {
            params = J.parseObject(text)
        } catch (e: IllegalArgumentException) {
            bodyError = e.message
            render()
            return
        }
        bodyError = null
        sending = true
        render()
        val method = ep.module + "." + ep.name
        val printable = J.m()
        for (k in params.keySet()) {
            printable[k] = params.get(k)
        }
        val done: (Any?) -> Unit = {
            sending = false
            result = session.calls.firstOrNull()
            render()
        }
        val failed: (Throwable) -> Unit = { e ->
            sending = false
            val last = session.calls.firstOrNull()
            result = if (last != null && last.method == method) last else ApiCall(method, text, "", Session.describeError(e), 0)
            render()
        }
        val sdk: (MeetHourClient) -> Any? = if (ep.isTextResponse) {
            { c -> c.callText(ep.name, params) }
        } else {
            { c -> c.call(ep.name, params) }
        }
        call(method, printable, sdk, done, failed)
    }

    private companion object {
        /** Endpoints sorted by module, then name. */
        fun endpoints(): List<Endpoint> = Endpoints.all().sortedWith(compareBy<Endpoint> { it.module }.thenBy { it.name })

        /** A JSON body with the endpoint's required fields, empty. */
        fun template(ep: Endpoint?): String {
            val t = JsonObject()
            ep?.required?.forEach { t.addProperty(it, "") }
            return J.pretty(t)
        }
    }
}
