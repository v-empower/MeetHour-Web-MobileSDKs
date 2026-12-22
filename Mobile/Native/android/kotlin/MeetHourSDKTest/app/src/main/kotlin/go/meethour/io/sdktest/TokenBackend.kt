package go.meethour.io.sdktest

import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * Gets a meeting JWT from your token backend: POST {baseUrl}/jwt with {"meeting_id": "..."} answers
 * {"jwt": "...", "pcode": "..."}. The backend holds the Meet Hour client ID, client secret and password; this app
 * never sees them. The Node.js example's /api implements the route.
 */
class TokenBackend(baseUrl: String) {
    data class MeetingToken(val jwt: String, val pcode: String)

    private val baseUrl = baseUrl.trimEnd('/')

    /** Blocking: call it off the main thread. */
    @Throws(IOException::class)
    fun fetchMeetingJwt(meetingId: String): MeetingToken {
        val connection = URL("$baseUrl/jwt").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = 15_000
            connection.readTimeout = 20_000
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Accept", "application/json")
            connection.outputStream.use { it.write(JSONObject().put("meeting_id", meetingId).toString().toByteArray()) }
            val status = connection.responseCode
            val stream = if (status >= 400) connection.errorStream else connection.inputStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            return parse(status, text)
        } finally {
            connection.disconnect()
        }
    }

    companion object {
        /** Turns the backend's answer into a token, or an error with the backend's message. */
        @Throws(IOException::class)
        fun parse(status: Int, text: String): MeetingToken {
            val json = try {
                JSONObject(text.ifEmpty { "{}" })
            } catch (e: JSONException) {
                throw IOException("The token backend did not answer with JSON (HTTP $status).")
            }
            if (status >= 400 || !json.optBoolean("success", true)) {
                throw IOException("Token backend: " + json.optString("message", json.optString("error", "HTTP $status")))
            }
            val jwt = json.optString("jwt", "")
            if (jwt.isEmpty()) throw IOException("The token backend answered without a jwt.")
            return MeetingToken(jwt, json.optString("pcode", ""))
        }
    }
}
