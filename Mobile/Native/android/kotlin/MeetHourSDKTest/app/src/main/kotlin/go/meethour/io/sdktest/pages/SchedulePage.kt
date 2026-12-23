package go.meethour.io.sdktest.pages

import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.widget.EditText
import android.widget.LinearLayout
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.gson.JsonObject
import go.meethour.io.sdktest.BuildConfig
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.util.Locale
import kotlin.random.Random

/**
 * Schedule: a meeting in numbered sections (1 Basics, 2 When, 3 People, 4 Meeting tools). The same form edits a
 * meeting (meetings.editMeeting) when it is opened with a meeting ID.
 */
class SchedulePage(activity: MainActivity, private val editingId: String?) : Page(activity) {
    private var name = ""
    private var passcode = newPasscode()
    private var agenda = ""
    private var date: LocalDate
    private var time: LocalTime
    private var durationHr = "1"
    private var durationMin = "0"
    private var timezone: String = ZoneId.systemDefault().id
    private var recurrence = ""
    private var interval = "1"
    private var endBy = "END_DATETIME"
    private var endDate: LocalDate
    private var endTimes = "5"
    private val weekdays = linkedSetOf<Int>()
    private var monthDay = "1"
    private val attend = linkedSetOf<Int>()
    private val hosts = linkedSetOf<Int>()
    private var whiteboard = true
    private var livepad = true
    private var presentation = true
    private var shareAudio = true
    private var shareVideo = true
    private var guestJoin = true
    private var lobby = false
    private var joinAnytime = true
    private var calendarInvite = true
    private var storage = "Local"

    private val timezones = mutableListOf<String>()
    private val contacts = mutableListOf<JsonObject>()
    private var saving = false
    private var loadingMeeting = false
    private var error: Throwable? = null
    private var created: JsonObject? = null

    init {
        val start = LocalDateTime.now().plusHours(1).withMinute(0)
        date = start.toLocalDate()
        time = start.toLocalTime().withSecond(0).withNano(0)
        endDate = date.plusMonths(1)
    }

    override val title: String
        get() = if (editingId == null) "Schedule" else "Edit meeting"

    override val subtitle: String
        get() = if (editingId == null) "Create a meeting now, or schedule one for later." else "Edit meeting $editingId and save it."

    override val icon: Int
        get() = R.drawable.ic_event

    override val sdkMethods: List<String>
        get() = listOf(
            "utility.getTimezones", "contacts.listContacts", "meetings.scheduleMeeting", "meetings.editMeeting",
            "meetings.viewMeeting",
        )

    override fun load() {
        call("utility.getTimezones", J.m(), { c -> c.utility().getTimezones() }, { res ->
            timezones.clear()
            for (t in J.list(res, "timezones")) {
                val v = J.str(t, "value", "tz", "timezone", "name")
                if (v.isNotEmpty() && v !in timezones) {
                    timezones.add(v)
                }
            }
            if (timezones.isNotEmpty() && timezone !in timezones) {
                timezone = if ("UTC" in timezones) "UTC" else timezones[0]
            }
            render()
        }, { e ->
            error = e
            render()
        })
        val cq = J.m("exclude_hosts", 0, "limit", 100, "page", 1)
        call("contacts.listContacts", cq, { c -> c.contacts().listContacts(cq) }, { res ->
            contacts.clear()
            contacts.addAll(J.list(res, "contacts"))
            render()
        }, {
            // Scheduling works without contacts; the People section says so.
        })
        if (editingId != null) {
            loadMeeting(editingId)
        }
    }

