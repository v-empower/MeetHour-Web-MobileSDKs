package go.meethour.io.android.sdktest.pages;

import android.net.Uri;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.MediaController;
import android.widget.VideoView;

import com.google.android.material.dialog.MaterialAlertDialogBuilder;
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
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/** Recordings: cloud recordings with play, download and delete, and the default recording storage. */
public class RecordingsPage extends Page {
    private static final int PAGE_SIZE = 10;

    private final List<JsonObject> recordings = new ArrayList<>();
    private int page = 1;
    private int totalPages = 1;
    private boolean loading;
    private Throwable error;

    public RecordingsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Recordings";
    }

    @Override
    public String subtitle() {
        return "Cloud recordings of your meetings.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_video_library;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("recordings.listRecordings", "recordings.getRecording", "recordings.deleteRecording", "storage.saveDefaultStorage");
    }

    @Override
    protected void load() {
        load(true);
    }

    private void load(boolean reset) {
        if (reset) {
            page = 1;
            recordings.clear();
        }
        loading = true;
        error = null;
        render();
        Map<String, Object> q = J.m("limit", PAGE_SIZE, "page", page);
        call("recordings.listRecordings", q, c -> c.recordings().listRecordings(q), res -> {
            recordings.addAll(J.list(res, "meethour_recordings", "dropbox_recordings", "onedrive_recordings", "custom_recordings", "recordings", "meeting_recordings"));
            totalPages = J.integer(res, 1, "total_pages", "data.total_pages", "last_page");
            loading = false;
            render();
        }, e -> {
            loading = false;
            error = e;
            render();
        });
    }

    @Override
    protected void build(LinearLayout body) {
        if (error != null) {
            errorAlert(body, error);
        }
        LinearLayout list = ui.listCard(body);
        if (recordings.isEmpty() && loading) {
            ui.loading(list);
        } else if (recordings.isEmpty()) {
            ui.empty(list, "No recordings yet. Record a meeting and it appears here.");
        }
        for (JsonObject r : recordings) {
            String id = J.str(r, "recording_id", "id");
            String url = J.str(r, "recording_path", "video_share_url", "download_url", "url");
            List<View> badges = new ArrayList<>();
            String size = J.str(r, "recording_size", "size", "file_size");
            String length = J.str(r, "duration", "recording_duration");
            if (!size.isEmpty()) {
                badges.add(ui.badge(size, Ui.Kind.MUTED));
            }
            if (!length.isEmpty()) {
                badges.add(ui.badge(length, Ui.Kind.INFO));
            }
            View menu = url.isEmpty()
                    ? ui.menuButton("Recording actions", "Play", (Runnable) () -> play(id), "!Delete", (Runnable) () -> delete(id))
                    : ui.menuButton("Recording actions", "Play", (Runnable) () -> play(id), "Download", (Runnable) () -> activity.openUrl(url),
                            "!Delete", (Runnable) () -> delete(id));
            LinearLayout row = ui.listRow(list, null, J.strOr(r, "Recording " + id, "recording_name", "topic", "meeting_name"),
                    J.str(r, "meeting_id") + " · " + Format.formatWhen(J.str(r, "recording_date", "created_at")), badges, Collections.singletonList(menu));
            row.setOnClickListener(v -> play(id));
        }
        if (page < totalPages) {
            ui.button(list, "Load more", Ui.Style.OUTLINED, v -> {
                page++;
                load(false);
            }).setEnabled(!loading);
        }

        LinearLayout storage = ui.card(body, "Default recording storage");
        ui.muted(storage, "Where new recordings are saved.");
        Ui.Dropdown where = ui.dropdown(storage, "Default storage", "Local", "Local", "Meet Hour cloud", "Dropbox", "Dropbox",
                "OneDrive", "OneDrive", "Custom", "Custom (S3)");
        ui.button(storage, "Save default storage", Ui.Style.OUTLINED, v -> {
            Map<String, Object> q = J.m("default_recording_storage", where.value());
            call("storage.saveDefaultStorage", q, c -> c.storage().saveDefaultStorage(q), r -> ui.toast(J.strOr(r, "Saved.", "message")));
        });
    }

    /** getRecording gives the playable URL; it plays in a VideoView, or opens in another app. */
    private void play(String id) {
        Map<String, Object> q = J.m("recording_id", id);
        call("recordings.getRecording", q, c -> c.recordings().getRecording(q), r -> {
            JsonObject rec = J.obj(r, "recording", "data");
            String url = J.str(rec, "recording_path", "video_share_url", "download_url", "url", "recording_url");
            if (url.isEmpty()) {
                ui.toast("This recording has no playable URL yet.");
                return;
            }
            VideoView video = new VideoView(activity);
            MediaController controls = new MediaController(activity);
            controls.setAnchorView(video);
            video.setMediaController(controls);
            video.setVideoURI(Uri.parse(url));
            FrameLayout frame = new FrameLayout(activity);
            frame.addView(video, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, ui.dp(220)));
            new MaterialAlertDialogBuilder(activity)
                    .setTitle(J.strOr(rec, "Recording " + id, "recording_name", "topic"))
                    .setView(frame)
                    .setPositiveButton("Close", null)
                    .setNeutralButton("Open / download", (d, w) -> activity.openUrl(url))
                    .setOnDismissListener(d -> video.stopPlayback())
                    .show();
            video.setOnPreparedListener(mp -> video.start());
        });
    }

    private void delete(String id) {
        ui.confirm("Delete this recording?", "This can't be undone.", "Delete", true, () -> {
            Map<String, Object> q = J.m("recording_id", id);
            call("recordings.deleteRecording", q, c -> c.recordings().deleteRecording(q), r -> {
                ui.toast("Recording deleted.");
                load(true);
            });
        });
    }
}
