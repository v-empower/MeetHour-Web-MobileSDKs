package go.meethour.io.android.sdktest;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;

import com.google.android.material.bottomnavigation.BottomNavigationView;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.MalformedURLException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.function.Consumer;

import go.meethour.io.MeetHourSDK.android.BroadcastEvent;
import go.meethour.io.MeetHourSDK.android.BroadcastIntentHelper;
import go.meethour.io.MeetHourSDK.android.MeetHour;
import go.meethour.io.MeetHourSDK.android.MeetHourConferenceOptions;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.pages.HomePage;
import go.meethour.io.android.sdktest.pages.JoinPage;
import go.meethour.io.android.sdktest.pages.MeetingsPage;
import go.meethour.io.android.sdktest.pages.MorePage;
import go.meethour.io.android.sdktest.pages.SchedulePage;
import go.meethour.io.android.sdktest.ui.Page;

/**
 * The app shell: blue header with the Meet Hour logo, the current page, and the bottom tabs Home, Meetings, Schedule,
 * Join and More. Pages opened from a tab (More's pages, meeting details) stack above it; Back closes them.
 *
 * REST calls go through the Meet Hour Java SDK with an access token from your token backend; joining uses the Meet
 * Hour Android SDK (meet-hour-sdk) with a meeting JWT from the same backend. No client secret is in the app.
 */
public class MainActivity extends AppCompatActivity {
    private static final String TAG = "MeetHourExample";

    private final Deque<Page> stack = new ArrayDeque<>();
    private final Session session = Session.get();
    private FrameLayout content;
    private BottomNavigationView nav;
    private View back;
    private boolean switchingTab;

    private ActivityResultLauncher<String[]> openDocument;
    private Consumer<Uri> onDocumentOpened;
    private ActivityResultLauncher<String> createDocument;
    private Consumer<Uri> onDocumentCreated;

    private final Runnable sessionListener = this::onSessionChanged;

    private final BroadcastReceiver broadcastReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            onBroadcastReceived(intent);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        session.init(this);
        setContentView(R.layout.activity_main);
        content = findViewById(R.id.content);
        nav = findViewById(R.id.bottomNav);
        back = findViewById(R.id.back);
        ((TextView) findViewById(R.id.stackLabel)).setText("SDK example · Android Java");
        applyWindowInsets();

        openDocument = registerForActivityResult(new ActivityResultContracts.OpenDocument(), uri -> {
            if (uri != null && onDocumentOpened != null) {
                onDocumentOpened.accept(uri);
            }
        });
        createDocument = registerForActivityResult(new ActivityResultContracts.CreateDocument("text/csv"), uri -> {
            if (uri != null && onDocumentCreated != null) {
                onDocumentCreated.accept(uri);
            }
        });

        // Defaults merged into every join.
        URL serverUrl;
        try {
            serverUrl = new URL(BuildConfig.MEETHOUR_SERVER_URL);
        } catch (MalformedURLException e) {
            throw new IllegalStateException("MEETHOUR_SERVER_URL is not a URL", e);
        }
        MeetHour.setDefaultConferenceOptions(new MeetHourConferenceOptions.Builder()
                .setServerURL(serverUrl)
                .setWelcomePageEnabled(false)
                .setFeatureFlag("recording.enabled", true)
                .build());
        registerForBroadcastMessages();

