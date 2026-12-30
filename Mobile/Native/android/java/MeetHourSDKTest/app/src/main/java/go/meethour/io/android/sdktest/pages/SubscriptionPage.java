package go.meethour.io.android.sdktest.pages;

import android.text.InputType;
import android.widget.EditText;
import android.widget.LinearLayout;

import com.google.android.material.chip.ChipGroup;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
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
 * Subscription: the plan, its features, your subscriptions, and billing actions. Every action changes the real
 * subscription, so each one is behind a confirm dialog that says what happens.
 */
public class SubscriptionPage extends Page {
    private JsonObject mine;
    private JsonObject features;
    private final List<JsonObject> subscriptions = new ArrayList<>();
    private JsonObject refund;
    private Throwable error;
    private boolean loading;

    public SubscriptionPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Subscription";
    }

    @Override
    public String subtitle() {
        return "Your plan, licences and billing.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_credit_card;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("subscriptions.mySubscription", "account.getCurrentSubscriptionFeatures", "subscriptions.listUserSubscriptions",
                "subscriptions.refundPreview", "subscriptions.updateLicenceQuantity", "subscriptions.pauseSubscription",
                "subscriptions.resumeSubscription", "subscriptions.cancelSubscription", "subscriptions.cancelScheduledChange",
                "subscriptions.switchSubscription");
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        call("subscriptions.mySubscription", J.m(), c -> c.subscriptions().mySubscription(), r -> {
            mine = r;
            loading = false;
            render();
        }, e -> {
            error = e;
            loading = false;
            render();
        });
        call("account.getCurrentSubscriptionFeatures", J.m(), c -> c.account().getCurrentSubscriptionFeatures(), r -> {
            features = r;
            render();
        }, e -> {
        });
        call("subscriptions.listUserSubscriptions", J.m(), c -> c.subscriptions().listUserSubscriptions(), r -> {
            subscriptions.clear();
            subscriptions.addAll(J.list(r, "subscriptions", "user_subscriptions"));
            render();
        }, e -> {
        });
    }

    private JsonObject plan() {
        return J.obj(mine, "data.subscription", "subscription", "data");
    }

    @Override
    protected void build(LinearLayout body) {
        if (error != null) {
            errorAlert(body, error);
        }
        if (loading && mine == null) {
            ui.loading(body);
        }
        JsonObject plan = plan();
        ui.stats(body,
                "Plan", J.str(plan, "plan_name", "subscription_name", "name", "plan", "plan.name"),
                "Licences", J.str(plan, "quantity", "licence_quantity", "licenses", "total_licenses", "qty"),
                "Status", Format.humanize(J.str(plan, "status", "subscription_status")));
        LinearLayout card = ui.card(body, "Plan");
        kvFrom(card, plan);

        LinearLayout feat = ui.card(body, "Features");
        JsonObject fo = J.obj(features, "data.features", "features", "data");
        int n = 0;
        for (Map.Entry<String, JsonElement> e : fo.entrySet()) {
            if (e.getValue().isJsonPrimitive() && n++ < 30) {
                String v = e.getValue().getAsString();
                ui.kv(feat, Format.humanize(e.getKey()), e.getValue().getAsJsonPrimitive().isBoolean() || v.matches("[01]")
                        ? (J.truthy(e.getValue()) ? "Yes" : "No") : v);
            }
        }
        if (n == 0) {
            for (JsonObject f : J.list(features, "features")) {
                ui.kv(feat, J.str(f, "name", "feature", "value"), J.str(f, "value", "enabled", "status"));
                n++;
            }
        }
        if (n == 0) {
            ui.muted(feat, features == null ? "Loading…" : "No features listed.");
        }

        ui.label(body, "YOUR SUBSCRIPTIONS").setPadding(ui.dp(4), 0, 0, ui.dp(6));
        LinearLayout list = ui.listCard(body);
        if (subscriptions.isEmpty()) {
            ui.empty(list, "No other subscriptions.");
        }
        for (JsonObject s : subscriptions) {
            String id = J.str(s, "subscription_id", "id");
            ui.listRow(list, null, J.strOr(s, id, "plan_name", "subscription_name", "name"), "Subscription " + id,
                    Collections.singletonList(ui.badge(Format.humanize(J.strOr(s, "—", "status")), Ui.Kind.PRIMARY)),
                    Collections.singletonList(ui.menuButton("Subscription actions", "Switch to this", (Runnable) () -> ui.confirm(
                            "Switch subscription?", "Your active subscription becomes " + id + ". New meetings use its licences.",
                            "Switch", false, () -> act("subscriptions.switchSubscription", J.m("subscription_id", id))))));
        }

        LinearLayout actions = ui.card(body, "Billing actions");
        ui.alert(actions, "These change your real subscription and billing.", Ui.Kind.WARNING);
        EditText qty = ui.field(actions, "Licences", J.strOr(plan, "1", "quantity", "licence_quantity", "qty"), InputType.TYPE_CLASS_NUMBER);
        ui.button(actions, "Update licences", Ui.Style.OUTLINED, v -> {
            int q = parse(Ui.value(qty));
            ui.confirm("Change the number of licences?", "You'll have " + q + " licences. Your next invoice changes.", "Update", false,
                    () -> act("subscriptions.updateLicenceQuantity", J.m("qty", q)));
        });
        Ui.Dropdown months = ui.dropdown(actions, "Pause for", "1", "1", "1 month", "2", "2 months", "3", "3 months");
        ui.button(actions, "Pause subscription", Ui.Style.OUTLINED, v -> ui.confirm("Pause your subscription?",
                "Paid features stop for " + months.value() + " month(s), until it resumes.", "Pause", true,
                () -> act("subscriptions.pauseSubscription", J.m("months", parse(months.value())))));
        Ui.Dropdown when = ui.dropdown(actions, "Cancel", "end_of_term", "end_of_term", "At the end of the term", "immediately", "Immediately");
        ui.button(actions, "Cancel subscription", Ui.Style.DANGER, v -> ui.confirm("Cancel your subscription?",
                when.value().equals("immediately") ? "Paid features end now." : "Paid features end at the end of the term.", "Cancel subscription", true,
                () -> act("subscriptions.cancelSubscription", J.m("cancel_type", when.value()))));
        ChipGroup more = ui.flow(actions);
        ui.button(more, "Preview refund", Ui.Style.OUTLINED, v -> call("subscriptions.refundPreview", J.m(), c -> c.subscriptions().refundPreview(), r -> {
            refund = J.obj(r, "data");
            render();
        }));
        ui.button(more, "Resume", Ui.Style.OUTLINED, v -> ui.confirm("Resume your subscription?", "Billing restarts.", "Resume", false,
                () -> act("subscriptions.resumeSubscription", J.m())));
        ui.button(more, "Cancel scheduled change", Ui.Style.OUTLINED, v -> ui.confirm("Cancel the scheduled change?",
                "The plan change waiting for the next term is dropped.", "Cancel change", false,
                () -> act("subscriptions.cancelScheduledChange", J.m())));
        if (refund != null) {
            ui.label(actions, "Refund preview");
            kvFrom(actions, refund);
        }
    }

    private static int parse(String s) {
        try {
            return Math.max(1, Integer.parseInt(s.trim()));
        } catch (NumberFormatException e) {
            return 1;
        }
    }

    private void act(String method, Map<String, Object> q) {
        Session.SdkCall<JsonObject> sdk;
        switch (method) {
            case "subscriptions.updateLicenceQuantity":
                sdk = c -> c.subscriptions().updateLicenceQuantity(q);
                break;
            case "subscriptions.pauseSubscription":
                sdk = c -> c.subscriptions().pauseSubscription(q);
                break;
            case "subscriptions.resumeSubscription":
                sdk = c -> c.subscriptions().resumeSubscription();
                break;
            case "subscriptions.cancelSubscription":
                sdk = c -> c.subscriptions().cancelSubscription(q);
                break;
            case "subscriptions.cancelScheduledChange":
                sdk = c -> c.subscriptions().cancelScheduledChange();
                break;
            default:
                sdk = c -> c.subscriptions().switchSubscription(q);
        }
        call(method, q, sdk, r -> {
            ui.toast(J.strOr(r, "Done.", "message"));
            load();
        });
    }

    private void kvFrom(LinearLayout card, JsonObject o) {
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
            ui.muted(card, mine == null ? "Loading…" : "No data.");
        }
    }
}
