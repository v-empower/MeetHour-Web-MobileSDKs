package go.meethour.io.sdktest.pages

import android.text.InputType
import android.widget.LinearLayout
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.Forms
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Webinars: the list and the schedule form. Webinars need the Webinar plan: without it the API's message shows as a
 * warning with an upgrade link. Opening a webinar shows its tabs ([WebinarDetailsPage]).
 */
class WebinarsPage(activity: MainActivity) : Page(activity) {
    private val webinars = mutableListOf<JsonObject>()
    private var loading = false
    private var error: Throwable? = null
    private var showForm = false
    private var saving = false

    private var webinarTitle = ""
    private var timezone: String = ZoneId.systemDefault().id
    private var start: LocalDateTime = LocalDateTime.now().plusDays(1).withMinute(0).withSecond(0).withNano(0)
    private var end: LocalDateTime = start.plusHours(1)
    private var people = ""
    private var videoUrl = ""
    private var mode = "none"
    private var capacity = ""
    private var externalUrl = ""
    private var visitors = true
    private var notify = false

    override val title: String
        get() = "Webinars"

    override val subtitle: String
        get() = "Webinars with registration, panelists and an audience."

    override val icon: Int
        get() = R.drawable.ic_live_tv

    override val sdkMethods: List<String>
        get() = listOf("webinars.listWebinars", "webinars.scheduleWebinar", "webinars.deleteWebinar")

    override fun load() {
        loading = true
        error = null
        render()
        call("webinars.listWebinars", J.m(), { c -> c.webinars().listWebinars() }, { r ->
            webinars.clear()
            webinars.addAll(J.list(r, "schedules", "webinars"))
            loading = false
            render()
        }, { e ->
            loading = false
            error = e
            render()
        })
    }

    override fun onReturn() {
        load()
    }

    override fun build(body: LinearLayout) {
        error?.let { err ->
            if (Session.isPlanError(err)) {
                val a = ui.alert(body, "Webinars need the Webinar plan. " + Session.describeError(err), Ui.Kind.WARNING)
                ui.button(a, "Upgrade in the portal", Ui.Style.TEXT) { activity.openUrl("https://portal.meethour.io/customer/subscription") }
                return
            }
            errorAlert(body, err)
        }
        val list = ui.listCard(body)
        if (webinars.isEmpty() && loading) {
            ui.loading(list)
        } else if (webinars.isEmpty()) {
            ui.empty(list, "No webinars yet. Schedule one below.")
        }
        for (w in webinars) {
            val room = J.str(w, "room", "meeting_id")
            val menu = ui.menuButton("Webinar actions", "Open" to { open(w) }, "!Delete" to { delete(room) })
            val row = ui.listRow(
                list, null, J.strOr(w, room, "title", "topic"),
                Format.formatWhen(J.str(w, "startAt", "start_at", "start_time")) + " → " +
                    Format.formatWhen(J.str(w, "endAt", "end_at", "end_time")),
                listOf(ui.badge(room, Ui.Kind.MUTED)), listOf(menu),
            )
            row.setOnClickListener { open(w) }
        }
        if (!showForm) {
            ui.button(body, "Schedule a webinar", Ui.Style.FILLED) {
                showForm = true
                render()
            }
            return
        }
        scheduleForm(body)
    }

    private fun open(w: JsonObject) {
        activity.open(WebinarDetailsPage(activity, J.str(w, "room", "meeting_id"), J.str(w, "title", "topic")))
    }

    private fun delete(room: String) {
        ui.confirm("Delete this webinar?", "People with links can no longer join.", "Delete", true) {
            val q = J.m("room", room)
            call("webinars.deleteWebinar", q, { c -> c.webinars().deleteWebinar(q) }) {
                ui.toast("Webinar deleted.")
                load()
            }
        }
    }

