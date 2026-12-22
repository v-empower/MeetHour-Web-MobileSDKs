package go.meethour.io.sdktest

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.materialswitch.MaterialSwitch
import go.meethour.io.MeetHourSDK.android.BroadcastEvent
import go.meethour.io.MeetHourSDK.android.BroadcastIntentHelper
import go.meethour.io.MeetHourSDK.android.MeetHour
import go.meethour.io.MeetHourSDK.android.MeetHourActivity
import go.meethour.io.MeetHourSDK.android.MeetHourConferenceOptions
import go.meethour.io.MeetHourSDK.android.MeetHourUserInfo
import java.net.URL
import java.util.concurrent.Executors

/**
 * Join screen: a meeting ID, a JWT from your token backend (or none, as a guest) and the conference options.
 * The native SDK has no REST client; scheduling and the other API screens are in the Flutter and React Native
 * examples.
 */
class MainActivity : AppCompatActivity() {
    private val executor = Executors.newSingleThreadExecutor()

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

    private val broadcastReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) = onBroadcastReceived(intent)
    }

    /**
     * Edge to edge (always on from Android 15): the blue header runs under the status bar, and the bar with the Join
     * button stays above the navigation bar and the keyboard.
     */
    private fun applyWindowInsets() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val header = findViewById<View>(R.id.header)
        val bottomBar = findViewById<View>(R.id.bottomBar)
        val density = resources.displayMetrics.density
        val side = Math.round(16 * density)
        val gap = Math.round(12 * density)
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { _, windowInsets ->
            val bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            header.setPadding(side + bars.left, gap + bars.top, side + bars.right, gap)
            bottomBar.setPadding(side + bars.left, gap, side + bars.right, gap + maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        applyWindowInsets()

        findViewById<TextView>(R.id.stackLabel).text = "SDK example · Android Kotlin"
        meetingId = findViewById(R.id.meetingId)
        displayName = findViewById(R.id.displayName)
        backendUrl = findViewById(R.id.backendUrl)
        joinAs = findViewById(R.id.joinAs)
        audioMuted = findViewById(R.id.audioMuted)
        videoMuted = findViewById(R.id.videoMuted)
        audioOnly = findViewById(R.id.audioOnly)
        prejoin = findViewById(R.id.prejoin)
        hideInvite = findViewById(R.id.hideInvite)
        status = findViewById(R.id.status)
        joinButton = findViewById(R.id.joinButton)
        progress = findViewById(R.id.progress)

        val prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        backendUrl.setText(prefs.getString("backend_url", BuildConfig.MEETHOUR_BACKEND_URL))
        displayName.setText(prefs.getString("display_name", ""))
        meetingId.setText(prefs.getString("meeting_id", ""))

        // Defaults merged into every join.
        MeetHour.setDefaultConferenceOptions(
            MeetHourConferenceOptions.Builder()
                .setServerURL(URL(BuildConfig.MEETHOUR_SERVER_URL))
                .setWelcomePageEnabled(false)
                .setFeatureFlag("recording.enabled", true)
                .build()
        )

        joinButton.setOnClickListener { onJoin() }
        registerForBroadcastMessages()
    }

    override fun onDestroy() {
        LocalBroadcastManager.getInstance(this).unregisterReceiver(broadcastReceiver)
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun onJoin() {
        val room = MeetingIds.fromInput(meetingId.text.toString())
        val backend = backendUrl.text.toString().trim()
        val asModerator = joinAs.checkedButtonId == R.id.asModerator
        when {
            room.isEmpty() -> return showError(getString(R.string.error_meeting_id))
            asModerator && backend.isEmpty() -> return showError(getString(R.string.error_backend))
        }
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
            .putString("backend_url", backend)
            .putString("display_name", displayName.text.toString().trim())
            .putString("meeting_id", room)
            .apply()

        if (!asModerator) return launch(room, jwt = null, pcode = null)

        setBusy(true)
        executor.execute {
            val result = runCatching { TokenBackend(backend).fetchMeetingJwt(room) }
            runOnUiThread {
                setBusy(false)
                result.fold(
                    onSuccess = { launch(room, it.jwt, it.pcode) },
                    onFailure = { showError(it.message ?: it.toString()) },
                )
            }
        }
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
        if (!jwt.isNullOrEmpty()) builder.setToken(jwt)
        if (!pcode.isNullOrEmpty()) builder.setPcode(pcode)
        val name = displayName.text.toString().trim()
        if (name.isNotEmpty()) {
            builder.setUserInfo(MeetHourUserInfo(Bundle().apply { putString("displayName", name) }))
        }
        MeetHourActivity.launch(this, builder.build())
    }

    private fun setBusy(busy: Boolean) {
        joinButton.isEnabled = !busy
        joinButton.setText(if (busy) R.string.getting_jwt else R.string.join)
        progress.visibility = if (busy) View.VISIBLE else View.GONE
    }

    private fun showError(message: String) {
        status.text = message
        status.visibility = View.VISIBLE
    }

    private fun registerForBroadcastMessages() {
        // Every event the SDK sends. Add only the ones you need, e.g. BroadcastEvent.Type.CONFERENCE_TERMINATED.
        val filter = IntentFilter()
        BroadcastEvent.Type.values().forEach { filter.addAction(it.action) }
        LocalBroadcastManager.getInstance(this).registerReceiver(broadcastReceiver, filter)
    }

    private fun onBroadcastReceived(intent: Intent?) {
        val event = BroadcastEvent(intent ?: return)
        when (event.type) {
            BroadcastEvent.Type.CONFERENCE_JOINED -> Log.i(TAG, "Conference joined: ${event.data["url"]}")
            BroadcastEvent.Type.CONFERENCE_TERMINATED -> Log.i(TAG, "Conference ended: ${event.data["url"]}")
            BroadcastEvent.Type.PARTICIPANT_JOINED -> Log.i(TAG, "Participant joined: ${event.data["name"]}")
            else -> Unit
        }
    }

    /** Example of sending an action to the SDK: hangs up the current meeting. */
    @Suppress("unused")
    private fun hangUp() {
        LocalBroadcastManager.getInstance(applicationContext).sendBroadcast(BroadcastIntentHelper.buildHangUpIntent())
    }

    private companion object {
        const val TAG = "MeetHourExample"
        const val PREFS = "meethour_example"
    }
}
