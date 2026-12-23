package go.meethour.io.android.sdktest.pages;

import android.os.Bundle;
import android.text.TextUtils;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.android.material.button.MaterialButtonToggleGroup;
import com.google.android.material.materialswitch.MaterialSwitch;

import go.meethour.io.MeetHourSDK.android.MeetHourActivity;
import go.meethour.io.MeetHourSDK.android.MeetHourConferenceOptions;
import go.meethour.io.MeetHourSDK.android.MeetHourUserInfo;
import go.meethour.io.android.sdktest.MainActivity;
import go.meethour.io.android.sdktest.R;
import go.meethour.io.android.sdktest.core.MeetingIds;
import go.meethour.io.android.sdktest.core.Session;
import go.meethour.io.android.sdktest.core.TokenBackend;
import go.meethour.io.android.sdktest.ui.Page;

/**
 * Join: a meeting ID, a JWT from your token backend (Moderator) or none (Guest), and the conference options. Joins
 * with the Meet Hour Android SDK in its own activity. Other pages (a meeting's Join button, a webinar role) prefill it.
 */
public class JoinPage extends Page {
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
    /** Passcode from the page that asked for the join (it opens the meeting without asking for it). */
    private String pendingPcode = "";
    /** A JWT from the page that asked for the join (a webinar role); used instead of asking the backend. */
    private String pendingJwt = "";

    public JoinPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return activity.getString(R.string.page_title);
    }

    @Override
    public String subtitle() {
        return activity.getString(R.string.page_subtitle);
    }

    @Override
    public int icon() {
        return R.drawable.ic_videocam;
    }

    @Override
    protected boolean needsConnection() {
        return false;
    }

    @Override
    protected void build(LinearLayout body) {
        // The layout is inflated in createView.
    }

    @Override
    protected View createView() {
        View root = LayoutInflater.from(activity).inflate(R.layout.page_join, null, false);
        ui.headerCard((FrameLayout) root.findViewById(R.id.headerSlot), icon(), title(), subtitle());
        meetingId = root.findViewById(R.id.meetingId);
        displayName = root.findViewById(R.id.displayName);
        backendUrl = root.findViewById(R.id.backendUrl);
        joinAs = root.findViewById(R.id.joinAs);
        audioMuted = root.findViewById(R.id.audioMuted);
        videoMuted = root.findViewById(R.id.videoMuted);
        audioOnly = root.findViewById(R.id.audioOnly);
        prejoin = root.findViewById(R.id.prejoin);
        hideInvite = root.findViewById(R.id.hideInvite);
        status = root.findViewById(R.id.status);
        joinButton = root.findViewById(R.id.joinButton);
        progress = root.findViewById(R.id.progress);

        backendUrl.setText(session.getBackendUrl());
        displayName.setText(session.prefs().getString("display_name", session.getUserName()));
        meetingId.setText(session.prefs().getString("meeting_id", ""));
        Session.JoinRequest pending = session.takePendingJoin();
        if (pending != null) {
            meetingId.setText(pending.meetingId);
            pendingPcode = pending.pcode == null ? "" : pending.pcode;
            pendingJwt = pending.jwt;
            if (!pendingJwt.isEmpty()) {
                status.setText("Joins as " + pending.label + " with the webinar's role token.");
                status.setBackgroundColor(ui.color(R.color.mh_primary_soft));
                status.setTextColor(ui.color(R.color.mh_primary));
                status.setVisibility(View.VISIBLE);
            }
        }
        joinButton.setOnClickListener(v -> onJoin());
        root.setLayoutParams(new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        return root;
    }

    private void onJoin() {
        String room = MeetingIds.fromInput(meetingId.getText().toString());
        String backend = backendUrl.getText().toString().trim();
        boolean asModerator = joinAs.getCheckedButtonId() == R.id.asModerator;
        if (room.isEmpty()) {
            showError(activity.getString(R.string.error_meeting_id));
            return;
        }
        if (asModerator && backend.isEmpty()) {
            showError(activity.getString(R.string.error_backend));
            return;
        }
        session.prefs().edit()
                .putString("display_name", displayName.getText().toString().trim())
                .putString("meeting_id", room)
                .apply();
        if (!backend.equals(session.getBackendUrl())) {
            session.saveUrls(backend, session.getApiUrl());
        }
        if (!asModerator) {
            launch(room, null, pendingPcode);
            return;
        }
        if (!pendingJwt.isEmpty()) {
            launch(room, pendingJwt, pendingPcode);
            return;
        }
        setBusy(true);
        session.background(() -> new TokenBackend(backend).fetchMeetingJwt(room, null), token -> {
            if (!isAlive()) {
                return;
            }
            setBusy(false);
            launch(room, token.jwt, TextUtils.isEmpty(token.pcode) ? pendingPcode : token.pcode);
        }, e -> {
            if (isAlive()) {
                setBusy(false);
                showError(Session.describeError(e));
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
        MeetHourActivity.launch(activity, builder.build());
    }

    private void setBusy(boolean busy) {
        joinButton.setEnabled(!busy);
        joinButton.setText(busy ? R.string.getting_jwt : R.string.join);
        progress.setVisibility(busy ? View.VISIBLE : View.GONE);
    }

    private void showError(String message) {
        status.setBackgroundColor(ui.color(R.color.mh_danger_soft));
        status.setTextColor(ui.color(R.color.mh_danger));
        status.setText(message);
        status.setVisibility(View.VISIBLE);
    }
}
