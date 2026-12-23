package go.meethour.io.sdktest.pages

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

/** Analytics: a date range, usage stats, per-meeting analytics (with details) and meeting feedback. */
class AnalyticsPage(activity: MainActivity, private var meetingId: String? = null) : Page(activity) {
    private var from: LocalDate = LocalDate.now().minusDays(30)
    private var to: LocalDate = LocalDate.now()
    private var usage: JsonObject? = null
    private val meetings = mutableListOf<JsonObject>()
    private val feedback = mutableListOf<JsonObject>()
    private var meetingStats: JsonObject? = null
    private var meetingStatsV13: JsonObject? = null
    private var error: Throwable? = null
    private var loading = false

    override val title = "Analytics"

    override val subtitle = "How your meetings are used."

    override val icon = R.drawable.ic_bar_chart

    override val sdkMethods: List<String>
        get() = listOf(
            "analytics.usageAnalytics", "analytics.listAnalytics", "analytics.meetingAnalytics",
            "analytics.meetingAnalyticsV13", "analytics.meetingFeedback",
        )

    override fun load() {
        loading = true
        error = null
        render()
        val uq = J.m("from_date", iso(from), "to_date", iso(to))
        call("analytics.usageAnalytics", uq, { c -> c.analytics().usageAnalytics(uq) }, { r ->
            usage = r
            loading = false
            render()
        }, { e ->
            error = e
            loading = false
            render()
        })
        val lq = J.m("limit", 10, "page", 1)
        call("analytics.listAnalytics", lq, { c -> c.analytics().listAnalytics(lq) }, { r ->
            meetings.clear()
            meetings.addAll(J.list(r, "meeting_analytics", "analytics", "meetings"))
            render()
        }, { })
        val fq = J.m("from_date", iso(from), "to_date", iso(to), "limit", 10, "page", 1)
        call("analytics.meetingFeedback", fq, { c -> c.analytics().meetingFeedback(fq) }, { r ->
            feedback.clear()
            feedback.addAll(J.list(r, "feedback", "ratings"))
            render()
        }, { })
        meetingId?.let { loadMeeting(it) }
    }

    private fun loadMeeting(id: String) {
        meetingId = id
        meetingStats = null
        meetingStatsV13 = null
        render()
        val q = J.m("meeting_id", id)
        call("analytics.meetingAnalytics", q, { c -> c.analytics().meetingAnalytics(q) }, { r ->
            meetingStats = J.obj(r, "data")
            render()
        }, { e ->
            meetingStats = JsonObject().apply { addProperty("error", Session.describeError(e)) }
            render()
        })
        call("analytics.meetingAnalyticsV13", q, { c -> c.analytics().meetingAnalyticsV13(q) }, { r ->
            meetingStatsV13 = r
            render()
        }, { })
    }

    private fun usageData(): JsonObject {
        val u = J.obj(usage, "usage", "data")
        val raw = usage
        return if (u.size() == 0 && raw != null) raw else u
    }

    override fun build(body: LinearLayout) {
        val range = ui.card(body, "Date range")
        val r = ui.row()
        range.addView(r)
        ui.pickerField(r, "From", iso(from)) {
            ui.pickDate(from) { d ->
                from = d
                load()
            }
        }
        ui.pickerField(r, "To", iso(to)) {
            ui.pickDate(to) { d ->
                to = d
                load()
            }
        }
        for (i in 0 until r.childCount) {
            val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            lp.leftMargin = if (i == 0) 0 else ui.dp(8)
            r.getChildAt(i).layoutParams = lp
        }
        error?.let { errorAlert(body, it) }
        val u = usageData()
        ui.stats(
            body,
            "Meetings" to J.str(u, "total_meetings", "meetings", "meetings_count", "summary.total_meetings"),
            "Minutes" to J.str(u, "total_minutes", "minutes", "meeting_minutes", "summary.total_minutes"),
            "Participants" to J.str(u, "total_participants", "participants", "participants_count", "summary.total_participants"),
        )

        meetingId?.let { id ->
            val card = ui.card(body, "Meeting $id")
            val stats = meetingStats
            if (stats == null) {
                ui.loading(card)
            } else {
                kvFrom(card, stats)
            }
            meetingStatsV13?.let { v13 ->
                ui.label(card, "meetingAnalyticsV13")
                ui.code(card, J.pretty(J.at(v13, "data") ?: v13))
            }
            ui.button(card, "Close", Ui.Style.OUTLINED) {
                meetingId = null
                render()
            }
        }

        ui.label(body, "PER-MEETING ANALYTICS").setPadding(ui.dp(4), 0, 0, ui.dp(6))
        val list = ui.listCard(body)
        if (meetings.isEmpty()) {
            ui.empty(list, if (loading) "Loading…" else "No meetings in this range. Hold a meeting and its analytics appear here.")
        }
        for (m in meetings) {
            val id = J.str(m, "meeting_id", "id")
            val badges = mutableListOf<View>()
            val people = J.str(m, "participants", "total_participants", "participants_count")
            val minutes = J.str(m, "duration", "minutes", "total_minutes")
            if (people.isNotEmpty()) {
                badges.add(ui.badge("$people participants", Ui.Kind.PRIMARY))
            }
            if (minutes.isNotEmpty()) {
                badges.add(ui.badge("$minutes min", Ui.Kind.INFO))
            }
            val row = ui.listRow(
                list, null, J.strOr(m, id, "topic", "meeting_name"),
                id + " · " + Format.formatWhen(J.str(m, "meeting_date", "start_time", "date")), badges, null,
            )
            row.setOnClickListener { loadMeeting(id) }
        }

        ui.label(body, "FEEDBACK").setPadding(ui.dp(4), 0, 0, ui.dp(6))
        val fb = ui.listCard(body)
        if (feedback.isEmpty()) {
            ui.empty(fb, "No feedback yet. Ratings participants leave after a meeting appear here.")
        }
        for (x in feedback) {
            val rating = J.str(x, "rating", "ratings")
            ui.listRow(
                fb, null, J.strOr(x, "Meeting", "topic", "meeting_name", "meeting_id"),
                J.str(x, "comment", "comments") + " · " + J.str(x, "name", "participant", "email"),
                if (rating.isEmpty()) null else listOf(ui.badge("★ $rating", Ui.Kind.WARNING)), null,
            )
        }
    }

    /** Label / value rows of an object's simple fields. */
    private fun kvFrom(card: LinearLayout, o: JsonObject) {
        var n = 0
        for ((key, value) in o.entrySet()) {
            if (n >= 16) {
                break
            }
            if (value.isJsonPrimitive) {
                ui.kv(card, Format.humanize(key), value.asString)
                n++
            }
        }
        if (n == 0) {
            ui.muted(card, "No data.")
        }
    }

    private companion object {
        fun iso(d: LocalDate): String = d.toString()
    }
}