    private fun loadMeeting(meetingId: String) {
        loadingMeeting = true
        val q = J.m("meeting_id", meetingId)
        call("meetings.viewMeeting", q, { c -> c.meetings().viewMeeting(q) }, { res ->
            val m = J.obj(res, "meeting", "data.meeting")
            val settings = J.obj(m, "settings")
            name = J.str(m, "topic", "meeting_name")
            passcode = J.str(m, "passcode")
            agenda = J.str(m, "agenda")
            Format.parseApiDate(J.str(m, "start_time"))?.let { st ->
                date = st.toLocalDate()
                time = st.toLocalTime()
            }
            timezone = J.strOr(m, timezone, "timezone")
            val minutes = Format.minutes(m)
            durationHr = (minutes / 60).toString()
            durationMin = (minutes % 60 / 15 * 15).toString()
            // Keep the recurrence: an edit without it turns the series into a one-time meeting.
            if (Format.isRecurring(m)) {
                recurrence = Format.recurrence(m).lowercase(Locale.ROOT)
                interval = J.strOr(m, "1", "repeat_interval")
                if (J.str(m, "end_times").isNotEmpty()) {
                    endBy = "END_TIMES"
                    endTimes = J.str(m, "end_times")
                } else {
                    Format.parseApiDate(J.str(m, "end_date_time"))?.let { endDate = it.toLocalDate() }
                }
                monthDay = J.strOr(m, monthDay, "monthly_day")
                J.str(m, "weekly_days").split(",").mapNotNullTo(weekdays) { it.trim().toIntOrNull() }
            }
            for (a in J.list(res, "meeting_attendees")) {
                val id = J.integer(a, -1, "contact_id", "usercontact_id", "id")
                if (id > 0) {
                    (if (J.truthy(J.at(a, "is_host"))) hosts else attend).add(id)
                }
            }
            whiteboard = "On" == Format.onOff(settings, "WHITE_BOARD")
            livepad = "On" == Format.onOff(settings, "LIVEPAD")
            presentation = "On" == Format.onOff(settings, "PRESENTATION_MODE")
            shareAudio = "On" == Format.onOff(settings, "SHARE_AUDIO")
            shareVideo = "On" == Format.onOff(settings, "SHARE_VIDEO")
            guestJoin = "On" == Format.onOff(settings, "ALLOW_GUEST")
            lobby = "On" == Format.onOff(settings, "ENABLE_LOBBY")
            joinAnytime = "On" == Format.onOff(settings, "JOIN_ANYTIME")
            loadingMeeting = false
            render()
        }, { e ->
            loadingMeeting = false
            error = e
            render()
        })
    }

