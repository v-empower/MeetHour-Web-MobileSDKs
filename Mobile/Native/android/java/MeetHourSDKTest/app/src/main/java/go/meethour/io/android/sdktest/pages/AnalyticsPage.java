package go.meethour.io.android.sdktest.pages;

import android.view.View;
import android.widget.LinearLayout;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/** Analytics: a date range, usage stats, per-meeting analytics (with details) and meeting feedback. */
public class AnalyticsPage extends Page {
    private LocalDate from = LocalDate.now().minusDays(30);
    private LocalDate to = LocalDate.now();
    private JsonObject usage;
    private final List<JsonObject> meetings = new ArrayList<>();
    private final List<JsonObject> feedback = new ArrayList<>();
    private String meetingId;
    private JsonObject meetingStats;
    private JsonObject meetingStatsV13;
    private Throwable error;
    private boolean loading;

    public AnalyticsPage(MainActivity activity) {
        this(activity, null);
    }

    public AnalyticsPage(MainActivity activity, String meetingId) {
        super(activity);
        this.meetingId = meetingId;
    }

    @Override
    public String title() {
        return "Analytics";
    }

    @Override
    public String subtitle() {
        return "How your meetings are used.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_bar_chart;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("analytics.usageAnalytics", "analytics.listAnalytics", "analytics.meetingAnalytics",
                "analytics.meetingAnalyticsV13", "analytics.meetingFeedback");
    }

    private static String iso(LocalDate d) {
        return d.toString();
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        Map<String, Object> uq = J.m("from_date", iso(from), "to_date", iso(to));
        call("analytics.usageAnalytics", uq, c -> c.analytics().usageAnalytics(uq), r -> {
            usage = r;
            loading = false;
            render();
        }, e -> {
            error = e;
            loading = false;
            render();
        });
        Map<String, Object> lq = J.m("limit", 10, "page", 1);
        call("analytics.listAnalytics", lq, c -> c.analytics().listAnalytics(lq), r -> {
            meetings.clear();
            meetings.addAll(J.list(r, "meeting_analytics", "analytics", "meetings"));
            render();
        }, e -> {
        });
        Map<String, Object> fq = J.m("from_date", iso(from), "to_date", iso(to), "limit", 10, "page", 1);
        call("analytics.meetingFeedback", fq, c -> c.analytics().meetingFeedback(fq), r -> {
            feedback.clear();
            feedback.addAll(J.list(r, "feedback", "ratings"));
            render();
        }, e -> {
        });
        if (meetingId != null) {
            loadMeeting(meetingId);
        }
    }

    private void loadMeeting(String id) {
        meetingId = id;
        meetingStats = null;
        meetingStatsV13 = null;
        render();
        Map<String, Object> q = J.m("meeting_id", id);
        call("analytics.meetingAnalytics", q, c -> c.analytics().meetingAnalytics(q), r -> {
            meetingStats = J.obj(r, "data");
            render();
        }, e -> {
            meetingStats = new JsonObject();
            meetingStats.addProperty("error", go.meethour.io.android.sdktest.core.Session.describeError(e));
            render();
        });
        call("analytics.meetingAnalyticsV13", q, c -> c.analytics().meetingAnalyticsV13(q), r -> {
            meetingStatsV13 = r;
            render();
        }, e -> {
        });
    }

    private JsonObject usageData() {
        JsonObject u = J.obj(usage, "usage", "data");
        return u.size() == 0 && usage != null ? usage : u;
    }

    @Override
    protected void build(LinearLayout body) {
        LinearLayout range = ui.card(body, "Date range");
        LinearLayout r = ui.row();
        range.addView(r);
        ui.pickerField(r, "From", iso(from), v -> ui.pickDate(from, d -> {
            from = d;
            load();
        }));
        ui.pickerField(r, "To", iso(to), v -> ui.pickDate(to, d -> {
            to = d;
            load();
        }));
        for (int i = 0; i < r.getChildCount(); i++) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
            lp.leftMargin = i == 0 ? 0 : ui.dp(8);
            r.getChildAt(i).setLayoutParams(lp);
        }
        if (error != null) {
            errorAlert(body, error);
        }
        ui.stats(body,
                "Meetings", J.str(usageData(), "total_meetings", "meetings", "meetings_count", "summary.total_meetings"),
                "Minutes", J.str(usageData(), "total_minutes", "minutes", "meeting_minutes", "summary.total_minutes"),
                "Participants", J.str(usageData(), "total_participants", "participants", "participants_count", "summary.total_participants"));

        if (meetingId != null) {
            LinearLayout card = ui.card(body, "Meeting " + meetingId);
            if (meetingStats == null) {
                ui.loading(card);
            } else {
                kvFrom(card, meetingStats);
            }
            if (meetingStatsV13 != null) {
                ui.label(card, "meetingAnalyticsV13");
                JsonElement d = J.at(meetingStatsV13, "data");
                ui.code(card, J.pretty(d == null ? meetingStatsV13 : d));
            }
            ui.button(card, "Close", Ui.Style.OUTLINED, v -> {
                meetingId = null;
                render();
            });
        }

        ui.label(body, "PER-MEETING ANALYTICS").setPadding(ui.dp(4), 0, 0, ui.dp(6));
        LinearLayout list = ui.listCard(body);
        if (meetings.isEmpty()) {
            ui.empty(list, loading ? "Loading…" : "No meetings in this range. Hold a meeting and its analytics appear here.");
        }
        for (JsonObject m : meetings) {
            String id = J.str(m, "meeting_id", "id");
            List<View> badges = new ArrayList<>();
            String people = J.str(m, "participants", "total_participants", "participants_count");
            String minutes = J.str(m, "duration", "minutes", "total_minutes");
            if (!people.isEmpty()) {
                badges.add(ui.badge(people + " participants", Ui.Kind.PRIMARY));
            }
            if (!minutes.isEmpty()) {
                badges.add(ui.badge(minutes + " min", Ui.Kind.INFO));
            }
            LinearLayout row = ui.listRow(list, null, J.strOr(m, id, "topic", "meeting_name"),
                    id + " · " + Format.formatWhen(J.str(m, "meeting_date", "start_time", "date")), badges, null);
            row.setOnClickListener(v -> loadMeeting(id));
        }

        ui.label(body, "FEEDBACK").setPadding(ui.dp(4), 0, 0, ui.dp(6));
        LinearLayout fb = ui.listCard(body);
        if (feedback.isEmpty()) {
            ui.empty(fb, "No feedback yet. Ratings participants leave after a meeting appear here.");
        }
        for (JsonObject x : feedback) {
            String rating = J.str(x, "rating", "ratings");
            ui.listRow(fb, null, J.strOr(x, "Meeting", "topic", "meeting_name", "meeting_id"),
                    J.str(x, "comment", "comments") + " · " + J.str(x, "name", "participant", "email"),
                    rating.isEmpty() ? null : Collections.singletonList(ui.badge("★ " + rating, Ui.Kind.WARNING)), null);
        }
    }

    /** Label / value rows of an object's simple fields. */
    void kvFrom(LinearLayout card, JsonObject o) {
        int n = 0;
        for (Map.Entry<String, JsonElement> e : o.entrySet()) {
            if (n >= 16) {
                break;
            }
            if (e.getValue().isJsonPrimitive()) {
                ui.kv(card, Format.humanize(e.getKey()), e.getValue().getAsString());
                n++;
            }
        }
        if (n == 0) {
            ui.muted(card, "No data.");
        }
    }
}
