// The Meet Hour Android SDK sends its conference events through LocalBroadcastManager, so the app listens there.
@file:Suppress("DEPRECATION")

package go.meethour.io.sdktest

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.util.Log
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import com.google.android.material.bottomnavigation.BottomNavigationView
import go.meethour.io.MeetHourSDK.android.BroadcastEvent
import go.meethour.io.MeetHourSDK.android.BroadcastIntentHelper
import go.meethour.io.MeetHourSDK.android.MeetHour
import go.meethour.io.MeetHourSDK.android.MeetHourConferenceOptions
import go.meethour.io.sdktest.core.Session
import go.meethour.io.sdktest.pages.HomePage
import go.meethour.io.sdktest.pages.JoinPage
import go.meethour.io.sdktest.pages.MeetingsPage
import go.meethour.io.sdktest.pages.MorePage
import go.meethour.io.sdktest.pages.SchedulePage
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.MalformedURLException
import java.net.URL
import kotlin.math.roundToInt

/**
 * The app shell: blue header with the Meet Hour logo, the current page, and the bottom tabs Home, Meetings, Schedule,
 * Join and More. Pages opened from a tab (More's pages, meeting details) stack above it; Back closes them.
 *
 * REST calls go through the Meet Hour Java SDK with an access token from your token backend; joining uses the Meet
 * Hour Android SDK (meet-hour-sdk) with a meeting JWT from the same backend. No client secret is in the app.
 */
class MainActivity : AppCompatActivity() {
    private val stack = ArrayDeque<Page>()
    private val session = Session
    private lateinit var content: FrameLayout
    private lateinit var nav: BottomNavigationView
    private lateinit var back: View
    private var switchingTab = false

    private lateinit var openDocument: ActivityResultLauncher<Array<String>>
    private var onDocumentOpened: ((Uri) -> Unit)? = null
    private lateinit var createDocument: ActivityResultLauncher<String>
    private var onDocumentCreated: ((Uri) -> Unit)? = null

    private val sessionListener: () -> Unit = { onSessionChanged() }

