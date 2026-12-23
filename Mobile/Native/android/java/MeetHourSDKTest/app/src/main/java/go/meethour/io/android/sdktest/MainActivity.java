package go.meethour.io.android.sdktest;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.Log;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;

import com.google.android.material.button.MaterialButtonToggleGroup;
import com.google.android.material.materialswitch.MaterialSwitch;

import java.net.MalformedURLException;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import go.meethour.io.MeetHourSDK.android.BroadcastEvent;
import go.meethour.io.MeetHourSDK.android.BroadcastIntentHelper;
import go.meethour.io.MeetHourSDK.android.MeetHour;
import go.meethour.io.MeetHourSDK.android.MeetHourActivity;
import go.meethour.io.MeetHourSDK.android.MeetHourConferenceOptions;
import go.meethour.io.MeetHourSDK.android.MeetHourUserInfo;

/**
 * Join screen: a meeting ID, a JWT from your token backend (or none, as a guest) and the conference options.
 * The native SDK has no REST client; scheduling and the other API screens are in the Flutter and React Native
 * examples.
 */
public class MainActivity extends AppCompatActivity {
    private static final String TAG = "MeetHourExample";
    private static final String PREFS = "meethour_example";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());

    private EditText meetingId;
    private EditText displayName;
    private EditText backendUrl;
    private MaterialButtonToggleGroup joinAs;
    private MaterialSwitch audioMuted;
    private MaterialSwitch videoMuted;
    private MaterialSwitch audioOnly;
    private MaterialSwitch prejoin;
    private MaterialSwitch hideInvite;
    private TextView status;
    private Button joinButton;
    private View progress;

    private final BroadcastReceiver broadcastReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            onBroadcastReceived(intent);
        }
    };

    /**
     * Edge to edge (always on from Android 15): the blue header runs under the status bar, and the bar with the Join
     * button stays above the navigation bar and the keyboard.
     */
    private void applyWindowInsets() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        final View header = findViewById(R.id.header);
        final View bottomBar = findViewById(R.id.bottomBar);
        final float density = getResources().getDisplayMetrics().density;
        final int side = Math.round(16 * density);
        final int gap = Math.round(12 * density);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root), (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            header.setPadding(side + bars.left, gap + bars.top, side + bars.right, gap);
            bottomBar.setPadding(side + bars.left, gap, side + bars.right, gap + Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        applyWindowInsets();

        ((TextView) findViewById(R.id.stackLabel)).setText("SDK example · Android Java");
        meetingId = findViewById(R.id.meetingId);
        displayName = findViewById(R.id.displayName);
        backendUrl = findViewById(R.id.backendUrl);
        joinAs = findViewById(R.id.joinAs);
        audioMuted = findViewById(R.id.audioMuted);
        videoMuted = findViewById(R.id.videoMuted);
        audioOnly = findViewById(R.id.audioOnly);
        prejoin = findViewById(R.id.prejoin);
        hideInvite = findViewById(R.id.hideInvite);
        status = findViewById(R.id.status);
        joinButton = findViewById(R.id.joinButton);
        progress = findViewById(R.id.progress);

        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        backendUrl.setText(prefs.getString("backend_url", BuildConfig.MEETHOUR_BACKEND_URL));
        displayName.setText(prefs.getString("display_name", ""));
        meetingId.setText(prefs.getString("meeting_id", ""));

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

        joinButton.setOnClickListener(v -> onJoin());
        registerForBroadcastMessages();
    }

    @Override
    protected void onDestroy() {
        LocalBroadcastManager.getInstance(this).unregisterReceiver(broadcastReceiver);
        executor.shutdownNow();
        super.onDestroy();
    }

    private void onJoin() {
        final String room = MeetingIds.fromInput(meetingId.getText().toString());
        final String backend = backendUrl.getText().toString().trim();
        final boolean asModerator = joinAs.getCheckedButtonId() == R.id.asModerator;
        if (room.isEmpty()) {
            showError(getString(R.string.error_meeting_id));
            return;
        }
        if (asModerator && backend.isEmpty()) {
            showError(getString(R.string.error_backend));
            return;
        }
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putString("backend_url", backend)
                .putString("display_name", displayName.getText().toString().trim())
                .putString("meeting_id", room)
                .apply();

        if (!asModerator) {
            launch(room, null, null);
            return;
        }
        setBusy(true);
        executor.execute(() -> {
            try {
                TokenBackend.MeetingToken token = new TokenBackend(backend).fetchMeetingJwt(room);
                main.post(() -> {
                    setBusy(false);
                    launch(room, token.jwt, token.pcode);
                });
            } catch (Exception e) {
                main.post(() -> {
                    setBusy(false);
                    showError(e.getMessage());
                });
            }
        });
    }

    /** Opens the conference in the SDK's own activity. A null token joins as a guest. */
    private void launch(String room, String jwt, String pcode) {
        status.setVisibility(View.GONE);
        MeetHourConferenceOptions.Builder builder = new MeetHourConferenceOptions.Builder()
                .setRoom(room)
                .setAudioMuted(audioMuted.isChecked())
                .setVideoMuted(videoMuted.isChecked())
                .setAudioOnly(audioOnly.isChecked())
                .setPrejoinPageEnabled(prejoin.isChecked())
                .setDisableInviteFunctions(hideInvite.isChecked());
        if (!TextUtils.isEmpty(jwt)) {
            builder.setToken(jwt);
        }
        if (!TextUtils.isEmpty(pcode)) {
            builder.setPcode(pcode);
        }
        String name = displayName.getText().toString().trim();
        if (!name.isEmpty()) {
            Bundle user = new Bundle();
            user.putString("displayName", name);
            builder.setUserInfo(new MeetHourUserInfo(user));
        }
        MeetHourActivity.launch(this, builder.build());
    }

    private void setBusy(boolean busy) {
        joinButton.setEnabled(!busy);
        joinButton.setText(busy ? R.string.getting_jwt : R.string.join);
        progress.setVisibility(busy ? View.VISIBLE : View.GONE);
    }

    private void showError(String message) {
        status.setText(message);
        status.setVisibility(View.VISIBLE);
    }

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
