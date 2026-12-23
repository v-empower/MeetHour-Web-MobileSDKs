package go.meethour.io.android.sdktest.pages;

import android.widget.LinearLayout;

import com.google.android.material.materialswitch.MaterialSwitch;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.Format;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/** Notifications: the notification centre with unread badges, mark all read, and the notification settings. */
public class NotificationsPage extends Page {
    static final String[][] SETTINGS = {{"email_notification", "E-mail notifications"},
        {"participant_notify_email", "E-mail me when participants join"}, {"push_notification", "Push notifications"},
        {"sms_notification", "SMS notifications"}};

    private final List<JsonObject> items = new ArrayList<>();
    private boolean loading;
    private Throwable error;

    public NotificationsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Notifications";
    }

    @Override
    public String subtitle() {
        return "What Meet Hour has told you.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_notifications;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("notifications.notificationCentre", "notifications.markNotificationsRead", "notifications.saveNotificationSettings");
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        Map<String, Object> q = J.m("limit", 20, "page", 1);
        call("notifications.notificationCentre", q, c -> c.notifications().notificationCentre(q), r -> {
            items.clear();
            items.addAll(J.list(r, "notifications"));
            loading = false;
            render();
        }, e -> {
            loading = false;
            error = e;
            render();
        });
    }

    static boolean isUnread(JsonObject n) {
        return !J.truthy(J.at(n, "is_read")) && !J.truthy(J.at(n, "read_at")) && !J.truthy(J.at(n, "read"));
    }

    @Override
    protected void build(LinearLayout body) {
        if (error != null) {
            errorAlert(body, error);
        }
        List<Integer> unread = new ArrayList<>();
        for (JsonObject n : items) {
            if (isUnread(n)) {
                unread.add(J.integer(n, 0, "id"));
            }
        }
        LinearLayout head = ui.card(body, "Notification centre");
        ui.muted(head, unread.size() + " unread");
        ui.button(head, "Mark all read", Ui.Style.OUTLINED, v -> {
            Map<String, Object> q = J.m("ids", unread, "all", 1);
            call("notifications.markNotificationsRead", q, c -> c.notifications().markNotificationsRead(q), r -> {
                ui.toast(J.strOr(r, "Marked as read.", "message"));
                load();
            });
        }).setEnabled(!unread.isEmpty());

        LinearLayout list = ui.listCard(body);
        if (items.isEmpty() && loading) {
            ui.loading(list);
        } else if (items.isEmpty()) {
            ui.empty(list, "No notifications. Meet Hour's messages to you appear here.");
        }
        for (JsonObject n : items) {
            boolean isUnread = isUnread(n);
            ui.listRow(list, null, J.strOr(n, "Notification", "title", "subject", "type"),
                    J.str(n, "message", "body", "description") + "\n" + Format.formatWhen(J.str(n, "created_at", "date")),
                    Collections.singletonList(ui.badge(isUnread ? "Unread" : "Read", isUnread ? Ui.Kind.WARNING : Ui.Kind.MUTED)), null);
        }

        LinearLayout settings = ui.card(body, "Settings");
        JsonObject me = session.getUserDetails();
        Map<String, MaterialSwitch> switches = new LinkedHashMap<>();
        for (String[] s : SETTINGS) {
            switches.put(s[0], ui.switchRow(settings, s[1], J.truthy(J.at(me, s[0]))));
        }
        ui.button(settings, "Save settings", Ui.Style.FILLED, v -> {
            Map<String, Object> q = new LinkedHashMap<>();
            for (Map.Entry<String, MaterialSwitch> e : switches.entrySet()) {
                q.put(e.getKey(), e.getValue().isChecked() ? 1 : 0);
            }
            call("notifications.saveNotificationSettings", q, c -> c.notifications().saveNotificationSettings(q),
                    r -> ui.toast(J.strOr(r, "Settings saved.", "message")));
        });
    }
}