    private fun scheduleForm(body: LinearLayout) {
        val f = ui.card(body, "Schedule a webinar")
        Ui.onText(ui.field(f, "Title", webinarTitle)) { webinarTitle = it }
        Ui.onText(ui.field(f, "Time zone", timezone, InputType.TYPE_CLASS_TEXT)) { timezone = it }
        ui.pickerField(f, "Starts", Format.formatWhen(Format.apiDateTime(start))) {
            pickDateTime(start) { d ->
                start = d
                if (!end.isAfter(start)) {
                    end = start.plusHours(1)
                }
            }
        }
        ui.pickerField(f, "Ends", Format.formatWhen(Format.apiDateTime(end))) { pickDateTime(end) { d -> end = d } }
        Ui.onText(
            ui.field(
                f, "People (one per line: name, e-mail, role)", people,
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE,
            )
        ) { people = it }
        ui.muted(f, "Roles: moderator, panelist, presenter, participant, visitor.")
        Ui.onText(
            ui.field(
                f, "Video URL (optional, plays instead of a live stage)", videoUrl,
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI,
            )
        ) { videoUrl = it }
        ui.label(f, "Registration")
        val reg = ui.dropdown(
            f, "Registration", mode, "none" to "No registration", "page" to "Meet Hour registration page",
            "external" to "External registration",
        )
        reg.setOnChange {
            mode = reg.value
            render()
        }
        if (mode != "none") {
            Ui.onText(ui.field(f, "Capacity (empty for no limit)", capacity, InputType.TYPE_CLASS_NUMBER)) { capacity = it }
        }
        if (mode == "external") {
            Ui.onText(
                ui.field(f, "External registration URL", externalUrl, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
            ) { externalUrl = it }
        }
        ui.checkbox(f, "Audience (visitors watch without joining the stage)", visitors)
            .setOnCheckedChangeListener { _, on -> visitors = on }
        ui.checkbox(f, "Notify people (e-mail their role links)", notify).setOnCheckedChangeListener { _, on -> notify = on }
        ui.button(f, if (saving) "Scheduling…" else "Schedule webinar", Ui.Style.FILLED) { submit() }.isEnabled = !saving
    }

    private fun pickDateTime(current: LocalDateTime, onPick: (LocalDateTime) -> Unit) {
        ui.pickDate(current.toLocalDate()) { d ->
            ui.pickTime(current.toLocalTime()) { t ->
                onPick(d.atTime(t))
                render()
            }
        }
    }

    /** The scheduleWebinar body. */
    internal fun body(): MutableMap<String, Any?> {
        val q = J.m(
            "title", webinarTitle, "topic", webinarTitle, "startAt", Format.apiDateTime(start), "endAt", Format.apiDateTime(end),
            "timezone", timezone.ifEmpty { "UTC" }, "setup", J.m("visitors", visitors), "notify", notify,
        )
        if (visitors) {
            q["visitorsToggleMode"] = "new-guests-only"
        }
        val list = Forms.parsePeople(people)
        if (list.isNotEmpty()) {
            q["people"] = list
        }
        if (videoUrl.isNotEmpty()) {
            q["videoSource"] = "url"
            q["videoUrl"] = videoUrl
        }
        val reg = J.m("mode", mode)
        if (capacity.isNotEmpty()) {
            // Left out when it isn't a number.
            capacity.toIntOrNull()?.let { reg["capacity"] = it }
        }
        if (mode == "external") {
            reg["external_url"] = externalUrl
        }
        q["registration"] = reg
        return q
    }

    private fun submit() {
        if (webinarTitle.isEmpty()) {
            ui.toast("Enter a title.")
            return
        }
        val q = body()
        saving = true
        render()
        call("webinars.scheduleWebinar", q, { c -> c.webinars().scheduleWebinar(q) }, { r ->
            saving = false
            showForm = false
            val room = J.str(r, "room", "data.room", "meeting.meeting_id", "data.meeting_id")
            ui.toast(J.strOr(r, "Webinar scheduled.", "message"))
            load()
            if (room.isNotEmpty()) {
                activity.open(WebinarDetailsPage(activity, room, webinarTitle))
            }
        }, { e ->
            saving = false
            error = e
            render()
        })
    }
}
