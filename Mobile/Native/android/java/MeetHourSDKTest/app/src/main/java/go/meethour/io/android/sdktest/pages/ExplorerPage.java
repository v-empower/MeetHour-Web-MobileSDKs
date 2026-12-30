package go.meethour.io.android.sdktest.pages;

import android.graphics.Typeface;
import android.text.InputType;
import android.widget.EditText;
import android.widget.LinearLayout;

import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.ApiCall;
import go.meethour.io.android.sdktest.core.J;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;
import go.meethour.io.javasdk.Endpoint;
import go.meethour.io.javasdk.Endpoints;

/**
 * API Explorer: any endpoint from the Java SDK's endpoint table, called with {@code client.call(name, body)}, with the
 * raw request and response. The auth endpoints need the client secret, which stays on your backend.
 */
public class ExplorerPage extends Page {
    private String name = "upcomingMeetings";
    private String body;
    private boolean sending;
    private ApiCall result;
    private String bodyError;

    public ExplorerPage(MainActivity activity) {
        super(activity);
        body = template(Endpoints.get(name));
    }

    @Override
    public String title() {
        return "API Explorer";
    }

    @Override
    public String subtitle() {
        return "Call any endpoint and see the raw request and response.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_code;
    }

    @Override
    protected boolean needsConnection() {
        return false;
    }

    /** Endpoints sorted by module, then name. */
    static List<Endpoint> endpoints() {
        List<Endpoint> all = new ArrayList<>(Endpoints.all());
        Collections.sort(all, Comparator.comparing(Endpoint::getModule).thenComparing(Endpoint::getName));
        return all;
    }

    /** A JSON body with the endpoint's required fields, empty. */
    static String template(Endpoint ep) {
        JsonObject t = new JsonObject();
        if (ep != null) {
            for (String f : ep.getRequired()) {
                t.addProperty(f, "");
            }
        }
        return J.pretty(t);
    }

    @Override
    protected void build(LinearLayout root) {
        List<Endpoint> all = endpoints();
        List<String> values = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (Endpoint e : all) {
            values.add(e.getName());
            labels.add(e.getModule() + " · " + e.getName());
        }
        Endpoint ep = Endpoints.get(name);
        LinearLayout pick = ui.card(root, "Endpoint");
        ui.muted(pick, all.size() + " endpoints from the SDK's endpoint table.");
        Ui.Dropdown which = ui.dropdown(pick, "Endpoint", values, labels, name);
        which.setOnChange(() -> {
            name = which.value();
            body = template(Endpoints.get(name));
            result = null;
            bodyError = null;
            render();
        });
        ui.kv(pick, "Method", ep.getModule() + "." + ep.getName());
        ui.kv(pick, "HTTP", ep.getHttp() + " /" + (ep.isVersioned() ? "api/v1.2/" : "") + ep.getPath());
        ui.kv(pick, "Required", String.join(", ", ep.getRequired()));
        ui.kv(pick, "Optional", String.join(", ", ep.getOptional()));
        ui.kv(pick, "Needs a token", ep.isAuth() ? "Yes" : "No");

        LinearLayout req = ui.card(root, "Request");
        boolean secretNeeded = ep.getModule().equals("auth");
        if (secretNeeded) {
            ui.alert(req, "This endpoint needs your client secret, which stays on your token backend. Call it there.", Ui.Kind.INFO);
        } else if (!session.isConnected()) {
            ui.alert(req, "Connect on the Home screen first: the call uses your access token.", Ui.Kind.INFO);
        }
        EditText input = ui.field(req, "JSON body", body, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        input.setTypeface(Typeface.MONOSPACE);
        input.setMinLines(6);
        if (bodyError != null) {
            ((com.google.android.material.textfield.TextInputLayout) input.getParent().getParent()).setError(bodyError);
        }
        ui.button(req, sending ? "Sending…" : "Send", Ui.Style.FILLED, v -> send(ep, Ui.value(input)))
                .setEnabled(!sending && !secretNeeded && session.isConnected());

        if (result != null) {
            LinearLayout out = ui.card(root, "Response");
            out.addView(ui.badge(result.error == null ? "Success" : "Error", result.error == null ? Ui.Kind.SUCCESS : Ui.Kind.DANGER));
            ui.kv(out, "HTTP", result.status == 0 ? "— (not sent)" : String.valueOf(result.status));
            if (result.error != null) {
                ui.alert(out, result.error, Ui.Kind.DANGER);
            }
            ui.code(out, result.response);
        }
    }

    private void send(Endpoint ep, String text) {
        body = text;
        JsonObject params;
        try {
            params = J.parseObject(text);
        } catch (IllegalArgumentException e) {
            bodyError = e.getMessage();
            render();
            return;
        }
        bodyError = null;
        sending = true;
        render();
        String method = ep.getModule() + "." + ep.getName();
        Map<String, Object> printable = J.m();
        for (String k : params.keySet()) {
            printable.put(k, params.get(k));
        }
        Session.Callback<Object> done = r -> {
            sending = false;
            result = session.getCalls().isEmpty() ? null : session.getCalls().get(0);
            render();
        };
        Session.Callback<Throwable> failed = e -> {
            sending = false;
            ApiCall last = session.getCalls().isEmpty() ? null : session.getCalls().get(0);
            result = last != null && last.method.equals(method) ? last : new ApiCall(method, text, "", Session.describeError(e), 0);
            render();
        };
        if (ep.isTextResponse()) {
            call(method, printable, c -> (Object) c.callText(ep.getName(), params), done, failed);
        } else {
            call(method, printable, c -> (Object) c.call(ep.getName(), params), done, failed);
        }
    }

    @Override
    protected List<String> sdkMethods() {
        Endpoint ep = Endpoints.get(name);
        return Arrays.asList(ep.getModule() + "." + ep.getName());
    }
}
