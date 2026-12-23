package go.meethour.io.sdktest.ui

import android.graphics.Typeface
import android.view.View
import android.widget.LinearLayout
import androidx.annotation.DrawableRes
import androidx.core.widget.NestedScrollView
import go.meethour.io.javasdk.MeetHourClient
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.pages.SettingsPage

/**
 * One screen: the header card, the page's content and the "API calls on this page" panel, in a scroll view. A page
 * keeps its data in fields, calls the SDK with [call] and redraws itself with [render].
 */
abstract class Page protected constructor(protected val activity: MainActivity) {
    protected val ui = Ui(activity)
    protected val session = Session

    private var scroll: NestedScrollView? = null
    private var content: LinearLayout? = null
    private var apiPanel: LinearLayout? = null
    private var apiOpen = false
    var isAlive = false
        private set
    private var wasConnected = false
    private var wasConnecting = false
    private var view: View? = null
    private val listener: () -> Unit = { onSessionChanged() }

    abstract val title: String

    abstract val subtitle: String

    @get:DrawableRes
    abstract val icon: Int

    /** SDK methods listed in the API panel, e.g. "meetings.viewMeeting". */
    protected open val sdkMethods: List<String>
        get() = emptyList()

    /** Pages that only show API data need the connection; Join, Settings and Webhooks work without it. */
    protected open val needsConnection: Boolean
        get() = true

    /** Loads the page's data. Called when the page opens and when the connection comes up. */
    protected open fun load() {}

    /** Called when the page is shown again after a page above it closed. */
    open fun onReturn() {}

    /** Adds the page's content under the header card. */
    protected abstract fun build(body: LinearLayout)

    fun view(): View {
        view?.let { return it }
        val v = createView()
        view = v
        isAlive = true
        wasConnected = session.isConnected
        wasConnecting = session.isConnecting
        session.addListener(listener)
        if (!needsConnection || session.isConnected) {
            load()
        }
        return v
    }

    protected open fun createView(): View {
        val s = NestedScrollView(activity)
        s.isFillViewport = true
        val c = ui.column()
        c.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(24))
        s.addView(c)
        scroll = s
        content = c
        render()
        return s
    }

    fun destroy() {
        isAlive = false
        session.removeListener(listener)
    }

    /** Redraws the page from its fields, keeping the scroll position. */
    protected fun render() {
        val c = content ?: return
        val s = scroll ?: return
        val y = s.scrollY
        c.removeAllViews()
        ui.headerCard(c, icon, title, subtitle)
        if (needsConnection && !session.isConnected) {
            connectFirst(c)
        } else {
            build(c)
        }
        if (sdkMethods.isNotEmpty()) {
            val panel = ui.column()
            apiPanel = panel
            c.addView(panel)
            renderApiPanel(panel)
        }
        s.post { s.scrollTo(0, y) }
    }

    private fun onSessionChanged() {
        if (!isAlive) {
            return
        }
        val connected = session.isConnected
        val connecting = session.isConnecting
        if (connected != wasConnected) {
            wasConnected = connected
            wasConnecting = connecting
            render()
            if (connected) {
                load()
            }
        } else if (connecting != wasConnecting) {
            wasConnecting = connecting
            render()
        } else {
            apiPanel?.let { renderApiPanel(it) }
        }
    }

    private fun connectFirst(body: LinearLayout) {
        val card = ui.card(body, if (session.isConnecting) "Connecting…" else "Not connected")
        if (session.isConnecting) {
            ui.muted(card, "Getting an access token from your token backend.")
            return
        }
        ui.muted(card, session.connectError ?: "Connect to your token backend on the Home screen to load your Meet Hour data.")
        val buttons = ui.flow(card)
        ui.button(buttons, "Connect", Ui.Style.FILLED) { session.connect() }
        ui.button(buttons, "Settings", Ui.Style.OUTLINED) { activity.open(SettingsPage(activity)) }
    }

    /** "API calls on this page": the SDK methods the page uses, with the last raw request and response. */
    private fun renderApiPanel(panel: LinearLayout) {
        panel.removeAllViews()
        val card = ui.card(panel, null)
        val head = ui.row()
        head.minimumHeight = ui.dp(32)
        card.addView(head)
        val t = ui.text(null, "API calls on this page")
        t.typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        head.addView(t, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        head.addView(ui.muted(null, if (apiOpen) "Hide" else "Show"))
        head.setOnClickListener {
            apiOpen = !apiOpen
            renderApiPanel(panel)
        }
        head.contentDescription = "API calls on this page, " + if (apiOpen) "expanded" else "collapsed"
        if (!apiOpen) {
            return
        }
        val methods = ui.flow(card)
        sdkMethods.forEach { methods.addView(ui.badge(it, Ui.Kind.PRIMARY)) }
        val last = session.calls.firstOrNull { it.method in sdkMethods }
        if (last == null) {
            ui.add(card, ui.muted(null, "No call yet."), 12)
            return
        }
        val l = ui.add(card, ui.text(null, "Last call: " + last.method + if (last.status > 0) " · HTTP " + last.status else ""), 12)
        l.typeface = Typeface.DEFAULT_BOLD
        if (last.error != null) {
            ui.add(card, ui.muted(null, last.error), 4).setTextColor(ui.color(R.color.mh_danger))
        }
        ui.add(card, ui.muted(null, "Request"), 8)
        ui.code(card, last.request)
        ui.add(card, ui.muted(null, "Response"), 8)
        ui.code(card, last.response)
    }

    // ---- SDK calls ----

    /** Calls the SDK; errors show as a message at the bottom of the screen. */
    protected fun <T> call(method: String, params: Map<String, Any?>, sdk: (MeetHourClient) -> T, ok: (T) -> Unit) {
        call(method, params, sdk, ok) { e -> ui.toast(Session.describeError(e)) }
    }

    protected fun <T> call(
        method: String,
        params: Map<String, Any?>,
        sdk: (MeetHourClient) -> T,
        ok: (T) -> Unit,
        failed: (Throwable) -> Unit,
    ) {
        session.run(method, params, sdk, { v -> if (isAlive) ok(v) }, { e -> if (isAlive) failed(e) })
    }

    /** The error of a load, as an alert: plan limits in warning with an upgrade hint, the rest in danger. */
    protected fun errorAlert(body: LinearLayout, error: Throwable) {
        if (Session.isPlanError(error)) {
            val a = ui.alert(body, Session.describeError(error), Ui.Kind.WARNING)
            ui.button(a, "Upgrade in the portal", Ui.Style.TEXT) { activity.openUrl("https://portal.meethour.io/customer/subscription") }
        } else {
            ui.alert(body, Session.describeError(error), Ui.Kind.DANGER)
        }
    }
}
