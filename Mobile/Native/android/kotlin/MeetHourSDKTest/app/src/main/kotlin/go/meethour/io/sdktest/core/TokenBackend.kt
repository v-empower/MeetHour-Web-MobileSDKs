package go.meethour.io.sdktest.core

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.IOException
import java.io.InputStream
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException

/**
 * Talks to your own token backend, which holds the Meet Hour client ID, client secret, e-mail and password and
 * signs in for the app (contract in Web/_shared/PAGES.md, "Token backend"):
 * - `POST {backend}/token` answers `{"access_token": "..."}`: the app calls the REST API with it
 *   through the Java SDK;
 * - `POST {backend}/jwt` with `{"meeting_id": "...", "contact_id": 12}` answers
 *   `{"jwt": "...", "pcode": "..."}`: the app joins with it;
 * - `GET {backend}/webhooks/events` answers `{"events": [...]}`: the webhook events the backend
 *   received.
 *
 * The Node.js example's /api implements all three. Blocking: call it off the main thread.
 */
class TokenBackend(baseUrl: String?) {
    /** A meeting JWT. pcode may be empty. */
    data class MeetingToken(val jwt: String, val pcode: String)

    val baseUrl: String = baseUrl.orEmpty().trim().trimEnd('/')

    @Throws(IOException::class)
    fun fetchAccessToken(): String = parseAccessToken(send("POST", "token", "{}"))

    @Throws(IOException::class)
    fun fetchMeetingJwt(meetingId: String, contactId: Int?): MeetingToken {
        val body = JsonObject()
        body.addProperty("meeting_id", meetingId)
        if (contactId != null) {
            body.addProperty("contact_id", contactId)
        }
        return parseMeetingToken(send("POST", "jwt", body.toString()))
    }

    @Throws(IOException::class)
    fun fetchWebhookEvents(): List<JsonObject> = J.list(send("GET", "webhooks/events", null), "events")

    private fun send(method: String, path: String, body: String?): JsonObject {
        if (baseUrl.isEmpty()) {
            throw IOException("Set the token backend URL in Settings first.")
        }
        val connection = try {
            URL("$baseUrl/$path").openConnection() as HttpURLConnection
        } catch (_: IOException) {
            throw IOException("The token backend URL $baseUrl is not valid.")
        } catch (_: IllegalArgumentException) {
            throw IOException("The token backend URL $baseUrl is not valid.")
        }
        try {
            connection.requestMethod = method
            connection.connectTimeout = 15000
            connection.readTimeout = 20000
            connection.setRequestProperty("Accept", "application/json")
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            val text = read(if (status >= 400) connection.errorStream else connection.inputStream)
            return parse(status, text)
        } catch (_: SocketTimeoutException) {
            throw IOException("The token backend did not answer within 20 s.")
        } catch (_: ConnectException) {
            throw IOException("Could not reach the token backend at $baseUrl.")
        } catch (_: UnknownHostException) {
            throw IOException("Could not reach the token backend at $baseUrl.")
        } finally {
            connection.disconnect()
        }
    }

    companion object {
        /** The backend's answer as JSON, or an IOException with its message. */
        @Throws(IOException::class)
        internal fun parse(status: Int, text: String?): JsonObject {
            val json = try {
                JsonParser.parseString(if (text.isNullOrEmpty()) "{}" else text).takeIf { it.isJsonObject }?.asJsonObject
            } catch (_: RuntimeException) {
                null // not JSON
            }
            if (json == null) {
                if (status >= 400) {
                    throw IOException("Token backend: HTTP $status")
                }
                throw IOException("The token backend did not answer with JSON (HTTP $status).")
            }
            val success = json.get("success")
            val failed = success != null && success.isJsonPrimitive && success.asJsonPrimitive.isBoolean && !success.asBoolean
            if (status >= 400 || failed) {
                throw IOException("Token backend: " + J.strOr(json, "HTTP $status", "message", "error"))
            }
            return json
        }

        @Throws(IOException::class)
        internal fun parseAccessToken(json: JsonObject): String {
            val token = J.str(json, "access_token", "data.access_token")
            if (token.isEmpty()) {
                throw IOException("The token backend answered without an access_token.")
            }
            return token
        }

        @Throws(IOException::class)
        internal fun parseMeetingToken(json: JsonObject): MeetingToken {
            val jwt = J.str(json, "jwt", "data.jwt")
            if (jwt.isEmpty()) {
                throw IOException("The token backend answered without a jwt.")
            }
            return MeetingToken(jwt, J.str(json, "pcode", "data.pcode"))
        }

        private fun read(stream: InputStream?): String = stream?.use { it.readBytes().toString(Charsets.UTF_8) }.orEmpty()
    }
}
