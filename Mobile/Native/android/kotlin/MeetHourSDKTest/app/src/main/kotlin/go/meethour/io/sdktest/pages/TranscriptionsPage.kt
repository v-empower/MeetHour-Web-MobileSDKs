package go.meethour.io.sdktest.pages

import android.widget.LinearLayout
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/** Transcriptions: the quota, the list of transcripts and a transcript viewer. */
class TranscriptionsPage(activity: MainActivity) : Page(activity) {
    private var quota: JsonObject? = null
    private val items = mutableListOf<JsonObject>()
    private var loading = false
    private var error: Throwable? = null
    private var openId: String? = null
    private var openText: String? = null

    override val title get() = "Transcriptions"
    override val subtitle get() = "Meeting transcripts and your transcription quota."
    override val icon get() = R.drawable.ic_description

    override val sdkMethods: List<String>
        get() = listOf("recordings.getTranscriptionQuota", "recordings.listTranscriptions", "recordings.viewTranscription")

    override fun load() {
        loading = true
        error = null
        render()
        call("recordings.getTranscriptionQuota", J.m(), { c -> c.recordings().getTranscriptionQuota() }, { r ->
            quota = r
            render()
        }, {
            quota = JsonObject()
            render()
        })
        val q = J.m("limit", 20, "page", 1)
        call("recordings.listTranscriptions", q, { c -> c.recordings().listTranscriptions(q) }, { r ->
            items.clear()
            items.addAll(J.list(r, "transcriptions"))
            loading = false
            render()
        }, { e ->
            loading = false
            error = e
            render()
        })
    }

    private fun quotaData(): JsonObject {
        val q = J.obj(quota, "quota", "data")
        return quota?.takeIf { q.size() == 0 } ?: q
    }

    override fun build(body: LinearLayout) {
        val data = quotaData()
        ui.stats(
            body,
            "Minutes used" to J.str(data, "used_min", "used_minutes", "used"),
            "Minutes left" to J.str(data, "remaining_min", "remaining_minutes", "remaining"),
            "Quota" to J.str(data, "max_transcription_min", "total_minutes", "total", "quota"),
        )
        error?.let { errorAlert(body, it) }
        openId?.let { id ->
            val card = ui.card(body, "Transcript $id")
            ui.code(card, openText ?: "Loading…")
            ui.button(card, "Close", Ui.Style.OUTLINED) {
                openId = null
                render()
            }
        }
        val list = ui.listCard(body)
        if (items.isEmpty() && loading) {
            ui.loading(list)
        } else if (items.isEmpty()) {
            ui.empty(list, "No transcripts yet. Turn on transcription in a meeting and the transcript appears here.")
        }
        for (t in items) {
            val id = J.str(t, "transcription_id", "id")
            val lang = J.str(t, "language", "lang")
            val row = ui.listRow(
                list, null, J.strOr(t, "Transcript $id", "topic", "meeting_name", "title"),
                J.str(t, "meeting_id") + " · " + Format.formatWhen(J.str(t, "created_at", "date")),
                if (lang.isEmpty()) null else listOf(ui.badge(lang, Ui.Kind.INFO)), null,
            )
            row.setOnClickListener { view(id) }
        }
    }

    private fun view(id: String) {
        openId = id
        openText = null
        render()
        val q = J.m("transcription_id", id)
        call("recordings.viewTranscription", q, { c -> c.recordings().viewTranscription(q) }, { r ->
            openText = transcriptText(r)
            render()
        }, { e ->
            openText = Session.describeError(e)
            render()
        })
    }

    companion object {
        /** Segments ("speaker [time]: text") when the transcript has them, else its text, else the raw data. */
        internal fun transcriptText(r: JsonObject): String {
            val t = J.obj(r, "transcription", "data")
            val out = StringBuilder()
            for (seg in J.list(t, "transcript", "segments", "lines")) {
                val who = J.str(seg, "speaker", "name", "participant")
                val at = J.str(seg, "time", "start", "timestamp")
                out.append(who)
                    .append(if (at.isEmpty()) "" else " [$at]")
                    .append(if (who.isEmpty() && at.isEmpty()) "" else ": ")
                    .append(J.str(seg, "text", "content"))
                    .append('\n')
            }
            if (out.isNotEmpty()) {
                return out.toString().trim()
            }
            val text = J.str(t, "transcript", "transcription", "text", "content")
            return text.ifEmpty { J.pretty(if (t.size() > 0) t else J.at(r, "data") ?: r) }
        }
    }
}