        nav.setOnItemSelectedListener(item -> {
            showTab(item.getItemId());
            return true;
        });
        nav.setOnItemReselectedListener(item -> {
            if (stack.size() > 1) {
                showTab(item.getItemId());
            }
        });
        back.setOnClickListener(v -> goBack());
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (stack.size() > 1) {
                    goBack();
                } else if (nav.getSelectedItemId() != R.id.tab_home) {
                    nav.setSelectedItemId(R.id.tab_home);
                } else {
                    finish();
                }
            }
        });
        session.addListener(sessionListener);
        showTab(R.id.tab_home);
        if (!session.isConnected() && !session.isConnecting() && !session.getBackendUrl().isEmpty()) {
            session.connect(null);
        }
    }

    @Override
    protected void onDestroy() {
        session.removeListener(sessionListener);
        for (Page p : stack) {
            p.destroy();
        }
        LocalBroadcastManager.getInstance(this).unregisterReceiver(broadcastReceiver);
        super.onDestroy();
    }

    /**
     * Edge to edge (always on from Android 15): the blue header runs under the status bar, the bottom tabs pad
     * themselves for the navigation bar, and the keyboard pushes the page up (the tabs hide while it is open).
     */
    private void applyWindowInsets() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View header = findViewById(R.id.header);
        int side = Math.round(16 * getResources().getDisplayMetrics().density);
        int gap = Math.round(12 * getResources().getDisplayMetrics().density);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root), (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            header.setPadding(side + bars.left, gap + bars.top, side + bars.right, gap);
            boolean keyboard = insets.isVisible(WindowInsetsCompat.Type.ime());
            nav.setVisibility(keyboard ? View.GONE : View.VISIBLE);
            content.setPadding(bars.left, 0, bars.right, keyboard ? ime.bottom : 0);
            return insets;
        });
    }

    // ---- navigation ----

    private Page rootFor(int tabId) {
        if (tabId == R.id.tab_meetings) {
            return new MeetingsPage(this);
        }
        if (tabId == R.id.tab_schedule) {
            return new SchedulePage(this, null);
        }
        if (tabId == R.id.tab_join) {
            return new JoinPage(this);
        }
        if (tabId == R.id.tab_more) {
            return new MorePage(this);
        }
        return new HomePage(this);
    }

    private void showTab(int tabId) {
        while (!stack.isEmpty()) {
            stack.pop().destroy();
        }
        stack.push(rootFor(tabId));
        display();
    }

    /** Selects a bottom tab (and shows its root page). */
    public void selectTab(int tabId) {
        if (nav.getSelectedItemId() == tabId) {
            showTab(tabId);
        } else {
            nav.setSelectedItemId(tabId);
        }
    }

    /** Opens a page above the current one. */
    public void open(Page page) {
        stack.push(page);
        display();
    }

    /** Closes the top page. */
    public void goBack() {
        if (stack.size() > 1) {
            stack.pop().destroy();
            display();
            stack.peek().onReturn();
        }
    }

    private void display() {
        Page top = stack.peek();
        content.removeAllViews();
        View v = top.view();
        if (v.getParent() != null) {
            ((FrameLayout) v.getParent()).removeView(v);
        }
        content.addView(v, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        back.setVisibility(stack.size() > 1 ? View.VISIBLE : View.GONE);
        setTitle(top.title());
    }

    /** Another page asked to join a meeting: show the Join tab, which reads the request. */
    private void onSessionChanged() {
        if (session.hasPendingJoin() && !switchingTab) {
            switchingTab = true;
            selectTab(R.id.tab_join);
            switchingTab = false;
        }
    }

    // ---- files and links ----

    /** Lets the user pick a file (CSV import, banner image). */
    public void pickFile(String[] mimeTypes, Consumer<Uri> onPicked) {
        onDocumentOpened = onPicked;
        openDocument.launch(mimeTypes);
    }

    /** Lets the user choose where to save a CSV file. */
    public void saveFile(String suggestedName, Consumer<Uri> onChosen) {
        onDocumentCreated = onChosen;
        createDocument.launch(suggestedName);
    }

    public byte[] readBytes(Uri uri) throws IOException {
        try (InputStream in = getContentResolver().openInputStream(uri); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (in == null) {
                throw new IOException("Could not open the file.");
            }
            byte[] buffer = new byte[8192];
            int n;
            while ((n = in.read(buffer)) != -1) {
                out.write(buffer, 0, n);
            }
            return out.toByteArray();
        }
    }

    public void writeText(Uri uri, String text) throws IOException {
        try (OutputStream out = getContentResolver().openOutputStream(uri)) {
            if (out == null) {
                throw new IOException("Could not write the file.");
            }
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
    }

    /** The file name a document picker returned, for uploads. */
    public String displayName(Uri uri) {
        try (android.database.Cursor c = getContentResolver().query(uri, new String[] {android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                return c.getString(0);
            }
        } catch (RuntimeException ignored) {
            // fall through
        }
        String last = uri.getLastPathSegment();
        return last == null ? "file" : last;
    }

    public void openUrl(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (RuntimeException e) {
            new go.meethour.io.android.sdktest.ui.Ui(this).toast("No app can open " + url);
        }
    }

    // ---- conference events ----

    private void registerForBroadcastMessages() {
        IntentFilter intentFilter = new IntentFilter();
        // Every event the SDK sends. Add only the ones you need, e.g. BroadcastEvent.Type.CONFERENCE_TERMINATED.
        for (BroadcastEvent.Type type : BroadcastEvent.Type.values()) {
            intentFilter.addAction(type.getAction());
        }
        LocalBroadcastManager.getInstance(this).registerReceiver(broadcastReceiver, intentFilter);
    }

    private void onBroadcastReceived(Intent intent) {
        if (intent == null) {
            return;
        }
        BroadcastEvent event = new BroadcastEvent(intent);
        switch (event.getType()) {
            case CONFERENCE_JOINED:
                Log.i(TAG, "Conference joined: " + event.getData().get("url"));
                break;
            case CONFERENCE_TERMINATED:
                Log.i(TAG, "Conference ended: " + event.getData().get("url"));
                break;
            case PARTICIPANT_JOINED:
                Log.i(TAG, "Participant joined: " + event.getData().get("name"));
                break;
            default:
                break;
        }
    }

    /** Example of sending an action to the SDK: hangs up the current meeting. */
    @SuppressWarnings("unused")
    private void hangUp() {
        Intent hangUp = BroadcastIntentHelper.buildHangUpIntent();
        LocalBroadcastManager.getInstance(getApplicationContext()).sendBroadcast(hangUp);
    }
}