    private fun bind(input: EditText, setter: (String) -> Unit) {
        input.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit

            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit

            override fun afterTextChanged(s: Editable) = setter(s.toString())
        })
    }

    override fun build(body: LinearLayout) {
        created?.let {
            success(body, it)
            return
        }
        if (loadingMeeting) {
            ui.loading(body)
            return
        }
        error?.let { errorAlert(body, it) }

        val basics = ui.card(body, null)
        ui.section(basics, 1, "Basics")
        bind(ui.field(basics, "Meeting name", name)) { name = it }
        bind(ui.field(basics, "Passcode (at least 6 characters)", passcode, InputType.TYPE_CLASS_TEXT)) { passcode = it }
        bind(
            ui.field(
                basics, "Agenda (optional)", agenda,
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES,
            ),
        ) { agenda = it }

        val whenCard = ui.card(body, null)
        ui.section(whenCard, 2, "When")
        ui.pickerField(whenCard, "Date", Format.dmy(date)) {
            ui.pickDate(date) { d ->
                date = d
                render()
            }
        }
        ui.pickerField(whenCard, "Time", Format.formatTime(date.atTime(time))) {
            ui.pickTime(time) { t ->
                time = t
                render()
            }
        }
        val hours = (0..12).map { it.toString() }
        val hourLabels = (0..12).map { "$it h" }
        val durRow = ui.row()
        whenCard.addView(durRow)
        val hr = ui.dropdown(durRow, "Hours", hours, hourLabels, durationHr)
        hr.setOnChange { durationHr = hr.value }
        val mn = ui.dropdown(durRow, "Minutes", durationMin, "0" to "0 min", "15" to "15 min", "30" to "30 min", "45" to "45 min")
        mn.setOnChange { durationMin = mn.value }
        for (i in 0 until durRow.childCount) {
            val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            lp.leftMargin = if (i == 0) 0 else ui.dp(8)
            durRow.getChildAt(i).layoutParams = lp
        }
        val tz = timezones.ifEmpty { listOf(timezone) }
        val zone = ui.dropdown(whenCard, if (timezones.isEmpty()) "Time zone (loading…)" else "Time zone", tz, tz, timezone)
        zone.setOnChange { timezone = zone.value }

        val repeat = ui.dropdown(
            whenCard, "Repeats", recurrence,
            "" to "Does not repeat", "daily" to "Daily", "weekly" to "Weekly", "monthly" to "Monthly",
        )
        repeat.setOnChange {
            recurrence = repeat.value
            render()
        }
        if (recurrence.isNotEmpty()) {
            bind(ui.field(whenCard, "Every (1–15)", interval, InputType.TYPE_CLASS_NUMBER)) { interval = it }
            if (recurrence == "weekly") {
                ui.label(whenCard, "On these days")
                val days = ui.flow(whenCard)
                WEEKDAYS.forEachIndexed { i, label ->
                    val day = i + 1
                    val c = ui.chip(days, label, day in weekdays, R.color.mh_primary_soft, R.color.mh_primary)
                    c.setOnCheckedChangeListener { _, on ->
                        if (on) weekdays.add(day) else weekdays.remove(day)
                    }
                }
            }
            if (recurrence == "monthly") {
                bind(ui.field(whenCard, "Day of the month", monthDay, InputType.TYPE_CLASS_NUMBER)) { monthDay = it }
            }
            val ends = ui.dropdown(whenCard, "Ends", endBy, "END_DATETIME" to "On a date", "END_TIMES" to "After a number of times")
            ends.setOnChange {
                endBy = ends.value
                render()
            }
            if (endBy == "END_TIMES") {
                bind(ui.field(whenCard, "Times", endTimes, InputType.TYPE_CLASS_NUMBER)) { endTimes = it }
            } else {
                ui.pickerField(whenCard, "End date", Format.dmy(endDate)) {
                    ui.pickDate(endDate) { d ->
                        endDate = d
                        render()
                    }
                }
            }
            ui.muted(whenCard, "Weekly needs at least one day. An end date can be at most 3 months ahead.").setPadding(0, ui.dp(6), 0, 0)
        }

        val people = ui.card(body, null)
        ui.section(people, 3, "People")
        if (contacts.isEmpty()) {
            ui.muted(people, "No contacts yet. Add some on the Contacts page to invite them.").setPadding(0, ui.dp(8), 0, 0)
        } else {
            ui.muted(people, "${attend.size} participants, ${hosts.size} moderators chosen.").setPadding(0, ui.dp(8), 0, 0)
            val pick = ui.flow(people)
            ui.button(pick, "Choose participants", Ui.Style.OUTLINED) { chooseContacts("Participants", attend) }
            ui.button(pick, "Choose moderators", Ui.Style.OUTLINED) { chooseContacts("Moderators", hosts) }
        }
        ui.label(people, "Options")
        ui.checkbox(people, "Guests can join without an account", guestJoin).setOnCheckedChangeListener { _, on -> guestJoin = on }
        ui.checkbox(people, "Lobby (moderators admit people)", lobby).setOnCheckedChangeListener { _, on -> lobby = on }
        ui.checkbox(people, "Join any time before the host", joinAnytime).setOnCheckedChangeListener { _, on -> joinAnytime = on }
        ui.checkbox(people, "Send a calendar invite", calendarInvite).setOnCheckedChangeListener { _, on -> calendarInvite = on }

        val tools = ui.card(body, null)
        ui.section(tools, 4, "Meeting tools")
        val chips = ui.flow(tools)
        ui.chip(chips, "Whiteboard", whiteboard, R.color.mh_light, R.color.mh_deep).setOnCheckedChangeListener { _, on -> whiteboard = on }
        ui.chip(chips, "LivePad", livepad, R.color.mh_light, R.color.mh_deep).setOnCheckedChangeListener { _, on -> livepad = on }
        ui.chip(chips, "Presentation mode", presentation, R.color.mh_warning_soft, R.color.mh_warning)
            .setOnCheckedChangeListener { _, on -> presentation = on }
        ui.chip(chips, "Share audio", shareAudio, R.color.mh_success_soft, R.color.mh_success)
            .setOnCheckedChangeListener { _, on -> shareAudio = on }
        ui.chip(chips, "Share video", shareVideo, R.color.mh_violet_soft, R.color.mh_violet)
            .setOnCheckedChangeListener { _, on -> shareVideo = on }
        ui.muted(tools, "Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video.")
            .setPadding(0, ui.dp(8), 0, 0)
        val store = ui.dropdown(
            tools, "Recording storage", storage,
            "Local" to "Meet Hour cloud", "Dropbox" to "Dropbox", "OneDrive" to "OneDrive", "Custom" to "Custom (S3)",
        )
        store.setOnChange { storage = store.value }

        val label = when {
            saving -> "Saving…"
            editingId == null -> "Schedule meeting"
            else -> "Save meeting"
        }
        ui.button(body, label, Ui.Style.FILLED) { submit() }.isEnabled = !saving
    }

    private fun chooseContacts(title: String, chosen: MutableSet<Int>) {
        val labels = contacts.map { c ->
            val n = (J.str(c, "firstname", "first_name") + " " + J.str(c, "lastname", "last_name")).trim()
            if (n.isEmpty()) J.str(c, "email") else n + " (" + J.str(c, "email") + ")"
        }.toTypedArray()
        val checked = BooleanArray(contacts.size) { J.integer(contacts[it], -1, "id") in chosen }
        MaterialAlertDialogBuilder(activity)
            .setTitle(title)
            .setMultiChoiceItems(labels, checked) { _, which, on -> checked[which] = on }
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Done") { _, _ ->
                chosen.clear()
                contacts.forEachIndexed { i, c ->
                    if (checked[i]) {
                        chosen.add(J.integer(c, -1, "id"))
                    }
                }
                render()
            }
            .show()
    }

    /** The scheduleMeeting / editMeeting body. */
    internal fun body(): MutableMap<String, Any?> {
        val (meetingTime, meridiem) = Format.time12(time.hour, time.minute)
        val b = J.m(
            "meeting_name", name.trim(), "passcode", passcode.trim(), "agenda", agenda.trim(),
            "meeting_date", Format.dmy(date), "meeting_time", meetingTime, "meeting_meridiem", meridiem,
            "duration_hr", parse(durationHr, 1), "duration_min", parse(durationMin, 0), "timezone", timezone,
            "attend", ArrayList(attend), "hostusers", ArrayList(hosts),
            "send_calendar_invite", if (calendarInvite) 1 else 0, "is_show_portal", 1, "default_recording_storage", storage,
        )
        val options = buildList {
            if (guestJoin) add("ALLOW_GUEST")
            if (lobby) add("ENABLE_LOBBY")
            if (joinAnytime) add("JOIN_ANYTIME")
            if (whiteboard) add("WHITE_BOARD")
            if (livepad) add("LIVEPAD")
        }
        b["options"] = options
        b["presentation_mode"] = if (presentation) 1 else 0
        b["share_audio"] = if (shareAudio) 1 else 0
        b["share_video"] = if (shareVideo) 1 else 0
        if (recurrence.isNotEmpty()) {
            b["is_recurring"] = 1
            b["recurring_type"] = recurrence
            b["repeat_interval"] = parse(interval, 1)
            b["endBy"] = endBy
            if (endBy == "END_TIMES") {
                b["end_times"] = parse(endTimes, 5)
            } else {
                b["end_date_time"] = Format.dmy(endDate)
            }
            if (recurrence == "weekly") {
                b["weeklyWeekDays"] = ArrayList(weekdays)
            }
            if (recurrence == "monthly") {
                b["monthlyBy"] = "BYMONTHDAY"
                b["monthlyByDay"] = parse(monthDay, 1)
            }
        }
        return b
    }

    private fun submit() {
        if (name.isBlank()) {
            ui.toast("Enter a meeting name.")
            return
        }
        if (editingId == null && passcode.trim().length < 6) {
            ui.toast("The passcode needs at least 6 characters.")
            return
        }
        if (recurrence == "weekly" && weekdays.isEmpty()) {
            ui.toast("Choose at least one day for a weekly meeting.")
            return
        }
        val b = body()
        saving = true
        error = null
        render()
        val done: (JsonObject) -> Unit = { res ->
            saving = false
            created = res
            render()
        }
        val failed: (Throwable) -> Unit = { e ->
            saving = false
            error = e
            render()
        }
        if (editingId != null) {
            b["meeting_id"] = editingId
            call("meetings.editMeeting", b, { c -> c.meetings().editMeeting(b) }, done, failed)
        } else {
            call("meetings.scheduleMeeting", b, { c -> c.meetings().scheduleMeeting(b) }, done, failed)
        }
    }

    /** Success card: name, meeting ID, passcode, join link and "Choose how to join". */
    private fun success(body: LinearLayout, created: JsonObject) {
        val d = J.obj(created, "data", "meeting")
        val id = J.strOr(d, editingId ?: J.str(created, "meeting_id"), "meeting_id")
        val card = ui.card(body, null)
        ui.alert(card, if (editingId == null) "Meeting scheduled. Share the link or choose how to join." else "Meeting updated.", Ui.Kind.SUCCESS)
        ui.kv(card, "Meeting name", J.strOr(d, name, "topic", "meeting_name"))
        ui.kvCopy(card, "Meeting ID", id)
        ui.kv(card, "Passcode", J.strOr(d, passcode, "passcode"))
        var link = J.str(d, "joinURL", "join_url", "meeting_link")
        if (link.isEmpty() && id.isNotEmpty()) {
            link = BuildConfig.MEETHOUR_SERVER_URL + "/" + id + if (J.str(d, "pcode").isEmpty()) "" else "?pcode=" + J.str(d, "pcode")
        }
        ui.kvCopy(card, "Join link", link)
        ui.button(card, "Choose how to join", Ui.Style.FILLED) { session.requestJoin(Session.JoinRequest(id, J.str(d, "pcode"))) }
        val more = ui.flow(card)
        ui.button(more, "View meeting", Ui.Style.OUTLINED) { activity.open(MeetingDetailsPage(activity, id)) }
        ui.button(more, "Schedule another", Ui.Style.OUTLINED) {
            this.created = null
            name = ""
            agenda = ""
            passcode = newPasscode()
            render()
        }
    }

    private companion object {
        val WEEKDAYS = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

        fun newPasscode(): String = (100000 + Random.nextInt(900000)).toString()

        fun parse(s: String, fallback: Int): Int = s.trim().toIntOrNull() ?: fallback
    }
}
