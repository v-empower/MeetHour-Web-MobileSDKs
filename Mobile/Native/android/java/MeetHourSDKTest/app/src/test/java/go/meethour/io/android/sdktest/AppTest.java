package go.meethour.io.android.sdktest;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;

import androidx.test.core.app.ApplicationProvider;

import com.google.android.material.bottomnavigation.BottomNavigationView;

import java.util.ArrayList;
import java.util.List;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowLooper;

import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.pages.AnalyticsPage;
import go.meethour.io.android.sdktest.pages.ContactsPage;
import go.meethour.io.android.sdktest.pages.ExplorerPage;
import go.meethour.io.android.sdktest.pages.HostsPage;
import go.meethour.io.android.sdktest.pages.MeetingDetailsPage;
import go.meethour.io.android.sdktest.pages.NotificationsPage;
import go.meethour.io.android.sdktest.pages.RecordingsPage;
import go.meethour.io.android.sdktest.pages.SettingsPage;
import go.meethour.io.android.sdktest.pages.SubscriptionPage;
import go.meethour.io.android.sdktest.pages.TranscriptionsPage;
import go.meethour.io.android.sdktest.pages.WebhooksPage;
import go.meethour.io.android.sdktest.pages.WebinarDetailsPage;
import go.meethour.io.android.sdktest.pages.WebinarsPage;
import go.meethour.io.android.sdktest.ui.Page;

/** The shell and every page build without a connection (no token backend configured). */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class AppTest {
    private MainActivity activity;
    private ActivityController<MainActivity> controller;

    @Before
    public void setUp() {
        Context context = ApplicationProvider.getApplicationContext();
        // No backend: the app must not try to connect during the test.
        context.getSharedPreferences("meethour_example", Context.MODE_PRIVATE).edit().putString("backend_url", "").commit();
        controller = Robolectric.buildActivity(MainActivity.class).setup();
        activity = controller.get();
        ShadowLooper.idleMainLooper();
    }

    @After
    public void tearDown() {
        controller.pause().stop().destroy();
    }

    private static List<String> texts(View v) {
        List<String> out = new ArrayList<>();
        if (v instanceof TextView) {
            out.add(String.valueOf(((TextView) v).getText()));
        }
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) {
                out.addAll(texts(g.getChildAt(i)));
            }
        }
        return out;
    }

    private List<String> screen() {
        return texts(activity.findViewById(R.id.content));
    }

    @Test
    public void startsOnHomeWithTheFiveTabs() {
        BottomNavigationView nav = activity.findViewById(R.id.bottomNav);
        assertEquals(5, nav.getMenu().size());
        assertEquals("Home", String.valueOf(nav.getMenu().getItem(0).getTitle()));
        assertEquals("More", String.valueOf(nav.getMenu().getItem(4).getTitle()));
        assertTrue(screen().contains("Welcome"));
        assertTrue(screen().contains("Connect to Meet Hour"));
        assertEquals("SDK example · Android Java", ((TextView) activity.findViewById(R.id.stackLabel)).getText().toString());
    }

    @Test
    public void tabsShowTheirPages() {
        BottomNavigationView nav = activity.findViewById(R.id.bottomNav);
        nav.setSelectedItemId(R.id.tab_meetings);
        assertTrue(screen().contains("Meetings"));
        assertTrue(screen().contains("Not connected"));
        nav.setSelectedItemId(R.id.tab_schedule);
        assertTrue(screen().contains("Create a meeting now, or schedule one for later."));
        nav.setSelectedItemId(R.id.tab_join);
        assertTrue(screen().contains("Choose a meeting and how you want to join."));
        assertTrue(screen().contains("Moderator"));
        nav.setSelectedItemId(R.id.tab_more);
        List<String> more = screen();
        for (String page : new String[] {"Contacts", "Hosts", "Recordings", "Transcriptions", "Analytics", "Webinars",
            "Subscription", "Notifications", "Webhooks", "API Explorer", "Settings"}) {
            assertTrue(page + " is listed", more.contains(page));
        }
    }

    @Test
    public void everyPageOpensAndBackCloses() {
        Page[] pages = {new ContactsPage(activity), new HostsPage(activity), new RecordingsPage(activity), new TranscriptionsPage(activity),
            new AnalyticsPage(activity), new WebinarsPage(activity), new WebinarDetailsPage(activity, "MH123", "Launch"),
            new SubscriptionPage(activity), new NotificationsPage(activity), new WebhooksPage(activity), new ExplorerPage(activity),
            new SettingsPage(activity), new MeetingDetailsPage(activity, "MH123")};
        for (Page p : pages) {
            activity.open(p);
            ShadowLooper.idleMainLooper();
            assertTrue(p.title() + " shows its title", screen().contains(p.title()));
            assertEquals(View.VISIBLE, activity.findViewById(R.id.back).getVisibility());
            activity.goBack();
        }
        assertEquals(View.GONE, activity.findViewById(R.id.back).getVisibility());
    }

    @Test
    public void explorerListsTheSdkEndpoints() {
        activity.open(new ExplorerPage(activity));
        List<String> s = screen();
        assertTrue(s.stream().anyMatch(t -> t.endsWith("endpoints from the SDK's endpoint table.")));
        assertTrue(s.contains("meetings.upcomingMeetings"));
    }

    @Test
    public void aJoinRequestOpensTheJoinTabPrefilled() {
        Session.get().requestJoin(new Session.JoinRequest("MHR777", "pc"));
        ShadowLooper.idleMainLooper();
        BottomNavigationView nav = activity.findViewById(R.id.bottomNav);
        assertEquals(R.id.tab_join, nav.getSelectedItemId());
        assertEquals("MHR777", ((TextView) activity.findViewById(R.id.meetingId)).getText().toString());
    }
}
