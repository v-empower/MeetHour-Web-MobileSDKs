package go.meethour.io.android.sdktest.pages;

import android.text.InputType;
import android.widget.EditText;
import android.widget.LinearLayout;

import com.google.android.material.chip.ChipGroup;

import go.meethour.io.android.sdktest.BuildConfig;
import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/**
 * Settings: the token backend URL and the API base URL. The backend holds the client ID, client secret, e-mail and
 * password and gives the app an access token ({@code POST /token}); nothing secret is stored on the device.
 */
public class SettingsPage extends Page {
    private EditText backend;
    private EditText api;

    public SettingsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Settings";
    }

    @Override
    public String subtitle() {
        return "Your token backend. Your Meet Hour credentials stay on it, never in this app.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_settings;
    }

    @Override
    protected boolean needsConnection() {
        return false;
    }

    @Override
    protected void build(LinearLayout body) {
        LinearLayout form = ui.card(body, "Connection settings");
        ui.muted(form, "The app asks POST <backend>/token for an access token and calls the Meet Hour API with the Java "
                + "SDK. Android emulator: your computer is 10.0.2.2.");
        backend = ui.field(form, "Token backend URL", session.getBackendUrl(), InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        api = ui.field(form, "Meet Hour API base URL", session.getApiUrl(), InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        ChipGroup buttons = ui.flow(form);
        ui.button(buttons, session.isConnecting() ? "Connecting…" : "Save & connect", Ui.Style.FILLED, v -> {
            session.saveUrls(Ui.value(backend), Ui.value(api));
            session.connect(ok -> {
                if (isAlive()) {
                    ui.toast(ok ? "Connected" + (session.getUserEmail().isEmpty() ? "." : " as " + session.getUserEmail() + ".")
                            : session.getConnectError());
                    render();
                }
            });
            render();
        }).setEnabled(!session.isConnecting());
        ui.button(buttons, "Reset", Ui.Style.TEXT, v -> {
            backend.setText(BuildConfig.MEETHOUR_BACKEND_URL);
            api.setText(BuildConfig.MEETHOUR_API_URL);
        });

        LinearLayout status = ui.card(body, "Connection");
        if (session.getConnectError() != null) {
            ui.alert(status, session.getConnectError(), Ui.Kind.DANGER);
        }
        ui.kv(status, "Status", session.isConnected() ? "Connected" : session.isConnecting() ? "Connecting…" : "Not connected");
        ui.kv(status, "Account", session.getUserEmail());
        ui.kv(status, "Name", session.getUserName());
        ui.kv(status, "Access token", session.isConnected() ? "In memory only" : "None");
        ui.kv(status, "Conference server", BuildConfig.MEETHOUR_SERVER_URL);
        if (session.getUserDetailsError() != null) {
            ui.alert(status, "Connected, but user details could not be read: " + session.getUserDetailsError(), Ui.Kind.WARNING);
        }
        if (session.isConnected()) {
            ChipGroup actions = ui.flow(status);
            ui.button(actions, "New access token", Ui.Style.OUTLINED, v -> session.connect(ok -> {
                if (isAlive()) {
                    ui.toast(ok ? "A new access token is in memory." : session.getConnectError());
                }
            }));
            ui.button(actions, "Disconnect", Ui.Style.DANGER, v -> ui.confirm("Disconnect?",
                    "The access token is dropped from memory. Connect again to load your data.", "Disconnect", true, () -> {
                        session.disconnect();
                        render();
                    }));
        }

        LinearLayout about = ui.card(body, "Token backend contract");
        ui.kv(about, "Access token", "POST <backend>/token → {access_token}");
        ui.kv(about, "Meeting JWT", "POST <backend>/jwt {meeting_id, contact_id?} → {jwt, pcode}");
        ui.kv(about, "Webhook events", "GET <backend>/webhooks/events → {events}");
        ui.muted(about, "The Node.js example's /api implements these routes. In production, put your own user sign-in in "
                + "front of them.");
    }
}
