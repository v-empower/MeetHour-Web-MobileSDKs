package go.meethour.io.sdktest.pages

import android.net.Uri
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.MediaController
import android.widget.VideoView
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/** Recordings: cloud recordings with play, download and delete, and the default recording storage. */
class RecordingsPage(activity: MainActivity) : Page(activity) {
    private val recordings = mutableListOf<JsonObject>()
    private var page = 1
    private var totalPages = 1
    private var loading = false
    private var error: Throwable? = null

    override val title = "Recordings"

    override val subtitle = "Cloud recordings of your meetings."

    override val icon = R.drawable.ic_video_library

    override val sdkMethods: List<String>
        get() = listOf("recordings.listRecordings", "recordings.getRecording", "recordings.deleteRecording", "storage.saveDefaultStorage")

    override fun load() {
        load(true)
    }

    private fun load(reset: Boolean) {
        if (reset) {
            page = 1
            recordings.clear()
        }
        loading = true
        error = null
        render()
        val q = J.m("limit", PAGE_SIZE, "page", page)
        call("recordings.listRecordings", q, { c -> c.recordings().listRecordings(q) }, { res ->
            recordings.addAll(
                J.list(res, "meethour_recordings", "dropbox_recordings", "onedrive_recordings", "custom_recordings", "recordings", "meeting_recordings"),
            )
            totalPages = J.integer(res, 1, "total_pages", "data.total_pages", "last_page")
            loading = false
            render()
        }, { e ->
            loading = false
            error = e
            render()
        })
    }

    override fun build(body: LinearLayout) {
        error?.let { errorAlert(body, it) }
        val list = ui.listCard(body)
        if (recordings.isEmpty() && loading) {
            ui.loading(list)
        } else if (recordings.isEmpty()) {
            ui.empty(list, "No recordings yet. Record a meeting and it appears here.")
        }
        for (r in recordings) {
            val id = J.str(r, "recording_id", "id")
            val url = J.str(r, "recording_path", "video_share_url", "download_url", "url")
            val badges = mutableListOf<View>()
            val size = J.str(r, "recording_size", "size", "file_size")
            val length = J.str(r, "duration", "recording_duration")
            if (size.isNotEmpty()) {
                badges.add(ui.badge(size, Ui.Kind.MUTED))
            }
            if (length.isNotEmpty()) {
                badges.add(ui.badge(length, Ui.Kind.INFO))
            }
            val menu = if (url.isEmpty()) {
                ui.menuButton("Recording actions", "Play" to { play(id) }, "!Delete" to { delete(id) })
            } else {
                ui.menuButton("Recording actions", "Play" to { play(id) }, "Download" to { activity.openUrl(url) }, "!Delete" to { delete(id) })
            }
            val row = ui.listRow(
                list, null, J.strOr(r, "Recording $id", "recording_name", "topic", "meeting_name"),
                J.str(r, "meeting_id") + " · " + Format.formatWhen(J.str(r, "recording_date", "created_at")), badges, listOf(menu),
            )
            row.setOnClickListener { play(id) }
        }
        if (page < totalPages) {
            ui.button(list, "Load more", Ui.Style.OUTLINED) {
                page++
                load(false)
            }.isEnabled = !loading
        }

        val storage = ui.card(body, "Default recording storage")
        ui.muted(storage, "Where new recordings are saved.")
        val where = ui.dropdown(
            storage, "Default storage", "Local",
            "Local" to "Meet Hour cloud", "Dropbox" to "Dropbox", "OneDrive" to "OneDrive", "Custom" to "Custom (S3)",
        )
        ui.button(storage, "Save default storage", Ui.Style.OUTLINED) {
            val q = J.m("default_recording_storage", where.value)
            call("storage.saveDefaultStorage", q, { c -> c.storage().saveDefaultStorage(q) }) { r -> ui.toast(J.strOr(r, "Saved.", "message")) }
        }
    }

    /** getRecording gives the playable URL; it plays in a VideoView, or opens in another app. */
    private fun play(id: String) {
        val q = J.m("recording_id", id)
        call("recordings.getRecording", q, { c -> c.recordings().getRecording(q) }) { r ->
            val rec = J.obj(r, "recording", "data")
            val url = J.str(rec, "recording_path", "video_share_url", "download_url", "url", "recording_url")
            if (url.isEmpty()) {
                ui.toast("This recording has no playable URL yet.")
                return@call
            }
            val video = VideoView(activity)
            val controls = MediaController(activity)
            controls.setAnchorView(video)
            video.setMediaController(controls)
            video.setVideoURI(Uri.parse(url))
            val frame = FrameLayout(activity)
            frame.addView(video, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, ui.dp(220)))
            MaterialAlertDialogBuilder(activity)
                .setTitle(J.strOr(rec, "Recording $id", "recording_name", "topic"))
                .setView(frame)
                .setPositiveButton("Close", null)
                .setNeutralButton("Open / download") { _, _ -> activity.openUrl(url) }
                .setOnDismissListener { video.stopPlayback() }
                .show()
            video.setOnPreparedListener { video.start() }
        }
    }

    private fun delete(id: String) {
        ui.confirm("Delete this recording?", "This can't be undone.", "Delete", true) {
            val q = J.m("recording_id", id)
            call("recordings.deleteRecording", q, { c -> c.recordings().deleteRecording(q) }) {
                ui.toast("Recording deleted.")
                load(true)
            }
        }
    }

    private companion object {
        const val PAGE_SIZE = 10
    }
}
