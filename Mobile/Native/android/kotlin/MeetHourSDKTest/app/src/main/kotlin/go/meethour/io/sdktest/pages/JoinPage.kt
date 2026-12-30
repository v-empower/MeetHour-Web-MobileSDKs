package go.meethour.io.sdktest.pages

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.materialswitch.MaterialSwitch
import go.meethour.io.MeetHourSDK.android.MeetHourActivity
import go.meethour.io.MeetHourSDK.android.MeetHourConferenceOptions
import go.meethour.io.MeetHourSDK.android.MeetHourUserInfo
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.MeetingIds
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.core.TokenBackend
import go.meethour.io.sdktest.ui.Page

/**
 * Join: a meeting ID, a JWT from your token backend (Moderator) or none (Guest), and the conference options. Joins
 * with the Meet Hour Android SDK in its own activity. Other pages (a meeting's Join button, a webinar role) prefill it.
 */
class JoinPage(activity: MainActivity) : Page(activity) {
    private lateinit var meetingId: EditText
    private lateinit var displayName: EditText
    private lateinit var backendUrl: EditText
    private lateinit var joinAs: MaterialButtonToggleGroup
    private lateinit var audioMuted: MaterialSwitch
    private lateinit var videoMuted: MaterialSwitch
    private lateinit var audioOnly: MaterialSwitch
    private lateinit var prejoin: MaterialSwitch
    private lateinit var hideInvite: MaterialSwitch
    private lateinit var status: TextView
    private lateinit var joinButton: Button
    private lateinit var progress: View

    /** Passcode from the page that asked for the join (it opens the meeting without asking for it). */
    private var pendingPcode = ""

    /** A JWT from the page that asked for the join (a webinar role); used instead of asking the backend. */
    private var pendingJwt = ""

    override val title: String
        get() = activity.getString(R.string.page_title)

    override val subtitle: String
        get() = activity.getString(R.string.page_subtitle)

    override val icon: Int
        get() = R.drawable.ic_videocam

    override val needsConnection: Boolean
        get() = false

    override fun build(body: LinearLayout) {
        // The layout is inflated in createView.
    }

    override fun createView(): View {
        val root = LayoutInflater.from(activity).inflate(R.layout.page_join, null, false)
        ui.headerCard(root.findViewById<FrameLayout>(R.id.headerSlot), icon, title, subtitle)
        meetingId = root.findViewById(R.id.meetingId)
        displayName = root.findViewById(R.id.displayName)
        backendUrl = root.findViewById(R.id.backendUrl)
        joinAs = root.findViewById(R.id.joinAs)
        audioMuted = root.findViewById(R.id.audioMuted)
        videoMuted = root.findViewById(R.id.videoMuted)
        audioOnly = root.findViewById(R.id.audioOnly)
        prejoin = root.findViewById(R.id.prejoin)
        hideInvite = root.findViewById(R.id.hideInvite)
        status = root.findViewById(R.id.status)
        joinButton = root.findViewById(R.id.joinButton)
        progress = root.findViewById(R.id.progress)

        backendUrl.setText(session.backendUrl)
        displayName.setText(session.prefs?.getString("display_name", session.userName))
        meetingId.setText(session.prefs?.getString("meeting_id", ""))
        session.takePendingJoin()?.let { pending ->
            meetingId.setText(pending.meetingId)
            pendingPcode = pending.pcode
            pendingJwt = pending.jwt
            if (pendingJwt.isNotEmpty()) {
                status.text = "Joins as ${pending.label} with the webinar's role token."
                status.setBackgroundColor(ui.color(R.color.mh_primary_soft))
                status.setTextColor(ui.color(R.color.mh_primary))
                status.visibility = View.VISIBLE
            }
        }
        joinButton.setOnClickListener { onJoin() }
        root.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        return root
    }

    private fun onJoin() {
        val room = MeetingIds.fromInput(meetingId.text.toString())
        val backend = backendUrl.text.toString().trim()
        val asModerator = joinAs.checkedButtonId == R.id.asModerator
        if (room.isEmpty()) {
            showError(activity.getString(R.string.error_meeting_id))
            return
        }
        if (asModerator && backend.isEmpty()) {
            showError(activity.getString(R.string.error_backend))
            return
        }
        session.prefs?.edit()
            ?.putString("display_name", displayName.text.toString().trim())
            ?.putString("meeting_id", room)
            ?.apply()
        if (backend != session.backendUrl) {
            session.saveUrls(backend, session.apiUrl)
        }
        if (!asModerator) {
            launch(room, null, pendingPcode)
            return
        }
        if (pendingJwt.isNotEmpty()) {
            launch(room, pendingJwt, pendingPcode)
            return
        }
        setBusy(true)
        session.background({ TokenBackend(backend).fetchMeetingJwt(room, null) }, { token ->
            if (isAlive) {
                setBusy(false)
                launch(room, token.jwt, token.pcode.ifEmpty { pendingPcode })
            }
        }, { e ->
            if (isAlive) {
                setBusy(false)
                showError(Session.describeError(e))
            }
        })
    }

    /** Opens the conference in the SDK's own activity. A null token joins as a guest. */
    private fun launch(room: String, jwt: String?, pcode: String?) {
        status.visibility = View.GONE
        val builder = MeetHourConferenceOptions.Builder()
            .setRoom(room)
            .setAudioMuted(audioMuted.isChecked)
            .setVideoMuted(videoMuted.isChecked)
            .setAudioOnly(audioOnly.isChecked)
            .setPrejoinPageEnabled(prejoin.isChecked)
            .setDisableInviteFunctions(hideInvite.isChecked)
        if (!jwt.isNullOrEmpty()) {
            builder.setToken(jwt)
        }
        if (!pcode.isNullOrEmpty()) {
            builder.setPcode(pcode)
        }
        val name = displayName.text.toString().trim()
        if (name.isNotEmpty()) {
            val user = Bundle()
            user.putString("displayName", name)
            builder.setUserInfo(MeetHourUserInfo(user))
        }
        MeetHourActivity.launch(activity, builder.build())
    }

    private fun setBusy(busy: Boolean) {
        joinButton.isEnabled = !busy
        joinButton.setText(if (busy) R.string.getting_jwt else R.string.join)
        progress.visibility = if (busy) View.VISIBLE else View.GONE
    }

    private fun showError(message: String) {
        status.setBackgroundColor(ui.color(R.color.mh_danger_soft))
        status.setTextColor(ui.color(R.color.mh_danger))
        status.text = message
        status.visibility = View.VISIBLE
    }
}
