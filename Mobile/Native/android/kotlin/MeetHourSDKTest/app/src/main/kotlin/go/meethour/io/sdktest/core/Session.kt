package go.meethour.io.sdktest.core

import android.content.Context
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import com.google.gson.JsonObject
import go.meethour.io.javasdk.MeetHourClient
import go.meethour.io.javasdk.exceptions.MeetHourApiException
import go.meethour.io.javasdk.exceptions.MeetHourException
import go.meethour.io.sdktest.BuildConfig
import java.io.IOException
import java.util.Locale
import java.util.concurrent.Executors

/**
 * App-wide state: the token backend URL, the Meet Hour Java SDK client and the last SDK calls (for the "API calls on
 * this page" panel). The access token is kept in memory only; on start the app asks the backend for a new one.
 */
object Session {
    /** A join asked for on another screen (a meeting row, a webinar role): read and cleared by the Join screen. */
    class JoinRequest(
        val meetingId: String,
        val pcode: String,
        jwt: String? = "",
        label: String? = "",
    ) {
        /** A JWT that came with the request (a webinar role link); empty to ask the backend. */
        val jwt: String = jwt.orEmpty()

        /** What the JWT joins as, e.g. "Panelist". */
        val label: String = label.orEmpty()
    }

    private const val PREFS = "meethour_example"

    private val executor = Executors.newFixedThreadPool(4)
    private val main = Handler(Looper.getMainLooper())
    private val listeners = mutableListOf<() -> Unit>()

    /** The last SDK calls, newest first. */
    val calls = mutableListOf<ApiCall>()

    var prefs: SharedPreferences? = null
        private set
    var backendUrl: String = BuildConfig.MEETHOUR_BACKEND_URL
        private set
    var apiUrl: String = BuildConfig.MEETHOUR_API_URL
        private set
    private var client: MeetHourClient? = null
    var isConnecting = false
        private set
    var connectError: String? = null
        private set
    var userEmail = ""
        private set
    var userName = ""
        private set
    var userDetailsError: String? = null
        private set

    /** account.getUserDetails' data, as read when connecting. */
    var userDetails = JsonObject()
        private set
    private var pendingJoin: JoinRequest? = null

    val isConnected: Boolean
        get() = client != null

    fun init(context: Context) {
        if (prefs != null) {
            return
        }
        val p = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs = p
        backendUrl = p.getString("backend_url", backendUrl) ?: backendUrl
        apiUrl = p.getString("api_url", apiUrl) ?: apiUrl
    }

    // ---- listeners ----

    fun addListener(listener: () -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: () -> Unit) {
        listeners.remove(listener)
    }

    private fun notifyListeners() {
        listeners.toList().forEach { it() }
    }

    // ---- state ----

    fun saveUrls(backend: String, api: String) {
        backendUrl = backend.trim()
        apiUrl = api.trim().ifEmpty { BuildConfig.MEETHOUR_API_URL }
        prefs?.edit()?.putString("backend_url", backendUrl)?.putString("api_url", apiUrl)?.apply()
        notifyListeners()
    }

    fun backend(): TokenBackend = TokenBackend(backendUrl)

    fun requestJoin(request: JoinRequest) {
        pendingJoin = request
        notifyListeners()
    }

    fun hasPendingJoin(): Boolean = pendingJoin != null

    fun takePendingJoin(): JoinRequest? = pendingJoin.also { pendingJoin = null }

    // ---- connect ----

