package go.meethour.io.android.sdktest.pages;

import android.graphics.Typeface;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.material.button.MaterialButton;
import com.google.gson.JsonObject;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/**
 * Meetings: upcoming, past, missed and archived lists with paging. Each row shows day and time, the title, the length,
 * Organizer / Invited and Recurring badges and a Join button. Organizers archive or delete; invitees decline.
 */
public class MeetingsPage extends Page {
    static final String[] TABS = {"Upcoming", "Past", "Missed", "Archived"};
    static final String[] METHODS = {"meetings.upcomingMeetings", "meetings.completedMeetings", "meetings.missedMeetings", "meetings.archivedMeetings"};
    private static final int PAGE_SIZE = 10;

    private int tab;
    private final List<JsonObject> meetings = new ArrayList<>();
    private int page = 1;
    private int totalPages = 1;
    private boolean loading;
    private Throwable error;

    public MeetingsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Meetings";
    }

    @Override
    public String subtitle() {
        return "Upcoming, past, missed and archived meetings.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_event_note;
    }

    @Override
    protected List<String> sdkMethods() {
        List<String> m = new ArrayList<>(Arrays.asList(METHODS));
        m.addAll(Arrays.asList("meetings.archiveMeeting", "meetings.deleteMeeting", "meetings.cancelMeeting"));
        return m;
    }

    @Override
    protected void load() {
        load(true);
    }

    @Override
    public void onReturn() {
        load(true);
    }

    private void load(boolean reset) {
        if (reset) {
            page = 1;
            meetings.clear();
        }
        loading = true;
        error = null;
        render();
        Map<String, Object> q = J.m("limit", PAGE_SIZE, "page", page);
        int list = tab;
        call(METHODS[list], q, c -> {
            switch (list) {
                case 1:
                    return c.meetings().completedMeetings(q);
                case 2:
                    return c.meetings().missedMeetings(q);
                case 3:
                    return c.meetings().archivedMeetings(q);
                default:
                    return c.meetings().upcomingMeetings(q);
            }
        }, res -> {
            if (list != tab) {
                return;
            }
            meetings.addAll(J.list(res, "meetings", "archived_meetings"));
            totalPages = J.integer(res, 1, "total_pages", "data.total_pages", "last_page");
            loading = false;
            render();
        }, e -> {
            loading = false;
            error = e;
            render();
        });
    }

    @Override
    protected void build(LinearLayout body) {
        ui.tabs(body, TABS, tab, i -> {
            tab = i;
            load(true);
        });
        if (error != null) {
            errorAlert(body, error);
        }
        LinearLayout list = ui.listCard(body);
        if (meetings.isEmpty() && loading) {
            ui.loading(list);
        } else if (meetings.isEmpty() && error == null) {
            ui.empty(list, "No " + TABS[tab].toLowerCase(java.util.Locale.ROOT) + " meetings.");
        }
        for (JsonObject m : meetings) {
            meetingRow(list, m);
        }
        if (page < totalPages) {
            MaterialButton more = ui.button(list, loading ? "Loading…" : "Load more (page " + (page + 1) + " of " + totalPages + ")",
                    Ui.Style.OUTLINED, v -> {
                        page++;
                        load(false);
                    });
            more.setEnabled(!loading);
            ((LinearLayout.LayoutParams) more.getLayoutParams()).setMargins(ui.dp(12), ui.dp(8), ui.dp(12), ui.dp(8));
        }
        ui.button(body, "Schedule a meeting", Ui.Style.FILLED, v -> activity.selectTab(R.id.tab_schedule));
        TextView spacer = ui.muted(body, "");
        spacer.setPadding(0, ui.dp(8), 0, 0);
    }

    private void meetingRow(LinearLayout list, JsonObject m) {
        String id = J.str(m, "meeting_id");
        boolean organizer = Format.isOrganizer(m);
        // Day and time in a fixed column, like the dashboard's meeting list.
        LinearLayout when = ui.column();
        LocalDateTime start = Format.parseApiDate(J.str(m, "meeting_at", "start_time"));
        TextView day = ui.text(when, start == null ? J.strOr(m, "—", "meeting_at") : Format.formatDay(start, LocalDate.now()));
        day.setTextSize(13);
        day.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        if (start != null) {
            ui.muted(when, Format.formatTime(start)).setTextSize(13);
        }
        when.setLayoutParams(new LinearLayout.LayoutParams(ui.dp(84), LinearLayout.LayoutParams.WRAP_CONTENT));
        when.setMinimumWidth(ui.dp(84));

        List<View> badges = new ArrayList<>();
        TextView length = ui.muted(null, Format.duration(m));
        length.setTextSize(13);
        badges.add(length);
        badges.add(organizer ? ui.badge("Organizer", Ui.Kind.SUCCESS) : ui.badge("Invited", Ui.Kind.VIOLET));
        if (Format.isRecurring(m)) {
            badges.add(ui.badge("Recurring", Ui.Kind.INFO));
        }
        List<View> trailing = new ArrayList<>();
        // Join is always one tap away, not hidden in the menu.
        if (tab != 3) {
            MaterialButton join = ui.button(null, "Join", Ui.Style.FILLED, v -> session.requestJoin(new Session.JoinRequest(id, J.str(m, "pcode"))));
            join.setMinWidth(0);
            join.setMinimumWidth(0);
            join.setPadding(ui.dp(14), 0, ui.dp(14), 0);
            trailing.add(join);
        }
        List<Object> menu = new ArrayList<>(Arrays.asList("View", (Runnable) () -> openDetails(id)));
        if (organizer) {
            if (tab == 0) {
                menu.addAll(Arrays.asList("Edit", (Runnable) () -> activity.open(new SchedulePage(activity, id))));
            }
            if (tab != 3) {
                menu.addAll(Arrays.asList("Archive", (Runnable) () -> archive(m)));
            }
            menu.addAll(Arrays.asList("!Delete", (Runnable) () -> delete(m)));
        } else if (tab == 0) {
            menu.addAll(Arrays.asList("Decline", (Runnable) () -> decline(m)));
        }
        trailing.add(ui.menuButton("Meeting actions", menu.toArray()));
        LinearLayout row = ui.listRow(list, when, J.strOr(m, "Untitled meeting", "topic", "meeting_name"), null, badges, trailing);
        row.setOnClickListener(v -> openDetails(id));
    }

    private void openDetails(String meetingId) {
        activity.open(new MeetingDetailsPage(activity, meetingId));
    }

    private void delete(JsonObject m) {
        String id = J.str(m, "meeting_id");
        ui.confirm("Delete meeting?", "Deletes \"" + J.str(m, "topic") + "\" (" + id + ") and its occurrences. This cannot be undone.",
                "Delete", true, () -> {
                    Map<String, Object> q = J.m("meeting_id", id);
                    call("meetings.deleteMeeting", q, c -> c.meetings().deleteMeeting(q), r -> {
                        ui.toast("Meeting deleted.");
                        load(true);
                    });
                });
    }

    /** Invitees decline a meeting they were invited to (meetings.cancelMeeting). Organizers archive or delete instead. */
    private void decline(JsonObject m) {
        ui.confirm("Decline this meeting?", "Tells the organizer you won't attend \"" + J.str(m, "topic") + "\".", "Decline", true, () -> {
            Map<String, Object> q = J.m("meeting_id", J.str(m, "meeting_id"));
            call("meetings.cancelMeeting", q, c -> c.meetings().cancelMeeting(q), r -> {
                ui.toast("Meeting declined.");
                load(true);
            });
        });
    }

    private void archive(JsonObject m) {
        ui.confirm("Archive this meeting?", "It moves to the Archived tab.", "Archive", false, () -> {
            // meeting_id is enough (the API also takes the row id); id is sent only when the list has it.
            Map<String, Object> q = J.m("meeting_id", J.str(m, "meeting_id"));
            if (!J.str(m, "id").isEmpty()) {
                q.put("id", J.str(m, "id"));
            }
            call("meetings.archiveMeeting", q, c -> c.meetings().archiveMeeting(q), r -> {
                ui.toast("Meeting archived.");
                load(true);
            });
        });
    }
}
