package go.meethour.io.sdktest

import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import com.google.android.material.bottomnavigation.BottomNavigationView
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.pages.AnalyticsPage
import go.meethour.io.sdktest.pages.ContactsPage
import go.meethour.io.sdktest.pages.ExplorerPage
import go.meethour.io.sdktest.pages.HostsPage
import go.meethour.io.sdktest.pages.MeetingDetailsPage
import go.meethour.io.sdktest.pages.NotificationsPage
import go.meethour.io.sdktest.pages.RecordingsPage
import go.meethour.io.sdktest.pages.SettingsPage
import go.meethour.io.sdktest.pages.SubscriptionPage
import go.meethour.io.sdktest.pages.TranscriptionsPage
import go.meethour.io.sdktest.pages.WebhooksPage
import go.meethour.io.sdktest.pages.WebinarDetailsPage
import go.meethour.io.sdktest.pages.WebinarsPage
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper

/** The shell and every page build without a connection (no token backend configured). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AppTest {
    private lateinit var activity: MainActivity
    private lateinit var controller: ActivityController<MainActivity>

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        // No backend: the app must not try to connect during the test.
        context.getSharedPreferences("meethour_example", Context.MODE_PRIVATE).edit().putString("backend_url", "").commit()
        controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        activity = controller.get()
        ShadowLooper.idleMainLooper()
    }

    @After
    fun tearDown() {
        controller.pause().stop().destroy()
    }

    private fun texts(v: View): List<String> {
        val out = mutableListOf<String>()
        if (v is TextView) {
            out.add(v.text.toString())
        }
        if (v is ViewGroup) {
            for (i in 0 until v.childCount) {
                out.addAll(texts(v.getChildAt(i)))
            }
        }
        return out
    }

    private fun screen(): List<String> = texts(activity.findViewById(R.id.content))

    @Test
    fun startsOnHomeWithTheFiveTabs() {
        val nav = activity.findViewById<BottomNavigationView>(R.id.bottomNav)
        assertEquals(5, nav.menu.size())
        assertEquals("Home", nav.menu.getItem(0).title.toString())
        assertEquals("More", nav.menu.getItem(4).title.toString())
        assertTrue(screen().contains("Welcome"))
        assertTrue(screen().contains("Connect to Meet Hour"))
        assertEquals("SDK example · Android Kotlin", activity.findViewById<TextView>(R.id.stackLabel).text.toString())
    }

    @Test
    fun tabsShowTheirPages() {
        val nav = activity.findViewById<BottomNavigationView>(R.id.bottomNav)
        nav.selectedItemId = R.id.tab_meetings
        assertTrue(screen().contains("Meetings"))
        assertTrue(screen().contains("Not connected"))
        nav.selectedItemId = R.id.tab_schedule
        assertTrue(screen().contains("Create a meeting now, or schedule one for later."))
        nav.selectedItemId = R.id.tab_join
        assertTrue(screen().contains("Choose a meeting and how you want to join."))
        assertTrue(screen().contains("Moderator"))
        nav.selectedItemId = R.id.tab_more
        val more = screen()
        for (page in listOf(
            "Contacts", "Hosts", "Recordings", "Transcriptions", "Analytics", "Webinars",
            "Subscription", "Notifications", "Webhooks", "API Explorer", "Settings",
        )) {
            assertTrue("$page is listed", more.contains(page))
        }
    }

    @Test
    fun everyPageOpensAndBackCloses() {
        val pages = listOf(
            ContactsPage(activity), HostsPage(activity), RecordingsPage(activity), TranscriptionsPage(activity),
            AnalyticsPage(activity), WebinarsPage(activity), WebinarDetailsPage(activity, "MH123", "Launch"),
            SubscriptionPage(activity), NotificationsPage(activity), WebhooksPage(activity), ExplorerPage(activity),
            SettingsPage(activity), MeetingDetailsPage(activity, "MH123"),
        )
        for (p in pages) {
            activity.open(p)
            ShadowLooper.idleMainLooper()
            assertTrue(p.title + " shows its title", screen().contains(p.title))
            assertEquals(View.VISIBLE, activity.findViewById<View>(R.id.back).visibility)
            activity.goBack()
        }
        assertEquals(View.GONE, activity.findViewById<View>(R.id.back).visibility)
    }

    @Test
    fun explorerListsTheSdkEndpoints() {
        activity.open(ExplorerPage(activity))
        val s = screen()
        assertTrue(s.any { it.endsWith("endpoints from the SDK's endpoint table.") })
        assertTrue(s.contains("meetings.upcomingMeetings"))
    }

    @Test
    fun aJoinRequestOpensTheJoinTabPrefilled() {
        Session.requestJoin(Session.JoinRequest("MHR777", "pc"))
        ShadowLooper.idleMainLooper()
        val nav = activity.findViewById<BottomNavigationView>(R.id.bottomNav)
        assertEquals(R.id.tab_join, nav.selectedItemId)
        assertEquals("MHR777", activity.findViewById<TextView>(R.id.meetingId).text.toString())
    }
}
