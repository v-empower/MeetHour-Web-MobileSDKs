package go.meethour.io.android.sdktest.pages;

import android.widget.LinearLayout;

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
import go.meethour.io.android.sdktest.ui.Page;
import go.meethour.io.android.sdktest.ui.Ui;

/** Transcriptions: the quota, the list of transcripts and a transcript viewer. */
public class TranscriptionsPage extends Page {
    private JsonObject quota;
    private final List<JsonObject> items = new ArrayList<>();
    private boolean loading;
    private Throwable error;
    private String openId;
    private String openText;

    public TranscriptionsPage(MainActivity activity) {
        super(activity);
    }

    @Override
    public String title() {
        return "Transcriptions";
    }

    @Override
    public String subtitle() {
        return "Meeting transcripts and your transcription quota.";
    }

    @Override
    public int icon() {
        return R.drawable.ic_description;
    }

    @Override
    protected List<String> sdkMethods() {
        return Arrays.asList("recordings.getTranscriptionQuota", "recordings.listTranscriptions", "recordings.viewTranscription");
    }

    @Override
    protected void load() {
        loading = true;
        error = null;
        render();
        call("recordings.getTranscriptionQuota", J.m(), c -> c.recordings().getTranscriptionQuota(), r -> {
            quota = r;
            render();
        }, e -> {
            quota = new JsonObject();
            render();
        });
        Map<String, Object> q = J.m("limit", 20, "page", 1);
        call("recordings.listTranscriptions", q, c -> c.recordings().listTranscriptions(q), r -> {
            items.clear();
            items.addAll(J.list(r, "transcriptions"));
            loading = false;
            render();
        }, e -> {
            loading = false;
            error = e;
            render();
        });
    }

    private JsonObject quotaData() {
        JsonObject q = J.obj(quota, "quota", "data");
        return q.size() == 0 && quota != null ? quota : q;
    }

    @Override
    protected void build(LinearLayout body) {
        ui.stats(body,
                "Minutes used", J.str(quotaData(), "used_min", "used_minutes", "used"),
                "Minutes left", J.str(quotaData(), "remaining_min", "remaining_minutes", "remaining"),
                "Quota", J.str(quotaData(), "max_transcription_min", "total_minutes", "total", "quota"));
        if (error != null) {
            errorAlert(body, error);
        }
        if (openId != null) {
            LinearLayout card = ui.card(body, "Transcript " + openId);
            ui.code(card, openText == null ? "Loading…" : openText);
            ui.button(card, "Close", Ui.Style.OUTLINED, v -> {
                openId = null;
                render();
            });
        }
        LinearLayout list = ui.listCard(body);
        if (items.isEmpty() && loading) {
            ui.loading(list);
        } else if (items.isEmpty()) {
            ui.empty(list, "No transcripts yet. Turn on transcription in a meeting and the transcript appears here.");
        }
        for (JsonObject t : items) {
            String id = J.str(t, "transcription_id", "id");
            String lang = J.str(t, "language", "lang");
            LinearLayout row = ui.listRow(list, null, J.strOr(t, "Transcript " + id, "topic", "meeting_name", "title"),
                    J.str(t, "meeting_id") + " · " + Format.formatWhen(J.str(t, "created_at", "date")),
                    lang.isEmpty() ? null : Collections.singletonList(ui.badge(lang, Ui.Kind.INFO)), null);
            row.setOnClickListener(v -> view(id));
        }
    }

    /** Segments ("speaker [time]: text") when the transcript has them, else its text, else the raw data. */
    static String transcriptText(JsonObject r) {
        JsonObject t = J.obj(r, "transcription", "data");
        StringBuilder out = new StringBuilder();
        for (JsonObject seg : J.list(t, "transcript", "segments", "lines")) {
            String who = J.str(seg, "speaker", "name", "participant");
            String at = J.str(seg, "time", "start", "timestamp");
            out.append(who.isEmpty() ? "" : who).append(at.isEmpty() ? "" : " [" + at + "]")
                    .append(who.isEmpty() && at.isEmpty() ? "" : ": ").append(J.str(seg, "text", "content")).append('\n');
        }
        if (out.length() > 0) {
            return out.toString().trim();
        }
        String text = J.str(t, "transcript", "transcription", "text", "content");
        JsonElement data = J.at(r, "data");
        return text.isEmpty() ? J.pretty(t.size() > 0 ? t : data == null ? r : data) : text;
    }

    private void view(String id) {
        openId = id;
        openText = null;
        render();
        Map<String, Object> q = J.m("transcription_id", id);
        call("recordings.viewTranscription", q, c -> c.recordings().viewTranscription(q), r -> {
            openText = transcriptText(r);
            render();
        }, e -> {
            openText = go.meethour.io.android.sdktest.core.Session.describeError(e);
            render();
        });
    }
}
