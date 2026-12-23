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
import java.time.LocalDateTime
import java.time.LocalTime

/**
 * Meeting details: what the meeting is, who is invited, its occurrences. Organizers edit, archive or delete (and move
 * or delete occurrences); invitees decline (meetings.cancelMeeting, which the API refuses for the organizer).
 */
class MeetingDetailsPage(activity: MainActivity, private val meetingId: String) : Page(activity) {
    private var response: JsonObject? = null
    private var error: Throwable? = null
    private var loading = false

    override val title: String
        get() = J.str(meeting(), "topic", "meeting_name").ifEmpty { "Meeting details" }

    override val subtitle: String
        get() = "Meeting $meetingId: details, invitees and occurrences."

    override val icon = R.drawable.ic_event

    override val sdkMethods: List<String>
        get() = listOf(
            "meetings.viewMeeting", "meetings.archiveMeeting", "meetings.deleteMeeting", "meetings.cancelMeeting",
            "meetings.updateOccurrence", "meetings.deleteOccurrence",
        )

    private fun meeting(): JsonObject = J.obj(response, "meeting", "data.meeting")

    override fun load() {
        loading = true
        error = null
        render()
        val q = J.m("meeting_id", meetingId)
        call("meetings.viewMeeting", q, { c -> c.meetings().viewMeeting(q) }, { r ->
            response = r
            loading = false
            render()
        }, { e ->
            error = e
            loading = false
            render()
        })
    }

    override fun onReturn() {
        load()
    }

    override fun build(body: LinearLayout) {
        if (loading && response == null) {
            ui.loading(body)
        }
        error?.let { errorAlert(body, it) }
        val res = response ?: return
        val m = meeting()
        val organizer = Format.isOrganizer(m)
        val card = ui.card(body, "Details")
        val badges = ui.flow(card)
        badges.addView(if (organizer) ui.badge("Organizer", Ui.Kind.SUCCESS) else ui.badge("Invited", Ui.Kind.VIOLET))
        badges.addView(ui.badge(Format.recurrence(m), if (Format.isRecurring(m)) Ui.Kind.INFO else Ui.Kind.MUTED))
        ui.kvCopy(card, "Meeting ID", J.str(m, "meeting_id"))
        ui.kv(card, "Passcode", J.str(m, "passcode"))
        ui.kv(card, "Starts", Format.formatWhen(J.str(m, "start_time", "meeting_date")))
        ui.kv(card, "Time zone", J.str(m, "timezone"))
        ui.kv(card, "Duration", Format.duration(m))
        ui.kv(card, "Agenda", J.str(m, "agenda"))
        val link = J.str(m, "joinURL", "join_url", "meeting_link")
        if (link.isNotEmpty()) {
            ui.kvCopy(card, "Join link", link)
        }
        ui.kv(card, "Organizer", J.str(res, "organizer.name", "organizer.email"))
        val tools = listOf(
            "Whiteboard" to "WHITE_BOARD", "LivePad" to "LIVEPAD", "Presentation mode" to "PRESENTATION_MODE",
            "Share audio" to "SHARE_AUDIO", "Share video" to "SHARE_VIDEO", "Guest join" to "ALLOW_GUEST", "Lobby" to "ENABLE_LOBBY",
            "Join anytime" to "JOIN_ANYTIME",
        )
        for ((label, key) in tools) {
            ui.kv(card, label, Format.onOff(J.at(m, "settings"), key))
        }
        ui.button(card, "Join", Ui.Style.FILLED) { session.requestJoin(Session.JoinRequest(meetingId, J.str(m, "pcode"))) }
        val actions = ui.flow(card)
        ui.button(actions, "Analytics", Ui.Style.OUTLINED) { activity.open(AnalyticsPage(activity, meetingId)) }
        if (organizer) {
            ui.button(actions, "Edit", Ui.Style.OUTLINED) { activity.open(SchedulePage(activity, meetingId)) }
            ui.button(actions, "Archive", Ui.Style.OUTLINED) { archive(m) }
            ui.button(actions, "Delete", Ui.Style.DANGER) { delete() }
        } else {
            ui.button(actions, "Decline", Ui.Style.DANGER) { decline(null) }
        }

        val attendees = J.list(res, "meeting_attendees")
        val people = ui.card(body, "Invitees")
        if (attendees.isEmpty()) {
            ui.muted(people, "No invitees.")
        }
        for (a in attendees) {
            val name = (J.str(a, "first_name", "firstname", "name") + " " + J.str(a, "last_name", "lastname")).trim()
            val shown = name.ifEmpty { J.str(a, "email") }
            val badge = if (J.truthy(J.at(a, "is_host"))) listOf(ui.badge("Moderator", Ui.Kind.PRIMARY)) else null
            val row = ui.listRow(people, ui.avatar(Format.initials(shown)), shown, J.str(a, "email"), badge, null)
            row.setPadding(0, ui.dp(8), 0, ui.dp(8))
        }

        val occurrences = J.list(res, "occurrences")
        if (Format.isRecurring(m) || occurrences.size > 1) {
            val occ = ui.card(body, "Occurrences")
            if (occurrences.isEmpty()) {
                ui.muted(occ, "No occurrences left.")
            }
            for (o in occurrences) {
                val oid = J.str(o, "occurrence_id", "id")
                val items: Array<Pair<String, () -> Unit>> = if (organizer) {
                    arrayOf("Edit this occurrence" to { editOccurrence(o) }, "!Delete this occurrence" to { deleteOccurrence(oid) })
                } else {
                    arrayOf("Decline this occurrence" to { decline(oid) })
                }
                val row = ui.listRow(
                    occ, null, Format.formatWhen(J.str(o, "meeting_at", "start_time", "occurrence_date")),
                    "Occurrence " + J.strOr(o, oid, "occurrence"), null, listOf(ui.menuButton("Occurrence actions", *items)),
                )
                row.setPadding(0, ui.dp(6), 0, ui.dp(6))
            }
        }
    }

