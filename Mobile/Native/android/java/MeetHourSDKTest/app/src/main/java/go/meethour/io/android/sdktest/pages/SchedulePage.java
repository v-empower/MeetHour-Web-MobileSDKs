package go.meethour.io.android.sdktest.pages;

import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.widget.EditText;
import android.widget.LinearLayout;

import com.google.android.material.chip.Chip;
import com.google.android.material.chip.ChipGroup;
import com.google.gson.JsonObject;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.function.Consumer;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/**
 * Schedule: a meeting in numbered sections (1 Basics, 2 When, 3 People, 4 Meeting tools). The same form edits a
 * meeting (meetings.editMeeting) when it is opened with a meeting ID.
 */
public class SchedulePage extends Page {
    private static final String[] WEEKDAYS = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};

    private final String editingId;
    private String name = "";
    private String passcode = String.valueOf(100000 + new Random().nextInt(900000));
    private String agenda = "";
    private LocalDate date;
    private LocalTime time;
    private String durationHr = "1";
    private String durationMin = "0";
    private String timezone = ZoneId.systemDefault().getId();
    private String recurrence = "";
    private String interval = "1";
    private String endBy = "END_DATETIME";
    private LocalDate endDate;
    private String endTimes = "5";
    private final Set<Integer> weekdays = new LinkedHashSet<>();
    private String monthDay = "1";
    private final Set<Integer> attend = new LinkedHashSet<>();
    private final Set<Integer> hosts = new LinkedHashSet<>();
    private boolean whiteboard = true;
    private boolean livepad = true;
    private boolean presentation = true;
    private boolean shareAudio = true;
    private boolean shareVideo = true;
    private boolean guestJoin = true;
    private boolean lobby;
    private boolean joinAnytime = true;
    private boolean calendarInvite = true;
    private String storage = "Local";

    private final List<String> timezones = new ArrayList<>();
    private final List<JsonObject> contacts = new ArrayList<>();
    private boolean saving;
    private boolean loadingMeeting;
    private Throwable error;
    private JsonObject created;

    public SchedulePage(MainActivity activity, String editingId) {
        super(activity);
        this.editingId = editingId;
        LocalDateTime start = LocalDateTime.now().plusHours(1).withMinute(0);
        date = start.toLocalDate();
        time = start.toLocalTime().withSecond(0).withNano(0);
        endDate = date.plusMonths(1);
    }

    @Override
    public String title() {
        return editingId == null ? "Schedule" : "Edit meeting";
    }

    @Override
    public String subtitle() {
        return editingId == null ? "Create a meeting now, or schedule one for later." : "Edit meeting " + editingId + " and save it.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_event;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("utility.getTimezones", "contacts.listContacts", "meetings.scheduleMeeting", "meetings.editMeeting",
                "meetings.viewMeeting");
    }

    @Override
    protected void load() {
        call("utility.getTimezones", J.m(), c -> c.utility().getTimezones(), res -> {
            timezones.clear();
            for (JsonObject t : J.list(res, "timezones")) {
                String v = J.str(t, "value", "tz", "timezone", "name");
                if (!v.isEmpty() && !timezones.contains(v)) {
                    timezones.add(v);
                }
            }
            if (!timezones.isEmpty() && !timezones.contains(timezone)) {
                timezone = timezones.contains("UTC") ? "UTC" : timezones.get(0);
            }
            render();
        }, e -> {
            error = e;
            render();
        });
        Map<String, Object> cq = J.m("exclude_hosts", 0, "limit", 100, "page", 1);
        call("contacts.listContacts", cq, c -> c.contacts().listContacts(cq), res -> {
            contacts.clear();
            contacts.addAll(J.list(res, "contacts"));
            render();
        }, e -> {
            // Scheduling works without contacts; the People section says so.
        });
        if (editingId != null) {
            loadMeeting();
        }
    }

    private void loadMeeting() {
        loadingMeeting = true;
        Map<String, Object> q = J.m("meeting_id", editingId);
        call("meetings.viewMeeting", q, c -> c.meetings().viewMeeting(q), res -> {
            JsonObject m = J.obj(res, "meeting", "data.meeting");
            JsonObject settings = J.obj(m, "settings");
            name = J.str(m, "topic", "meeting_name");
            passcode = J.str(m, "passcode");
            agenda = J.str(m, "agenda");
            LocalDateTime st = Format.parseApiDate(J.str(m, "start_time"));
            if (st != null) {
                date = st.toLocalDate();
                time = st.toLocalTime();
            }
            timezone = J.strOr(m, timezone, "timezone");
            int minutes = Format.minutes(m);
            durationHr = String.valueOf(minutes / 60);
            durationMin = String.valueOf(minutes % 60 / 15 * 15);
            // Keep the recurrence: an edit without it turns the series into a one-time meeting.
            if (Format.isRecurring(m)) {
                recurrence = Format.recurrence(m).toLowerCase(java.util.Locale.ROOT);
                interval = J.strOr(m, "1", "repeat_interval");
                if (!J.str(m, "end_times").isEmpty()) {
                    endBy = "END_TIMES";
                    endTimes = J.str(m, "end_times");
                } else {
                    LocalDateTime end = Format.parseApiDate(J.str(m, "end_date_time"));
                    if (end != null) {
                        endDate = end.toLocalDate();
                    }
                }
                monthDay = J.strOr(m, monthDay, "monthly_day");
                for (String d : J.str(m, "weekly_days").split(",")) {
                    try {
                        weekdays.add(Integer.parseInt(d.trim()));
                    } catch (NumberFormatException ignored) {
                        // skip
                    }
                }
            }
            for (JsonObject a : J.list(res, "meeting_attendees")) {
                int id = J.integer(a, -1, "contact_id", "usercontact_id", "id");
                if (id > 0) {
                    (J.truthy(J.at(a, "is_host")) ? hosts : attend).add(id);
                }
            }
            whiteboard = "On".equals(Format.onOff(settings, "WHITE_BOARD"));
            livepad = "On".equals(Format.onOff(settings, "LIVEPAD"));
            presentation = "On".equals(Format.onOff(settings, "PRESENTATION_MODE"));
            shareAudio = "On".equals(Format.onOff(settings, "SHARE_AUDIO"));
            shareVideo = "On".equals(Format.onOff(settings, "SHARE_VIDEO"));
            guestJoin = "On".equals(Format.onOff(settings, "ALLOW_GUEST"));
            lobby = "On".equals(Format.onOff(settings, "ENABLE_LOBBY"));
            joinAnytime = "On".equals(Format.onOff(settings, "JOIN_ANYTIME"));
            loadingMeeting = false;
            render();
        }, e -> {
            loadingMeeting = false;
            error = e;
            render();
        });
    }

    private void bind(EditText input, Consumer<String> setter) {
        input.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {
            }

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
            }

            @Override
            public void afterTextChanged(Editable s) {
                setter.accept(s.toString());
            }
        });
    }

    @Override
    protected void build(LinearLayout body) {
        if (created != null) {
            success(body);
            return;
        }
        if (loadingMeeting) {
            ui.loading(body);
            return;
        }
        if (error != null) {
            errorAlert(body, error);
        }

        LinearLayout basics = ui.card(body, null);
        ui.section(basics, 1, "Basics");
        bind(ui.field(basics, "Meeting name", name), v -> name = v);
        bind(ui.field(basics, "Passcode (at least 6 characters)", passcode, InputType.TYPE_CLASS_TEXT), v -> passcode = v);
        bind(ui.field(basics, "Agenda (optional)", agenda, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES), v -> agenda = v);

        LinearLayout when = ui.card(body, null);
        ui.section(when, 2, "When");
        ui.pickerField(when, "Date", Format.dmy(date), v -> ui.pickDate(date, d -> {
            date = d;
            render();
        }));
        ui.pickerField(when, "Time", Format.formatTime(date.atTime(time)), v -> ui.pickTime(time, t -> {
            time = t;
            render();
        }));
        List<String> hours = new ArrayList<>();
        List<String> hourLabels = new ArrayList<>();
        for (int h = 0; h <= 12; h++) {
            hours.add(String.valueOf(h));
            hourLabels.add(h + " h");
        }
        LinearLayout durRow = ui.row();
        when.addView(durRow);
        Ui.Dropdown hr = ui.dropdown(durRow, "Hours", hours, hourLabels, durationHr);
        hr.setOnChange(() -> durationHr = hr.value());
        Ui.Dropdown mn = ui.dropdown(durRow, "Minutes", durationMin, "0", "0 min", "15", "15 min", "30", "30 min", "45", "45 min");
        mn.setOnChange(() -> durationMin = mn.value());
        for (int i = 0; i < durRow.getChildCount(); i++) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1);
            lp.leftMargin = i == 0 ? 0 : ui.dp(8);
            durRow.getChildAt(i).setLayoutParams(lp);
        }
        List<String> tz = timezones.isEmpty() ? Arrays.asList(timezone) : timezones;
        Ui.Dropdown zone = ui.dropdown(when, timezones.isEmpty() ? "Time zone (loading…)" : "Time zone", tz, tz, timezone);
        zone.setOnChange(() -> timezone = zone.value());

        Ui.Dropdown repeat = ui.dropdown(when, "Repeats", recurrence, "", "Does not repeat", "daily", "Daily", "weekly", "Weekly", "monthly", "Monthly");
        repeat.setOnChange(() -> {
            recurrence = repeat.value();
            render();
        });
        if (!recurrence.isEmpty()) {
            bind(ui.field(when, "Every (1–15)", interval, InputType.TYPE_CLASS_NUMBER), v -> interval = v);
            if (recurrence.equals("weekly")) {
                ui.label(when, "On these days");
                ChipGroup days = ui.flow(when);
                for (int i = 0; i < 7; i++) {
                    int day = i + 1;
                    Chip c = ui.chip(days, WEEKDAYS[i], weekdays.contains(day), R.color.mh_primary_soft, R.color.mh_primary);
                    c.setOnCheckedChangeListener((b, on) -> {
                        if (on) {
                            weekdays.add(day);
                        } else {
                            weekdays.remove(day);
                        }
                    });
                }
            }
            if (recurrence.equals("monthly")) {
                bind(ui.field(when, "Day of the month", monthDay, InputType.TYPE_CLASS_NUMBER), v -> monthDay = v);
            }
            Ui.Dropdown ends = ui.dropdown(when, "Ends", endBy, "END_DATETIME", "On a date", "END_TIMES", "After a number of times");
            ends.setOnChange(() -> {
                endBy = ends.value();
                render();
            });
            if (endBy.equals("END_TIMES")) {
                bind(ui.field(when, "Times", endTimes, InputType.TYPE_CLASS_NUMBER), v -> endTimes = v);
            } else {
                ui.pickerField(when, "End date", Format.dmy(endDate), v -> ui.pickDate(endDate, d -> {
                    endDate = d;
                    render();
                }));
            }
            ui.muted(when, "Weekly needs at least one day. An end date can be at most 3 months ahead.").setPadding(0, ui.dp(6), 0, 0);
        }

        LinearLayout people = ui.card(body, null);
        ui.section(people, 3, "People");
        if (contacts.isEmpty()) {
            ui.muted(people, "No contacts yet. Add some on the Contacts page to invite them.").setPadding(0, ui.dp(8), 0, 0);
        } else {
            ui.muted(people, attend.size() + " participants, " + hosts.size() + " moderators chosen.").setPadding(0, ui.dp(8), 0, 0);
            ChipGroup pick = ui.flow(people);
            ui.button(pick, "Choose participants", Ui.Style.OUTLINED, v -> chooseContacts("Participants", attend));
            ui.button(pick, "Choose moderators", Ui.Style.OUTLINED, v -> chooseContacts("Moderators", hosts));
        }
        ui.label(people, "Options");
        ui.checkbox(people, "Guests can join without an account", guestJoin).setOnCheckedChangeListener((b, on) -> guestJoin = on);
        ui.checkbox(people, "Lobby (moderators admit people)", lobby).setOnCheckedChangeListener((b, on) -> lobby = on);
        ui.checkbox(people, "Join any time before the host", joinAnytime).setOnCheckedChangeListener((b, on) -> joinAnytime = on);
        ui.checkbox(people, "Send a calendar invite", calendarInvite).setOnCheckedChangeListener((b, on) -> calendarInvite = on);

        LinearLayout tools = ui.card(body, null);
        ui.section(tools, 4, "Meeting tools");
        ChipGroup chips = ui.flow(tools);
        ui.chip(chips, "Whiteboard", whiteboard, R.color.mh_light, R.color.mh_deep).setOnCheckedChangeListener((b, on) -> whiteboard = on);
        ui.chip(chips, "LivePad", livepad, R.color.mh_light, R.color.mh_deep).setOnCheckedChangeListener((b, on) -> livepad = on);
        ui.chip(chips, "Presentation mode", presentation, R.color.mh_warning_soft, R.color.mh_warning).setOnCheckedChangeListener((b, on) -> presentation = on);
        ui.chip(chips, "Share audio", shareAudio, R.color.mh_success_soft, R.color.mh_success).setOnCheckedChangeListener((b, on) -> shareAudio = on);
        ui.chip(chips, "Share video", shareVideo, R.color.mh_violet_soft, R.color.mh_violet).setOnCheckedChangeListener((b, on) -> shareVideo = on);
        ui.muted(tools, "Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video.")
                .setPadding(0, ui.dp(8), 0, 0);
        Ui.Dropdown store = ui.dropdown(tools, "Recording storage", storage, "Local", "Meet Hour cloud", "Dropbox", "Dropbox",
                "OneDrive", "OneDrive", "Custom", "Custom (S3)");
        store.setOnChange(() -> storage = store.value());

        ui.button(body, saving ? "Saving…" : editingId == null ? "Schedule meeting" : "Save meeting", Ui.Style.FILLED, v -> submit())
                .setEnabled(!saving);
    }

    private void chooseContacts(String title, Set<Integer> chosen) {
        String[] labels = new String[contacts.size()];
        boolean[] checked = new boolean[contacts.size()];
        for (int i = 0; i < contacts.size(); i++) {
            JsonObject c = contacts.get(i);
            String n = (J.str(c, "firstname", "first_name") + " " + J.str(c, "lastname", "last_name")).trim();
            labels[i] = n.isEmpty() ? J.str(c, "email") : n + " (" + J.str(c, "email") + ")";
            checked[i] = chosen.contains(J.integer(c, -1, "id"));
        }
        new com.google.android.material.dialog.MaterialAlertDialogBuilder(activity)
                .setTitle(title)
                .setMultiChoiceItems(labels, checked, (d, which, on) -> checked[which] = on)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Done", (d, w) -> {
                    chosen.clear();
                    for (int i = 0; i < contacts.size(); i++) {
                        if (checked[i]) {
                            chosen.add(J.integer(contacts.get(i), -1, "id"));
                        }
                    }
                    render();
                })
                .show();
    }

    /** The scheduleMeeting / editMeeting body. */
    Map<String, Object> body() {
        String[] t = Format.time12(time.getHour(), time.getMinute());
        Map<String, Object> b = J.m("meeting_name", name.trim(), "passcode", passcode.trim(), "agenda", agenda.trim(),
                "meeting_date", Format.dmy(date), "meeting_time", t[0], "meeting_meridiem", t[1],
                "duration_hr", parse(durationHr, 1), "duration_min", parse(durationMin, 0), "timezone", timezone,
                "attend", new ArrayList<>(attend), "hostusers", new ArrayList<>(hosts),
                "send_calendar_invite", calendarInvite ? 1 : 0, "is_show_portal", 1, "default_recording_storage", storage);
        List<String> options = new ArrayList<>();
        if (guestJoin) {
            options.add("ALLOW_GUEST");
        }
        if (lobby) {
            options.add("ENABLE_LOBBY");
        }
        if (joinAnytime) {
            options.add("JOIN_ANYTIME");
        }
        if (whiteboard) {
            options.add("WHITE_BOARD");
        }
        if (livepad) {
            options.add("LIVEPAD");
        }
        b.put("options", options);
        b.put("presentation_mode", presentation ? 1 : 0);
        b.put("share_audio", shareAudio ? 1 : 0);
        b.put("share_video", shareVideo ? 1 : 0);
        if (!recurrence.isEmpty()) {
            b.put("is_recurring", 1);
            b.put("recurring_type", recurrence);
            b.put("repeat_interval", parse(interval, 1));
            b.put("endBy", endBy);
            if (endBy.equals("END_TIMES")) {
                b.put("end_times", parse(endTimes, 5));
            } else {
                b.put("end_date_time", Format.dmy(endDate));
            }
            if (recurrence.equals("weekly")) {
                b.put("weeklyWeekDays", new ArrayList<>(weekdays));
            }
            if (recurrence.equals("monthly")) {
                b.put("monthlyBy", "BYMONTHDAY");
                b.put("monthlyByDay", parse(monthDay, 1));
            }
        }
        return b;
    }

    private static int parse(String s, int fallback) {
        try {
            return Integer.parseInt(s.trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private void submit() {
        if (name.trim().isEmpty()) {
            ui.toast("Enter a meeting name.");
            return;
        }
        if (editingId == null && passcode.trim().length() < 6) {
            ui.toast("The passcode needs at least 6 characters.");
            return;
        }
        if (recurrence.equals("weekly") && weekdays.isEmpty()) {
            ui.toast("Choose at least one day for a weekly meeting.");
            return;
        }
        Map<String, Object> b = body();
        saving = true;
        error = null;
        render();
        Session.Callback<JsonObject> done = res -> {
            saving = false;
            created = res;
            render();
        };
        Session.Callback<Throwable> failed = e -> {
            saving = false;
            error = e;
            render();
        };
        if (editingId != null) {
            b.put("meeting_id", editingId);
            call("meetings.editMeeting", b, c -> c.meetings().editMeeting(b), done, failed);
        } else {
            call("meetings.scheduleMeeting", b, c -> c.meetings().scheduleMeeting(b), done, failed);
        }
    }

    /** Success card: name, meeting ID, passcode, join link and "Choose how to join". */
    private void success(LinearLayout body) {
        JsonObject d = J.obj(created, "data", "meeting");
        String id = J.strOr(d, editingId == null ? J.str(created, "meeting_id") : editingId, "meeting_id");
        LinearLayout card = ui.card(body, null);
        ui.alert(card, editingId == null ? "Meeting scheduled. Share the link or choose how to join." : "Meeting updated.", Ui.Kind.SUCCESS);
        ui.kv(card, "Meeting name", J.strOr(d, name, "topic", "meeting_name"));
        ui.kvCopy(card, "Meeting ID", id);
        ui.kv(card, "Passcode", J.strOr(d, passcode, "passcode"));
        String link = J.str(d, "joinURL", "join_url", "meeting_link");
        if (link.isEmpty() && !id.isEmpty()) {
            link = go.meethour.io.android.sdktest.BuildConfig.MEETHOUR_SERVER_URL + "/" + id
                    + (J.str(d, "pcode").isEmpty() ? "" : "?pcode=" + J.str(d, "pcode"));
        }
        ui.kvCopy(card, "Join link", link);
        ui.button(card, "Choose how to join", Ui.Style.FILLED, v -> session.requestJoin(new Session.JoinRequest(id, J.str(d, "pcode"))));
        ChipGroup more = ui.flow(card);
        ui.button(more, "View meeting", Ui.Style.OUTLINED, v -> activity.open(new MeetingDetailsPage(activity, id)));
        ui.button(more, "Schedule another", Ui.Style.OUTLINED, v -> {
            created = null;
            name = "";
            agenda = "";
            passcode = String.valueOf(100000 + new Random().nextInt(900000));
            render();
        });
    }
}
