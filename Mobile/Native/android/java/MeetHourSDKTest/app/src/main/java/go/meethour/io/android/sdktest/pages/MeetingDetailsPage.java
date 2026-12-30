package go.meethour.io.android.sdktest.pages;

import android.view.View;
import android.widget.LinearLayout;

import com.google.android.material.chip.ChipGroup;
import com.google.gson.JsonObject;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.Collections;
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
 * Meeting details: what the meeting is, who is invited, its occurrences. Organizers edit, archive or delete (and move
 * or delete occurrences); invitees decline (meetings.cancelMeeting, which the API refuses for the organizer).
 */
public class MeetingDetailsPage extends Page {
    private final String meetingId;
    private JsonObject response;
    private Throwable error;
    private boolean loading;

    public MeetingDetailsPage(MainActivity activity, String meetingId) {
        super(activity);
        this.meetingId = meetingId;
    }

    @Override
    public String title() {
        String topic = J.str(meeting(), "topic", "meeting_name");
        return topic.isEmpty() ? "Meeting details" : topic;
    }

    @Override
    public String subtitle() {
        return "Meeting " + meetingId + ": details, invitees and occurrences.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_event;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("meetings.viewMeeting", "meetings.archiveMeeting", "meetings.deleteMeeting", "meetings.cancelMeeting",
                "meetings.updateOccurrence", "meetings.deleteOccurrence");
    }

    private JsonObject meeting() {
        return J.obj(response, "meeting", "data.meeting");
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        Map<String, Object> q = J.m("meeting_id", meetingId);
        call("meetings.viewMeeting", q, c -> c.meetings().viewMeeting(q), r -> {
            response = r;
            loading = false;
            render();
        }, e -> {
            error = e;
            loading = false;
            render();
        });
    }

    @Override
    public void onReturn() {
        load();
    }

    @Override
    protected void build(LinearLayout body) {
        if (loading && response == null) {
            ui.loading(body);
        }
        if (error != null) {
            errorAlert(body, error);
        }
        if (response == null) {
            return;
        }
        JsonObject m = meeting();
        boolean organizer = Format.isOrganizer(m);
        LinearLayout card = ui.card(body, "Details");
        ChipGroup badges = ui.flow(card);
        badges.addView(organizer ? ui.badge("Organizer", Ui.Kind.SUCCESS) : ui.badge("Invited", Ui.Kind.VIOLET));
        badges.addView(ui.badge(Format.recurrence(m), Format.isRecurring(m) ? Ui.Kind.INFO : Ui.Kind.MUTED));
        ui.kvCopy(card, "Meeting ID", J.str(m, "meeting_id"));
        ui.kv(card, "Passcode", J.str(m, "passcode"));
        ui.kv(card, "Starts", Format.formatWhen(J.str(m, "start_time", "meeting_date")));
        ui.kv(card, "Time zone", J.str(m, "timezone"));
        ui.kv(card, "Duration", Format.duration(m));
        ui.kv(card, "Agenda", J.str(m, "agenda"));
        String link = J.str(m, "joinURL", "join_url", "meeting_link");
        if (!link.isEmpty()) {
            ui.kvCopy(card, "Join link", link);
        }
        ui.kv(card, "Organizer", J.str(response, "organizer.name", "organizer.email"));
        String[][] tools = {{"Whiteboard", "WHITE_BOARD"}, {"LivePad", "LIVEPAD"}, {"Presentation mode", "PRESENTATION_MODE"},
            {"Share audio", "SHARE_AUDIO"}, {"Share video", "SHARE_VIDEO"}, {"Guest join", "ALLOW_GUEST"}, {"Lobby", "ENABLE_LOBBY"},
            {"Join anytime", "JOIN_ANYTIME"}};
        for (String[] t : tools) {
            ui.kv(card, t[0], Format.onOff(J.at(m, "settings"), t[1]));
        }
        ui.button(card, "Join", Ui.Style.FILLED, v -> session.requestJoin(new Session.JoinRequest(meetingId, J.str(m, "pcode"))));
        ChipGroup actions = ui.flow(card);
        ui.button(actions, "Analytics", Ui.Style.OUTLINED, v -> activity.open(new AnalyticsPage(activity, meetingId)));
        if (organizer) {
            ui.button(actions, "Edit", Ui.Style.OUTLINED, v -> activity.open(new SchedulePage(activity, meetingId)));
            ui.button(actions, "Archive", Ui.Style.OUTLINED, v -> archive(m));
            ui.button(actions, "Delete", Ui.Style.DANGER, v -> delete());
        } else {
            ui.button(actions, "Decline", Ui.Style.DANGER, v -> decline(null));
        }

        List<JsonObject> attendees = J.list(response, "meeting_attendees");
        LinearLayout people = ui.card(body, "Invitees");
        if (attendees.isEmpty()) {
            ui.muted(people, "No invitees.");
        }
        for (JsonObject a : attendees) {
            String name = (J.str(a, "first_name", "firstname", "name") + " " + J.str(a, "last_name", "lastname")).trim();
            List<View> badge = J.truthy(J.at(a, "is_host")) ? Collections.singletonList(ui.badge("Moderator", Ui.Kind.PRIMARY)) : null;
            LinearLayout row = ui.listRow(people, ui.avatar(Format.initials(name.isEmpty() ? J.str(a, "email") : name)),
                    name.isEmpty() ? J.str(a, "email") : name, J.str(a, "email"), badge, null);
            row.setPadding(0, ui.dp(8), 0, ui.dp(8));
        }

        List<JsonObject> occurrences = J.list(response, "occurrences");
        if (Format.isRecurring(m) || occurrences.size() > 1) {
            LinearLayout occ = ui.card(body, "Occurrences");
            if (occurrences.isEmpty()) {
                ui.muted(occ, "No occurrences left.");
            }
            for (JsonObject o : occurrences) {
                String oid = J.str(o, "occurrence_id", "id");
                Object[] items = organizer
                        ? new Object[] {"Edit this occurrence", (Runnable) () -> editOccurrence(o), "!Delete this occurrence", (Runnable) () -> deleteOccurrence(oid)}
                        : new Object[] {"Decline this occurrence", (Runnable) () -> decline(oid)};
                LinearLayout row = ui.listRow(occ, null, Format.formatWhen(J.str(o, "meeting_at", "start_time", "occurrence_date")),
                        "Occurrence " + J.strOr(o, oid, "occurrence"), null, Collections.singletonList(ui.menuButton("Occurrence actions", items)));
                row.setPadding(0, ui.dp(6), 0, ui.dp(6));
            }
        }
    }

    private void archive(JsonObject m) {
        ui.confirm("Archive this meeting?", "It moves to the Archived tab.", "Archive", false, () -> {
            // meeting_id is enough (the API also takes the row id); id is sent only when the list has it.
            Map<String, Object> q = J.m("meeting_id", meetingId);
            if (!J.str(m, "id").isEmpty()) {
                q.put("id", J.str(m, "id"));
            }
            call("meetings.archiveMeeting", q, c -> c.meetings().archiveMeeting(q), r -> {
                ui.toast("Meeting archived.");
                activity.goBack();
            });
        });
    }

    private void delete() {
        ui.confirm("Delete meeting?", "Deletes " + meetingId + " and all its occurrences. This cannot be undone.", "Delete", true, () -> {
            Map<String, Object> q = J.m("meeting_id", meetingId);
            call("meetings.deleteMeeting", q, c -> c.meetings().deleteMeeting(q), r -> {
                ui.toast("Meeting deleted.");
                activity.goBack();
            });
        });
    }

    private void decline(String occurrenceId) {
        ui.confirm(occurrenceId == null ? "Decline this meeting?" : "Decline this occurrence?",
                occurrenceId == null ? "Tells the organizer you won't attend " + meetingId + "." : "Tells the organizer you won't attend this occurrence.",
                "Decline", true, () -> {
                    Map<String, Object> q = J.m("meeting_id", meetingId);
                    if (occurrenceId != null) {
                        q.put("occurrence_id", occurrenceId);
                    }
                    call("meetings.cancelMeeting", q, c -> c.meetings().cancelMeeting(q), r -> {
                        ui.toast("Declined.");
                        load();
                    });
                });
    }

    private void deleteOccurrence(String occurrenceId) {
        ui.confirm("Delete this occurrence?", "Removes this occurrence from the series. The other occurrences stay.", "Delete", true, () -> {
            Map<String, Object> q = J.m("meeting_id", meetingId, "occurrence_id", occurrenceId);
            call("meetings.deleteOccurrence", q, c -> c.meetings().deleteOccurrence(q), r -> {
                ui.toast("Occurrence deleted.");
                load();
            });
        });
    }

    /** Moves one occurrence: a date, then a time, sent as meeting_date / meeting_time / meeting_meridiem. */
    private void editOccurrence(JsonObject occurrence) {
        LocalDateTime current = Format.parseApiDate(J.str(occurrence, "meeting_at", "start_time"));
        LocalDateTime base = current == null || current.isBefore(LocalDateTime.now()) ? LocalDateTime.now() : current;
        ui.pickDate(base.toLocalDate(), date -> ui.pickTime(LocalTime.of(base.getHour(), base.getMinute()), time -> {
            String[] t = Format.time12(time.getHour(), time.getMinute());
            Map<String, Object> q = J.m("meeting_id", meetingId, "occurrence_id", J.str(occurrence, "occurrence_id", "id"),
                    "meeting_date", Format.dmy(date), "meeting_time", t[0], "meeting_meridiem", t[1],
                    "timezone", J.strOr(meeting(), "UTC", "timezone"));
            call("meetings.updateOccurrence", q, c -> c.meetings().updateOccurrence(q), r -> {
                ui.toast("Occurrence moved.");
                load();
            });
        }));
    }
}
