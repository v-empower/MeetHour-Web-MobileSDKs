package go.meethour.io.sdktest.pages

import android.graphics.Typeface
import android.view.View
import android.widget.LinearLayout
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui
import java.time.LocalDate
import java.util.Locale

/**
 * Meetings: upcoming, past, missed and archived lists with paging. Each row shows day and time, the title, the length,
 * Organizer / Invited and Recurring badges and a Join button. Organizers archive or delete; invitees decline.
 */
class MeetingsPage(activity: MainActivity) : Page(activity) {
    private var tab = 0
    private val meetings = mutableListOf<JsonObject>()
    private var page = 1
    private var totalPages = 1
    private var loading = false
    private var error: Throwable? = null

    override val title = "Meetings"

    override val subtitle = "Upcoming, past, missed and archived meetings."

    override val icon = R.drawable.ic_event_note

    override val sdkMethods: List<String>
        get() = METHODS + listOf("meetings.archiveMeeting", "meetings.deleteMeeting", "meetings.cancelMeeting")

    override fun load() {
        load(true)
    }

    override fun onReturn() {
        load(true)
    }

    private fun load(reset: Boolean) {
        if (reset) {
            page = 1
            meetings.clear()
        }
        loading = true
        error = null
        render()
        val q = J.m("limit", PAGE_SIZE, "page", page)
        val list = tab
        call(METHODS[list], q, { c ->
            when (list) {
                1 -> c.meetings().completedMeetings(q)
                2 -> c.meetings().missedMeetings(q)
                3 -> c.meetings().archivedMeetings(q)
                else -> c.meetings().upcomingMeetings(q)
            }
        }, { res ->
            if (list != tab) {
                return@call
            }
            meetings.addAll(J.list(res, "meetings", "archived_meetings"))
            totalPages = J.integer(res, 1, "total_pages", "data.total_pages", "last_page")
            loading = false
            render()
        }, { e ->
            loading = false
            error = e
            render()
        })
    }

    override fun build(body: LinearLayout) {
        ui.tabs(body, TABS, tab) { i ->
            tab = i
            load(true)
        }
        error?.let { errorAlert(body, it) }
        val list = ui.listCard(body)
        if (meetings.isEmpty() && loading) {
            ui.loading(list)
        } else if (meetings.isEmpty() && error == null) {
            ui.empty(list, "No " + TABS[tab].lowercase(Locale.ROOT) + " meetings.")
        }
        meetings.forEach { meetingRow(list, it) }
        if (page < totalPages) {
            val more = ui.button(
                list,
                if (loading) "Loading…" else "Load more (page ${page + 1} of $totalPages)",
                Ui.Style.OUTLINED,
            ) {
                page++
                load(false)
            }
            more.isEnabled = !loading
            (more.layoutParams as LinearLayout.LayoutParams).setMargins(ui.dp(12), ui.dp(8), ui.dp(12), ui.dp(8))
        }
        ui.button(body, "Schedule a meeting", Ui.Style.FILLED) { activity.selectTab(R.id.tab_schedule) }
        ui.muted(body, "").setPadding(0, ui.dp(8), 0, 0)
    }

    private fun meetingRow(list: LinearLayout, m: JsonObject) {
        val id = J.str(m, "meeting_id")
        val organizer = Format.isOrganizer(m)
        // Day and time in a fixed column, like the dashboard's meeting list.
        val whenColumn = ui.column()
        val start = Format.parseApiDate(J.str(m, "meeting_at", "start_time"))
        val day = ui.text(whenColumn, if (start == null) J.strOr(m, "—", "meeting_at") else Format.formatDay(start, LocalDate.now()))
        day.textSize = 13f
        day.typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        if (start != null) {
            ui.muted(whenColumn, Format.formatTime(start)).textSize = 13f
        }
        whenColumn.layoutParams = LinearLayout.LayoutParams(ui.dp(84), LinearLayout.LayoutParams.WRAP_CONTENT)
        whenColumn.minimumWidth = ui.dp(84)

        val badges = mutableListOf<View>()
        badges.add(ui.muted(null, Format.duration(m)).apply { textSize = 13f })
        badges.add(if (organizer) ui.badge("Organizer", Ui.Kind.SUCCESS) else ui.badge("Invited", Ui.Kind.VIOLET))
        if (Format.isRecurring(m)) {
            badges.add(ui.badge("Recurring", Ui.Kind.INFO))
        }
        val trailing = mutableListOf<View>()
        // Join is always one tap away, not hidden in the menu.
        if (tab != 3) {
            val join = ui.button(null, "Join", Ui.Style.FILLED) { session.requestJoin(Session.JoinRequest(id, J.str(m, "pcode"))) }
            join.minWidth = 0
            join.minimumWidth = 0
            join.setPadding(ui.dp(14), 0, ui.dp(14), 0)
            trailing.add(join)
        }
        val menu = mutableListOf<Pair<String, () -> Unit>>("View" to { openDetails(id) })
        if (organizer) {
            if (tab == 0) {
                menu.add("Edit" to { activity.open(SchedulePage(activity, id)) })
            }
            if (tab != 3) {
                menu.add("Archive" to { archive(m) })
            }
            menu.add("!Delete" to { delete(m) })
        } else if (tab == 0) {
            menu.add("Decline" to { decline(m) })
        }
        trailing.add(ui.menuButton("Meeting actions", *menu.toTypedArray()))
        val row = ui.listRow(list, whenColumn, J.strOr(m, "Untitled meeting", "topic", "meeting_name"), null, badges, trailing)
        row.setOnClickListener { openDetails(id) }
    }

    private fun openDetails(meetingId: String) {
        activity.open(MeetingDetailsPage(activity, meetingId))
    }

    private fun delete(m: JsonObject) {
        val id = J.str(m, "meeting_id")
        ui.confirm(
            "Delete meeting?",
            "Deletes \"" + J.str(m, "topic") + "\" (" + id + ") and its occurrences. This cannot be undone.",
            "Delete",
            true,
        ) {
            val q = J.m("meeting_id", id)
            call("meetings.deleteMeeting", q, { c -> c.meetings().deleteMeeting(q) }) {
                ui.toast("Meeting deleted.")
                load(true)
            }
        }
    }

    /** Invitees decline a meeting they were invited to (meetings.cancelMeeting). Organizers archive or delete instead. */
    private fun decline(m: JsonObject) {
        ui.confirm("Decline this meeting?", "Tells the organizer you won't attend \"" + J.str(m, "topic") + "\".", "Decline", true) {
            val q = J.m("meeting_id", J.str(m, "meeting_id"))
            call("meetings.cancelMeeting", q, { c -> c.meetings().cancelMeeting(q) }) {
                ui.toast("Meeting declined.")
                load(true)
            }
        }
    }

    private fun archive(m: JsonObject) {
        ui.confirm("Archive this meeting?", "It moves to the Archived tab.", "Archive", false) {
            // meeting_id is enough (the API also takes the row id); id is sent only when the list has it.
            val q = J.m("meeting_id", J.str(m, "meeting_id"))
            J.str(m, "id").takeIf { it.isNotEmpty() }?.let { q["id"] = it }
            call("meetings.archiveMeeting", q, { c -> c.meetings().archiveMeeting(q) }) {
                ui.toast("Meeting archived.")
                load(true)
            }
        }
    }

    private companion object {
        val TABS = listOf("Upcoming", "Past", "Missed", "Archived")
        val METHODS = listOf("meetings.upcomingMeetings", "meetings.completedMeetings", "meetings.missedMeetings", "meetings.archivedMeetings")
        const val PAGE_SIZE = 10
    }
}
