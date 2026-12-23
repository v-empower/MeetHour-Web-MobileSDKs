package go.meethour.io.android.sdktest.pages;

import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.chip.ChipGroup;
import com.google.gson.JsonObject;

import java.util.Arrays;
import java.util.List;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/** Home: the connection, the next meeting, quick actions and account stats. */
public class HomePage extends Page {
    private JsonObject dashboard;
    private JsonObject nextMeeting;
    private boolean loadingNext;
    private String error;

    public HomePage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Welcome";
    }

    @Override
    public String subtitle() {
        return "Connect your Meet Hour developer account, then schedule your first meeting.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_home;
    }

    @Override
    protected boolean needsConnection() {
        return false;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("account.getUserDetails", "account.getDashboard", "meetings.upcomingMeetings");
    }

    @Override
    protected void load() {
        if (!session.isConnected()) {
            return;
        }
        loadingNext = true;
        error = null;
        render();
        java.util.Map<String, Object> q = J.m("limit", 5, "page", 1);
        call("meetings.upcomingMeetings", q, c -> c.meetings().upcomingMeetings(q), res -> {
            List<JsonObject> list = J.list(res, "meetings");
            nextMeeting = list.isEmpty() ? null : list.get(0);
            loadingNext = false;
            render();
        }, e -> {
            loadingNext = false;
            error = Session.describeError(e);
            render();
        });
        call("account.getDashboard", J.m(), c -> c.account().getDashboard(), res -> {
            dashboard = J.obj(res, "data");
            render();
        }, e -> {
            // The dashboard also reads billing data; without it the stats just stay empty.
            dashboard = new JsonObject();
            render();
        });
    }

    @Override
    public void onReturn() {
        load();
    }

    @Override
    protected void build(LinearLayout body) {
        if (!session.isConnected()) {
            LinearLayout card = ui.card(body, session.isConnecting() ? "Connecting…" : "Connect to Meet Hour");
            ui.muted(card, session.getConnectError() != null ? session.getConnectError()
                    : "The app gets an access token from your token backend (" + (session.getBackendUrl().isEmpty() ? "not set" : session.getBackendUrl())
                    + ") and calls the Meet Hour API with the Java SDK.");
            ChipGroup b = ui.flow(card);
            ui.button(b, "Connect", Ui.Style.FILLED, v -> session.connect(null)).setEnabled(!session.isConnecting());
            ui.button(b, "Settings", Ui.Style.OUTLINED, v -> activity.open(new SettingsPage(activity)));
            ui.button(b, "Join as a guest", Ui.Style.TEXT, v -> activity.selectTab(R.id.tab_join));
            return;
        }
        if (error != null) {
            ui.alert(body, error, Ui.Kind.DANGER);
        }
        nextMeetingCard(body);

        LinearLayout quick = ui.card(body, "Quick actions");
        ChipGroup q = ui.flow(quick);
        ui.button(q, "Schedule a meeting", Ui.Style.FILLED, v -> activity.selectTab(R.id.tab_schedule));
        ui.button(q, "Join a meeting", Ui.Style.OUTLINED, v -> activity.selectTab(R.id.tab_join));
        ui.button(q, "Add contacts", Ui.Style.OUTLINED, v -> activity.open(new ContactsPage(activity)));
        ui.button(q, "Webinars", Ui.Style.OUTLINED, v -> activity.open(new WebinarsPage(activity)));
        ui.button(q, "API Explorer", Ui.Style.OUTLINED, v -> activity.open(new ExplorerPage(activity)));

        JsonObject summary = J.list(dashboard, "summary_report").isEmpty() ? new JsonObject() : J.list(dashboard, "summary_report").get(0);
        ui.stats(body,
                "Upcoming meetings", J.str(summary, "total_upcoming_meeting", "upcoming_meetings"),
                "Contacts", J.str(dashboard, "total_user_contacts"),
                "Recordings", J.str(dashboard, "total_user_recordings"));

        LinearLayout account = ui.card(body, "Connection");
        ui.kv(account, "Status", "Connected");
        ui.kv(account, "Name", session.getUserName());
        ui.kv(account, "E-mail", session.getUserEmail());
        ui.kv(account, "Plan", J.str(session.getUserDetails(), "subscription_name", "plan_name"));
        ui.kv(account, "Time zone", J.str(session.getUserDetails(), "timezone"));
        if (session.getUserDetailsError() != null) {
            ui.alert(account, "User details could not be read: " + session.getUserDetailsError(), Ui.Kind.WARNING);
        }
    }

    /** The "Next meeting" card on the primary colour, with Join now and All meetings. */
    private void nextMeetingCard(LinearLayout body) {
        LinearLayout card = ui.card(body, null);
        MaterialCardView frame = (MaterialCardView) card.getParent();
        frame.setCardBackgroundColor(ui.color(R.color.mh_primary));
        frame.setStrokeWidth(0);
        TextView label = ui.text(card, "NEXT MEETING");
        label.setTextColor(ui.color(R.color.mh_on_primary_muted));
        label.setTextSize(12);
        label.setTypeface(Typeface.DEFAULT_BOLD);
        if (loadingNext && nextMeeting == null) {
            ui.text(card, "Loading…").setTextColor(0xFFFFFFFF);
            return;
        }
        if (nextMeeting == null) {
            TextView t = ui.text(card, "No upcoming meetings");
            t.setTextColor(0xFFFFFFFF);
            t.setTextSize(20);
            t.setTypeface(Typeface.DEFAULT_BOLD);
            ui.text(card, "Schedule one and it shows here.").setTextColor(ui.color(R.color.mh_on_primary_muted));
            MaterialButton s = ui.button(card, "Schedule a meeting", Ui.Style.FILLED, v -> activity.selectTab(R.id.tab_schedule));
            white(s);
            return;
        }
        TextView t = ui.text(card, J.strOr(nextMeeting, "Untitled meeting", "topic", "meeting_name"));
        t.setTextColor(0xFFFFFFFF);
        t.setTextSize(20);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        ui.text(card, Format.formatWhen(J.str(nextMeeting, "meeting_at", "start_time")) + " · " + Format.duration(nextMeeting))
                .setTextColor(ui.color(R.color.mh_on_primary_muted));
        ui.text(card, J.str(nextMeeting, "meeting_id")).setTextColor(ui.color(R.color.mh_on_primary_muted));
        ChipGroup b = ui.flow(card);
        white(ui.button(b, "Join now", Ui.Style.FILLED, v -> session.requestJoin(
                new Session.JoinRequest(J.str(nextMeeting, "meeting_id"), J.str(nextMeeting, "pcode")))));
        MaterialButton all = ui.button(b, "All meetings", Ui.Style.OUTLINED, v -> activity.selectTab(R.id.tab_meetings));
        all.setTextColor(0xFFFFFFFF);
        all.setStrokeColor(ColorStateList.valueOf(ui.color(R.color.mh_on_primary_muted)));
    }

    private void white(MaterialButton b) {
        b.setBackgroundTintList(ColorStateList.valueOf(0xFFFFFFFF));
        b.setTextColor(ui.color(R.color.mh_primary));
    }
}