    private fun archive(m: JsonObject) {
        ui.confirm("Archive this meeting?", "It moves to the Archived tab.", "Archive", false) {
            // meeting_id is enough (the API also takes the row id); id is sent only when the list has it.
            val q = J.m("meeting_id", meetingId)
            J.str(m, "id").takeIf { it.isNotEmpty() }?.let { q["id"] = it }
            call("meetings.archiveMeeting", q, { c -> c.meetings().archiveMeeting(q) }) {
                ui.toast("Meeting archived.")
                activity.goBack()
            }
        }
    }

    private fun delete() {
        ui.confirm("Delete meeting?", "Deletes $meetingId and all its occurrences. This cannot be undone.", "Delete", true) {
            val q = J.m("meeting_id", meetingId)
            call("meetings.deleteMeeting", q, { c -> c.meetings().deleteMeeting(q) }) {
                ui.toast("Meeting deleted.")
                activity.goBack()
            }
        }
    }

    private fun decline(occurrenceId: String?) {
        ui.confirm(
            if (occurrenceId == null) "Decline this meeting?" else "Decline this occurrence?",
            if (occurrenceId == null) "Tells the organizer you won't attend $meetingId." else "Tells the organizer you won't attend this occurrence.",
            "Decline",
            true,
        ) {
            val q = J.m("meeting_id", meetingId)
            if (occurrenceId != null) {
                q["occurrence_id"] = occurrenceId
            }
            call("meetings.cancelMeeting", q, { c -> c.meetings().cancelMeeting(q) }) {
                ui.toast("Declined.")
                load()
            }
        }
    }

    private fun deleteOccurrence(occurrenceId: String) {
        ui.confirm("Delete this occurrence?", "Removes this occurrence from the series. The other occurrences stay.", "Delete", true) {
            val q = J.m("meeting_id", meetingId, "occurrence_id", occurrenceId)
            call("meetings.deleteOccurrence", q, { c -> c.meetings().deleteOccurrence(q) }) {
                ui.toast("Occurrence deleted.")
                load()
            }
        }
    }

    /** Moves one occurrence: a date, then a time, sent as meeting_date / meeting_time / meeting_meridiem. */
    private fun editOccurrence(occurrence: JsonObject) {
        val current = Format.parseApiDate(J.str(occurrence, "meeting_at", "start_time"))
        val base = if (current == null || current.isBefore(LocalDateTime.now())) LocalDateTime.now() else current
        ui.pickDate(base.toLocalDate()) { date ->
            ui.pickTime(LocalTime.of(base.hour, base.minute)) { time ->
                val (clock, meridiem) = Format.time12(time.hour, time.minute)
                val q = J.m(
                    "meeting_id", meetingId, "occurrence_id", J.str(occurrence, "occurrence_id", "id"),
                    "meeting_date", Format.dmy(date), "meeting_time", clock, "meeting_meridiem", meridiem,
                    "timezone", J.strOr(meeting(), "UTC", "timezone"),
                )
                call("meetings.updateOccurrence", q, { c -> c.meetings().updateOccurrence(q) }) {
                    ui.toast("Occurrence moved.")
                    load()
                }
            }
        }
    }
}
