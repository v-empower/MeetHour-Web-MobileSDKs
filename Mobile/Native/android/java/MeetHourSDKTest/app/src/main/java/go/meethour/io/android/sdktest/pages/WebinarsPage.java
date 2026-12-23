package go.meethour.io.android.sdktest.pages;

import android.text.InputType;
import android.view.View;
import android.widget.LinearLayout;

import com.google.gson.JsonObject;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.Forms;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/**
 * Webinars: the list and the schedule form. Webinars need the Webinar plan: without it the API's message shows as a
 * warning with an upgrade link. Opening a webinar shows its tabs ({@link WebinarDetailsPage}).
 */
public class WebinarsPage extends Page {
    private final List<JsonObject> webinars = new ArrayList<>();
    private boolean loading;
    private Throwable error;
    private boolean showForm;
    private boolean saving;

    private String title = "";
    private String timezone = ZoneId.systemDefault().getId();
    private LocalDateTime start = LocalDateTime.now().plusDays(1).withMinute(0).withSecond(0).withNano(0);
    private LocalDateTime end = start.plusHours(1);
    private String people = "";
    private String videoUrl = "";
    private String mode = "none";
    private String capacity = "";
    private String externalUrl = "";
    private boolean visitors = true;
    private boolean notify;

    public WebinarsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Webinars";
    }

    @Override
    public String subtitle() {
        return "Webinars with registration, panelists and an audience.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_live_tv;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("webinars.listWebinars", "webinars.scheduleWebinar", "webinars.deleteWebinar");
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        call("webinars.listWebinars", J.m(), c -> c.webinars().listWebinars(), r -> {
            webinars.clear();
            webinars.addAll(J.list(r, "schedules", "webinars"));
            loading = false;
            render();
        }, e -> {
            loading = false;
            error = e;
            render();
        });
    }

    @Override
    public void onReturn() {
        load();
    }

    @Override
    protected void build(LinearLayout body) {
        if (error != null) {
            if (Session.isPlanError(error)) {
                LinearLayout a = ui.alert(body, "Webinars need the Webinar plan. " + Session.describeError(error), Ui.Kind.WARNING);
                ui.button(a, "Upgrade in the portal", Ui.Style.TEXT, v -> activity.openUrl("https://portal.meethour.io/customer/subscription"));
                return;
            }
            errorAlert(body, error);
        }
        LinearLayout list = ui.listCard(body);
        if (webinars.isEmpty() && loading) {
            ui.loading(list);
        } else if (webinars.isEmpty()) {
            ui.empty(list, "No webinars yet. Schedule one below.");
        }
        for (JsonObject w : webinars) {
            String room = J.str(w, "room", "meeting_id");
            View menu = ui.menuButton("Webinar actions", "Open", (Runnable) () -> open(w), "!Delete", (Runnable) () -> delete(room));
            LinearLayout row = ui.listRow(list, null, J.strOr(w, room, "title", "topic"),
                    Format.formatWhen(J.str(w, "startAt", "start_at", "start_time")) + " → " + Format.formatWhen(J.str(w, "endAt", "end_at", "end_time")),
                    Collections.singletonList(ui.badge(room, Ui.Kind.MUTED)), Collections.singletonList(menu));
            row.setOnClickListener(v -> open(w));
        }
        if (!showForm) {
            ui.button(body, "Schedule a webinar", Ui.Style.FILLED, v -> {
                showForm = true;
                render();
            });
            return;
        }
        scheduleForm(body);
    }

    private void open(JsonObject w) {
        activity.open(new WebinarDetailsPage(activity, J.str(w, "room", "meeting_id"), J.str(w, "title", "topic")));
    }

    private void delete(String room) {
        ui.confirm("Delete this webinar?", "People with links can no longer join.", "Delete", true, () -> {
            Map<String, Object> q = J.m("room", room);
            call("webinars.deleteWebinar", q, c -> c.webinars().deleteWebinar(q), r -> {
                ui.toast("Webinar deleted.");
                load();
            });
        });
    }

    private void scheduleForm(LinearLayout body) {
        LinearLayout f = ui.card(body, "Schedule a webinar");
        Ui.onText(ui.field(f, "Title", title), v -> title = v);
        Ui.onText(ui.field(f, "Time zone", timezone, InputType.TYPE_CLASS_TEXT), v -> timezone = v);
        ui.pickerField(f, "Starts", Format.formatWhen(Format.apiDateTime(start)), v -> pickDateTime(start, d -> {
            start = d;
            if (!end.isAfter(start)) {
                end = start.plusHours(1);
            }
        }));
        ui.pickerField(f, "Ends", Format.formatWhen(Format.apiDateTime(end)), v -> pickDateTime(end, d -> end = d));
        Ui.onText(ui.field(f, "People (one per line: name, e-mail, role)", people,
                InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE), v -> people = v);
        ui.muted(f, "Roles: moderator, panelist, presenter, participant, visitor.");
        Ui.onText(ui.field(f, "Video URL (optional, plays instead of a live stage)", videoUrl,
                InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI), v -> videoUrl = v);
        ui.label(f, "Registration");
        Ui.Dropdown reg = ui.dropdown(f, "Registration", mode, "none", "No registration", "page", "Meet Hour registration page",
                "external", "External registration");
        reg.setOnChange(() -> {
            mode = reg.value();
            render();
        });
        if (!mode.equals("none")) {
            Ui.onText(ui.field(f, "Capacity (empty for no limit)", capacity, InputType.TYPE_CLASS_NUMBER), v -> capacity = v);
        }
        if (mode.equals("external")) {
            Ui.onText(ui.field(f, "External registration URL", externalUrl, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI),
                    v -> externalUrl = v);
        }
        ui.checkbox(f, "Audience (visitors watch without joining the stage)", visitors).setOnCheckedChangeListener((b, on) -> visitors = on);
        ui.checkbox(f, "Notify people (e-mail their role links)", notify).setOnCheckedChangeListener((b, on) -> notify = on);
        ui.button(f, saving ? "Scheduling…" : "Schedule webinar", Ui.Style.FILLED, v -> submit()).setEnabled(!saving);
    }

    private void pickDateTime(LocalDateTime current, java.util.function.Consumer<LocalDateTime> onPick) {
        ui.pickDate(current.toLocalDate(), d -> ui.pickTime(current.toLocalTime(), t -> {
            onPick.accept(d.atTime(t));
            render();
        }));
    }

    /** The scheduleWebinar body. */
    Map<String, Object> body() {
        Map<String, Object> q = J.m("title", title, "topic", title, "startAt", Format.apiDateTime(start), "endAt", Format.apiDateTime(end),
                "timezone", timezone.isEmpty() ? "UTC" : timezone, "setup", J.m("visitors", visitors), "notify", notify);
        if (visitors) {
            q.put("visitorsToggleMode", "new-guests-only");
        }
        List<Map<String, Object>> list = Forms.parsePeople(people);
        if (!list.isEmpty()) {
            q.put("people", list);
        }
        if (!videoUrl.isEmpty()) {
            q.put("videoSource", "url");
            q.put("videoUrl", videoUrl);
        }
        Map<String, Object> reg = J.m("mode", mode);
        if (!capacity.isEmpty()) {
            try {
                reg.put("capacity", Integer.parseInt(capacity));
            } catch (NumberFormatException ignored) {
                // left out
            }
        }
        if (mode.equals("external")) {
            reg.put("external_url", externalUrl);
        }
        q.put("registration", reg);
        return q;
    }

    private void submit() {
        if (title.isEmpty()) {
            ui.toast("Enter a title.");
            return;
        }
        Map<String, Object> q = body();
        saving = true;
        render();
        call("webinars.scheduleWebinar", q, c -> c.webinars().scheduleWebinar(q), r -> {
            saving = false;
            showForm = false;
            String room = J.str(r, "room", "data.room", "meeting.meeting_id", "data.meeting_id");
            ui.toast(J.strOr(r, "Webinar scheduled.", "message"));
            load();
            if (!room.isEmpty()) {
                activity.open(new WebinarDetailsPage(activity, room, title));
            }
        }, e -> {
            saving = false;
            error = e;
            render();
        });
    }
}