    /** Gets an access token from the backend, builds the SDK client and reads who is connected. */
    fun connect(done: ((Boolean) -> Unit)? = null) {
        isConnecting = true
        connectError = null
        notifyListeners()
        executor.execute {
            var c: MeetHourClient? = null
            var error: String? = null
            var details: JsonObject? = null
            var detailsError: String? = null
            try {
                val token = backend().fetchAccessToken()
                val built = MeetHourClient.builder().baseUrl(apiUrl).accessToken(token).build()
                c = built
                // Who is connected. A failure here doesn't undo the connection: the token works, and user details
                // also read billing data, which fails on an API without Stripe.
                try {
                    details = track("account.getUserDetails", J.m()) { built.account().getUserDetails() }
                } catch (e: Exception) {
                    detailsError = describeError(e)
                }
            } catch (e: Exception) {
                error = describeError(e)
            }
            main.post {
                isConnecting = false
                client = if (error == null) c else null
                connectError = error
                userDetailsError = detailsError
                userDetails = details?.let { J.obj(it, "data") } ?: JsonObject()
                userEmail = J.str(userDetails, "email")
                userName = J.str(userDetails, "name")
                notifyListeners()
                done?.invoke(error == null)
            }
        }
    }

    fun disconnect() {
        client = null
        userEmail = ""
        userName = ""
        userDetails = JsonObject()
        notifyListeners()
    }

    // ---- SDK calls ----

    /**
     * Runs one SDK call off the main thread and records it for the API panel. `method` is the SDK name, e.g.
     * `meetings.viewMeeting`. One of the callbacks runs on the main thread.
     */
    fun <T> run(
        method: String,
        params: Map<String, Any?>,
        call: (MeetHourClient) -> T,
        ok: (T) -> Unit,
        failed: (Throwable) -> Unit,
    ) {
        val c = client
        if (c == null) {
            failed(IllegalStateException("Not connected. Connect on the Home screen first."))
            return
        }
        executor.execute {
            try {
                val result = track(method, params) { call(c) }
                main.post { ok(result) }
            } catch (e: Throwable) {
                main.post { failed(e) }
            }
        }
    }

    /** Runs blocking work (the token backend) off the main thread. */
    fun <T> background(work: () -> T, ok: (T) -> Unit, failed: (Throwable) -> Unit) {
        executor.execute {
            try {
                val result = work()
                main.post { ok(result) }
            } catch (e: Throwable) {
                main.post { failed(e) }
            }
        }
    }

    private fun <T> track(method: String, params: Map<String, Any?>, work: () -> T): T {
        val request = J.pretty(Forms.printable(params))
        try {
            val result = work()
            val response = if (result is String) truncate(result) else J.pretty(result)
            record(ApiCall(method, request, response, null, 200))
            return result
        } catch (e: MeetHourApiException) {
            record(ApiCall(method, request, e.body?.let { truncate(it) } ?: e.message.orEmpty(), e.message, e.status))
            throw e
        } catch (e: Exception) {
            record(ApiCall(method, request, "", describeError(e), 0))
            throw e
        }
    }

    private fun truncate(s: String): String = if (s.length > 4000) s.substring(0, 4000) + "\n…" else s

    private fun record(call: ApiCall) {
        main.post {
            calls.add(0, call)
            if (calls.size > 50) {
                calls.removeAt(calls.size - 1)
            }
            notifyListeners()
        }
    }

    /** The API's message, never a stack trace. */
    fun describeError(error: Throwable): String {
        if (error is MeetHourException || error is IOException || error is IllegalStateException ||
            error is IllegalArgumentException
        ) {
            val m = error.message
            return if (m.isNullOrEmpty()) error.javaClass.simpleName else m
        }
        return error.toString()
    }

    /** HTTP status of an API error; 0 for anything else. */
    fun statusOf(error: Throwable): Int = (error as? MeetHourApiException)?.status ?: 0

    /** The plan lacks the feature (code 1181, or 402/403 that talks about the plan), e.g. webinars without the Webinar plan. */
    fun isPlanError(error: Throwable): Boolean {
        val e = error as? MeetHourApiException ?: return false
        val m = e.message.orEmpty().lowercase(Locale.ROOT)
        return "1181" == e.code || e.status == 402 ||
            (e.status == 403 && (m.contains("plan") || m.contains("upgrade") || m.contains("subscription")))
    }
}