    private val broadcastReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent?) {
            onBroadcastReceived(intent)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        session.init(this)
        setContentView(R.layout.activity_main)
        content = findViewById(R.id.content)
        nav = findViewById(R.id.bottomNav)
        back = findViewById(R.id.back)
        findViewById<TextView>(R.id.stackLabel).text = "SDK example · Android Kotlin"
        applyWindowInsets()

        openDocument = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            if (uri != null) {
                onDocumentOpened?.invoke(uri)
            }
        }
        createDocument = registerForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
            if (uri != null) {
                onDocumentCreated?.invoke(uri)
            }
        }

        // Defaults merged into every join.
        val serverUrl = try {
            URL(BuildConfig.MEETHOUR_SERVER_URL)
        } catch (e: MalformedURLException) {
            throw IllegalStateException("MEETHOUR_SERVER_URL is not a URL", e)
        }
        MeetHour.setDefaultConferenceOptions(
            MeetHourConferenceOptions.Builder()
                .setServerURL(serverUrl)
                .setWelcomePageEnabled(false)
                .setFeatureFlag("recording.enabled", true)
                .build()
        )
        registerForBroadcastMessages()

        nav.setOnItemSelectedListener { item ->
            showTab(item.itemId)
            true
        }
        nav.setOnItemReselectedListener { item ->
            if (stack.size > 1) {
                showTab(item.itemId)
            }
        }
        back.setOnClickListener { goBack() }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    stack.size > 1 -> goBack()
                    nav.selectedItemId != R.id.tab_home -> nav.selectedItemId = R.id.tab_home
                    else -> finish()
                }
            }
        })
        session.addListener(sessionListener)
        showTab(R.id.tab_home)
        if (!session.isConnected && !session.isConnecting && session.backendUrl.isNotEmpty()) {
            session.connect()
        }
    }

    override fun onDestroy() {
        session.removeListener(sessionListener)
        stack.forEach { it.destroy() }
        LocalBroadcastManager.getInstance(this).unregisterReceiver(broadcastReceiver)
        super.onDestroy()
    }

    /**
     * Edge to edge (always on from Android 15): the blue header runs under the status bar, the bottom tabs pad
     * themselves for the navigation bar, and the keyboard pushes the page up (the tabs hide while it is open).
     */
    private fun applyWindowInsets() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val header = findViewById<View>(R.id.header)
        val side = (16 * resources.displayMetrics.density).roundToInt()
        val gap = (12 * resources.displayMetrics.density).roundToInt()
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            header.setPadding(side + bars.left, gap + bars.top, side + bars.right, gap)
            val keyboard = insets.isVisible(WindowInsetsCompat.Type.ime())
            nav.visibility = if (keyboard) View.GONE else View.VISIBLE
            content.setPadding(bars.left, 0, bars.right, if (keyboard) ime.bottom else 0)
            insets
        }
    }

    // ---- navigation ----

    private fun rootFor(tabId: Int): Page = when (tabId) {
        R.id.tab_meetings -> MeetingsPage(this)
        R.id.tab_schedule -> SchedulePage(this, null)
        R.id.tab_join -> JoinPage(this)
        R.id.tab_more -> MorePage(this)
        else -> HomePage(this)
    }

    private fun showTab(tabId: Int) {
        while (stack.isNotEmpty()) {
            stack.removeLast().destroy()
        }
        stack.addLast(rootFor(tabId))
        display()
    }

    /** Selects a bottom tab (and shows its root page). */
    fun selectTab(tabId: Int) {
        if (nav.selectedItemId == tabId) {
            showTab(tabId)
        } else {
            nav.selectedItemId = tabId
        }
    }

    /** Opens a page above the current one. */
    fun open(page: Page) {
        stack.addLast(page)
        display()
    }

    /** Closes the top page. */
    fun goBack() {
        if (stack.size > 1) {
            stack.removeLast().destroy()
            display()
            stack.last().onReturn()
        }
    }

    private fun display() {
        val top = stack.last()
        content.removeAllViews()
        val v = top.view()
        (v.parent as? FrameLayout)?.removeView(v)
        content.addView(v, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        back.visibility = if (stack.size > 1) View.VISIBLE else View.GONE
        title = top.title
    }

    /** Another page asked to join a meeting: show the Join tab, which reads the request. */
    private fun onSessionChanged() {
        if (session.hasPendingJoin() && !switchingTab) {
            switchingTab = true
            selectTab(R.id.tab_join)
            switchingTab = false
        }
    }

    // ---- files and links ----

    /** Lets the user pick a file (CSV import, banner image). */
    fun pickFile(mimeTypes: Array<String>, onPicked: (Uri) -> Unit) {
        onDocumentOpened = onPicked
        openDocument.launch(mimeTypes)
    }

    /** Lets the user choose where to save a CSV file. */
    fun saveFile(suggestedName: String, onChosen: (Uri) -> Unit) {
        onDocumentCreated = onChosen
        createDocument.launch(suggestedName)
    }

    @Throws(IOException::class)
    fun readBytes(uri: Uri): ByteArray {
        val input = contentResolver.openInputStream(uri) ?: throw IOException("Could not open the file.")
        return input.use { stream ->
            ByteArrayOutputStream().use { out ->
                stream.copyTo(out, 8192)
                out.toByteArray()
            }
        }
    }

    @Throws(IOException::class)
    fun writeText(uri: Uri, text: String) {
        val out = contentResolver.openOutputStream(uri) ?: throw IOException("Could not write the file.")
        out.use { it.write(text.toByteArray(Charsets.UTF_8)) }
    }

    /** The file name a document picker returned, for uploads. */
    fun displayName(uri: Uri): String {
        try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    return c.getString(0)
                }
            }
        } catch (_: RuntimeException) {
            // fall through
        }
        return uri.lastPathSegment ?: "file"
    }

    fun openUrl(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: RuntimeException) {
            Ui(this).toast("No app can open $url")
        }
    }

    // ---- conference events ----

    private fun registerForBroadcastMessages() {
        val intentFilter = IntentFilter()
        // Every event the SDK sends. Add only the ones you need, e.g. BroadcastEvent.Type.CONFERENCE_TERMINATED.
        for (type in BroadcastEvent.Type.entries) {
            intentFilter.addAction(type.action)
        }
        LocalBroadcastManager.getInstance(this).registerReceiver(broadcastReceiver, intentFilter)
    }

    private fun onBroadcastReceived(intent: Intent?) {
        if (intent == null) {
            return
        }
        val event = BroadcastEvent(intent)
        when (event.type) {
            BroadcastEvent.Type.CONFERENCE_JOINED -> Log.i(TAG, "Conference joined: " + event.data["url"])
            BroadcastEvent.Type.CONFERENCE_TERMINATED -> Log.i(TAG, "Conference ended: " + event.data["url"])
            BroadcastEvent.Type.PARTICIPANT_JOINED -> Log.i(TAG, "Participant joined: " + event.data["name"])
            else -> Unit
        }
    }

    /** Example of sending an action to the SDK: hangs up the current meeting. */
    @Suppress("unused")
    private fun hangUp() {
        val hangUp = BroadcastIntentHelper.buildHangUpIntent()
        LocalBroadcastManager.getInstance(applicationContext).sendBroadcast(hangUp)
    }

    private companion object {
        const val TAG = "MeetHourExample"
    }
}
