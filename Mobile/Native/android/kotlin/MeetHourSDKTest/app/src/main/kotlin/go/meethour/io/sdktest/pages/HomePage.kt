package go.meethour.io.sdktest.pages

import android.content.res.ColorStateList
import android.graphics.Typeface
import android.widget.LinearLayout
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/** Home: the connection, the next meeting, quick actions and account stats. */
class HomePage(activity: MainActivity) : Page(activity) {
    private var dashboard: JsonObject? = null
    private var nextMeeting: JsonObject? = null
    private var loadingNext = false
    private var error: String? = null

    override val title = "Welcome"

    override val subtitle = "Connect your Meet Hour developer account, then schedule your first meeting."

    override val icon = R.drawable.ic_home

    override val needsConnection: Boolean
        get() = false

    override val sdkMethods: List<String>
        get() = listOf("account.getUserDetails", "account.getDashboard", "meetings.upcomingMeetings")

    override fun load() {
        if (!session.isConnected) {
            return
        }
        loadingNext = true
        error = null
        render()
        val q = J.m("limit", 5, "page", 1)
        call("meetings.upcomingMeetings", q, { c -> c.meetings().upcomingMeetings(q) }, { res ->
            nextMeeting = J.list(res, "meetings").firstOrNull()
            loadingNext = false
            render()
        }, { e ->
            loadingNext = false
            error = Session.describeError(e)
            render()
        })
        call("account.getDashboard", J.m(), { c -> c.account().getDashboard() }, { res ->
            dashboard = J.obj(res, "data")
            render()
        }, {
            // The dashboard also reads billing data; without it the stats just stay empty.
            dashboard = JsonObject()
            render()
        })
    }

    override fun onReturn() {
        load()
    }

    override fun build(body: LinearLayout) {
        if (!session.isConnected) {
            val card = ui.card(body, if (session.isConnecting) "Connecting…" else "Connect to Meet Hour")
            ui.muted(
                card,
                session.connectError
                    ?: ("The app gets an access token from your token backend (" + session.backendUrl.ifEmpty { "not set" } +
                        ") and calls the Meet Hour API with the Java SDK."),
            )
            val b = ui.flow(card)
            ui.button(b, "Connect", Ui.Style.FILLED) { session.connect() }.isEnabled = !session.isConnecting
            ui.button(b, "Settings", Ui.Style.OUTLINED) { activity.open(SettingsPage(activity)) }
            ui.button(b, "Join as a guest", Ui.Style.TEXT) { activity.selectTab(R.id.tab_join) }
            return
        }
        error?.let { ui.alert(body, it, Ui.Kind.DANGER) }
        nextMeetingCard(body)

        val quick = ui.card(body, "Quick actions")
        val q = ui.flow(quick)
        ui.button(q, "Schedule a meeting", Ui.Style.FILLED) { activity.selectTab(R.id.tab_schedule) }
        ui.button(q, "Join a meeting", Ui.Style.OUTLINED) { activity.selectTab(R.id.tab_join) }
        ui.button(q, "Add contacts", Ui.Style.OUTLINED) { activity.open(ContactsPage(activity)) }
        ui.button(q, "Webinars", Ui.Style.OUTLINED) { activity.open(WebinarsPage(activity)) }
        ui.button(q, "API Explorer", Ui.Style.OUTLINED) { activity.open(ExplorerPage(activity)) }

        val summary = J.list(dashboard, "summary_report").firstOrNull() ?: JsonObject()
        ui.stats(
            body,
            "Upcoming meetings" to J.str(summary, "total_upcoming_meeting", "upcoming_meetings"),
            "Contacts" to J.str(dashboard, "total_user_contacts"),
            "Recordings" to J.str(dashboard, "total_user_recordings"),
        )

        val account = ui.card(body, "Connection")
        ui.kv(account, "Status", "Connected")
        ui.kv(account, "Name", session.userName)
        ui.kv(account, "E-mail", session.userEmail)
        ui.kv(account, "Plan", J.str(session.userDetails, "subscription_name", "plan_name"))
        ui.kv(account, "Time zone", J.str(session.userDetails, "timezone"))
        session.userDetailsError?.let { ui.alert(account, "User details could not be read: $it", Ui.Kind.WARNING) }
    }

    /** The "Next meeting" card on the primary colour, with Join now and All meetings. */
    private fun nextMeetingCard(body: LinearLayout) {
        val card = ui.card(body, null)
        val frame = card.parent as MaterialCardView
        frame.setCardBackgroundColor(ui.color(R.color.mh_primary))
        frame.strokeWidth = 0
        val label = ui.text(card, "NEXT MEETING")
        label.setTextColor(ui.color(R.color.mh_on_primary_muted))
        label.textSize = 12f
        label.typeface = Typeface.DEFAULT_BOLD
        val next = nextMeeting
        if (loadingNext && next == null) {
            ui.text(card, "Loading…").setTextColor(WHITE)
            return
        }
        if (next == null) {
            val t = ui.text(card, "No upcoming meetings")
            t.setTextColor(WHITE)
            t.textSize = 20f
            t.typeface = Typeface.DEFAULT_BOLD
            ui.text(card, "Schedule one and it shows here.").setTextColor(ui.color(R.color.mh_on_primary_muted))
            white(ui.button(card, "Schedule a meeting", Ui.Style.FILLED) { activity.selectTab(R.id.tab_schedule) })
            return
        }
        val t = ui.text(card, J.strOr(next, "Untitled meeting", "topic", "meeting_name"))
        t.setTextColor(WHITE)
        t.textSize = 20f
        t.typeface = Typeface.DEFAULT_BOLD
        ui.text(card, Format.formatWhen(J.str(next, "meeting_at", "start_time")) + " · " + Format.duration(next))
            .setTextColor(ui.color(R.color.mh_on_primary_muted))
        ui.text(card, J.str(next, "meeting_id")).setTextColor(ui.color(R.color.mh_on_primary_muted))
        val b = ui.flow(card)
        white(
            ui.button(b, "Join now", Ui.Style.FILLED) {
                session.requestJoin(Session.JoinRequest(J.str(next, "meeting_id"), J.str(next, "pcode")))
            },
        )
        val all = ui.button(b, "All meetings", Ui.Style.OUTLINED) { activity.selectTab(R.id.tab_meetings) }
        all.setTextColor(WHITE)
        all.strokeColor = ColorStateList.valueOf(ui.color(R.color.mh_on_primary_muted))
    }

    private fun white(b: MaterialButton) {
        b.backgroundTintList = ColorStateList.valueOf(WHITE)
        b.setTextColor(ui.color(R.color.mh_primary))
    }

    private companion object {
        const val WHITE = 0xFFFFFFFF.toInt()
    }
}
