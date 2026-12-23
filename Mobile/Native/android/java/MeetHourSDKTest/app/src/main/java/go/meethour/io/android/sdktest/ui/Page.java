package go.meethour.io.android.sdktest.ui;

import android.graphics.Typeface;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.DrawableRes;
import androidx.core.widget.NestedScrollView;

import com.google.android.material.chip.ChipGroup;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.ApiCall;
import go.meethour.io.android.sdktest.core.Session;

/**
 * One screen: the header card, the page's content and the "API calls on this page" panel, in a scroll view. A page
 * keeps its data in fields, calls the SDK with {@link #call} and redraws itself with {@link #render()}.
 */
public abstract class Page {
    protected final MainActivity activity;
    protected final Ui ui;
    protected final Session session = Session.get();

    private NestedScrollView scroll;
    private LinearLayout content;
    private LinearLayout apiPanel;
    private boolean apiOpen;
    private boolean alive;
    private boolean wasConnected;
    private boolean wasConnecting;
    private View view;
    private final Runnable listener = this::onSessionChanged;

    protected Page(MainActivity activity) {
        this.activity = activity;
        this.ui = new Ui(activity);
    }

    public abstract String title();

    public abstract String subtitle();

    @DrawableRes
    public abstract int icon();

    /** SDK methods listed in the API panel, e.g. "meetings.viewMeeting". */
    protected List<String> sdkMethods() {
        return Arrays.asList();
    }

    /** Pages that only show API data need the connection; Join, Settings and Webhooks work without it. */
    protected boolean needsConnection() {
        return true;
    }

    /** Loads the page's data. Called when the page opens and when the connection comes up. */
    protected void load() {
    }

    /** Called when the page is shown again after a page above it closed. */
    public void onReturn() {
    }

    /** Adds the page's content under the header card. */
    protected abstract void build(LinearLayout body);

    public View view() {
        if (view == null) {
            view = createView();
            alive = true;
            wasConnected = session.isConnected();
            wasConnecting = session.isConnecting();
            session.addListener(listener);
            if (!needsConnection() || session.isConnected()) {
                load();
            }
        }
        return view;
    }

    protected View createView() {
        scroll = new NestedScrollView(activity);
        scroll.setFillViewport(true);
        content = ui.column();
        content.setPadding(ui.dp(16), ui.dp(16), ui.dp(16), ui.dp(24));
        scroll.addView(content);
        render();
        return scroll;
    }

    public void destroy() {
        alive = false;
        session.removeListener(listener);
    }

    public boolean isAlive() {
        return alive;
    }

    /** Redraws the page from its fields, keeping the scroll position. */
    protected void render() {
        if (content == null) {
            return;
        }
        int y = scroll.getScrollY();
        content.removeAllViews();
        ui.headerCard(content, icon(), title(), subtitle());
        if (needsConnection() && !session.isConnected()) {
            connectFirst(content);
        } else {
            build(content);
        }
        if (!sdkMethods().isEmpty()) {
            apiPanel = ui.column();
            content.addView(apiPanel);
            renderApiPanel();
        }
        scroll.post(() -> scroll.scrollTo(0, y));
    }

    private void onSessionChanged() {
        if (!alive) {
            return;
        }
        boolean connected = session.isConnected();
        boolean connecting = session.isConnecting();
        if (connected != wasConnected) {
            wasConnected = connected;
            wasConnecting = connecting;
            render();
            if (connected) {
                load();
            }
        } else if (connecting != wasConnecting) {
            wasConnecting = connecting;
            render();
        } else if (apiPanel != null) {
            renderApiPanel();
        }
    }

    private void connectFirst(LinearLayout body) {
        LinearLayout card = ui.card(body, session.isConnecting() ? "Connecting…" : "Not connected");
        if (session.isConnecting()) {
            ui.muted(card, "Getting an access token from your token backend.");
            return;
        }
        ui.muted(card, session.getConnectError() != null
                ? session.getConnectError()
                : "Connect to your token backend on the Home screen to load your Meet Hour data.");
        ChipGroup buttons = ui.flow(card);
        ui.button(buttons, "Connect", Ui.Style.FILLED, v -> session.connect(null));
        ui.button(buttons, "Settings", Ui.Style.OUTLINED, v -> activity.open(new go.meethour.io.android.sdktest.pages.SettingsPage(activity)));
    }

    /** "API calls on this page": the SDK methods the page uses, with the last raw request and response. */
    private void renderApiPanel() {
        apiPanel.removeAllViews();
        LinearLayout card = ui.card(apiPanel, null);
        LinearLayout head = ui.row();
        head.setMinimumHeight(ui.dp(32));
        card.addView(head);
        TextView t = ui.text(null, "API calls on this page");
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        head.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        TextView arrow = ui.muted(null, apiOpen ? "Hide" : "Show");
        head.addView(arrow);
        head.setOnClickListener(v -> {
            apiOpen = !apiOpen;
            renderApiPanel();
        });
        head.setContentDescription("API calls on this page, " + (apiOpen ? "expanded" : "collapsed"));
        if (!apiOpen) {
            return;
        }
        ChipGroup methods = ui.flow(card);
        for (String m : sdkMethods()) {
            methods.addView(ui.badge(m, Ui.Kind.PRIMARY));
        }
        ApiCall last = null;
        for (ApiCall c : session.getCalls()) {
            if (sdkMethods().contains(c.method)) {
                last = c;
                break;
            }
        }
        if (last == null) {
            ui.add(card, ui.muted(null, "No call yet."), 12);
            return;
        }
        TextView l = ui.add(card, ui.text(null, "Last call: " + last.method + (last.status > 0 ? " · HTTP " + last.status : "")), 12);
        l.setTypeface(Typeface.DEFAULT_BOLD);
        if (last.error != null) {
            ui.add(card, ui.muted(null, last.error), 4).setTextColor(ui.color(R.color.mh_danger));
        }
        ui.add(card, ui.muted(null, "Request"), 8);
        ui.code(card, last.request);
        ui.add(card, ui.muted(null, "Response"), 8);
        ui.code(card, last.response);
    }

    // ---- SDK calls ----

    /** Calls the SDK; errors show as a message at the bottom of the screen. */
    protected <T> void call(String method, Map<String, Object> params, Session.SdkCall<T> sdk, Session.Callback<T> ok) {
        call(method, params, sdk, ok, e -> ui.toast(Session.describeError(e)));
    }

    protected <T> void call(String method, Map<String, Object> params, Session.SdkCall<T> sdk, Session.Callback<T> ok,
            Session.Callback<Throwable> failed) {
        session.run(method, params, sdk, v -> {
            if (alive) {
                ok.done(v);
            }
        }, e -> {
            if (alive) {
                failed.done(e);
            }
        });
    }

    /** The error of a load, as an alert: plan limits in warning with an upgrade hint, the rest in danger. */
    protected void errorAlert(LinearLayout body, Throwable error) {
        if (Session.isPlanError(error)) {
            LinearLayout a = ui.alert(body, Session.describeError(error), Ui.Kind.WARNING);
            ui.button(a, "Upgrade in the portal", Ui.Style.TEXT,
                    v -> activity.openUrl("https://portal.meethour.io/customer/subscription"));
        } else {
            ui.alert(body, Session.describeError(error), Ui.Kind.DANGER);
        }
    }
}
