package go.meethour.io.android.sdktest.core;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Talks to your own token backend, which holds the Meet Hour client ID, client secret, e-mail and password and
 * signs in for the app (contract in Web/_shared/PAGES.md, "Token backend"):
 * <ul>
 *   <li>{@code POST {backend}/token} answers {@code {"access_token": "..."}}: the app calls the REST API with it
 *   through the Java SDK;</li>
 *   <li>{@code POST {backend}/jwt} with {@code {"meeting_id": "...", "contact_id": 12}} answers
 *   {@code {"jwt": "...", "pcode": "..."}}: the app joins with it;</li>
 *   <li>{@code GET {backend}/webhooks/events} answers {@code {"events": [...]}}: the webhook events the backend
 *   received.</li>
 * </ul>
 * The Node.js example's /api implements all three. Blocking: call it off the main thread.
 */
public final class TokenBackend {
    /** A meeting JWT. pcode may be empty. */
    public static final class MeetingToken {
        public final String jwt;
        public final String pcode;

        MeetingToken(String jwt, String pcode) {
            this.jwt = jwt;
            this.pcode = pcode;
        }
    }

    private final String baseUrl;

    public TokenBackend(String baseUrl) {
        String b = baseUrl == null ? "" : baseUrl.trim();
        while (b.endsWith("/")) {
            b = b.substring(0, b.length() - 1);
        }
        this.baseUrl = b;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public String fetchAccessToken() throws IOException {
        return parseAccessToken(send("POST", "token", "{}"));
    }

    public MeetingToken fetchMeetingJwt(String meetingId, Integer contactId) throws IOException {
        JsonObject body = new JsonObject();
        body.addProperty("meeting_id", meetingId);
        if (contactId != null) {
            body.addProperty("contact_id", contactId);
        }
        return parseMeetingToken(send("POST", "jwt", body.toString()));
    }

    public List<JsonObject> fetchWebhookEvents() throws IOException {
        return J.list(send("GET", "webhooks/events", null), "events");
    }

    private JsonObject send(String method, String path, String body) throws IOException {
        if (baseUrl.isEmpty()) {
            throw new IOException("Set the token backend URL in Settings first.");
        }
        HttpURLConnection connection;
        try {
            connection = (HttpURLConnection) new URL(baseUrl + "/" + path).openConnection();
        } catch (IOException | IllegalArgumentException e) {
            throw new IOException("The token backend URL " + baseUrl + " is not valid.");
        }
        try {
            connection.setRequestMethod(method);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("Accept", "application/json");
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json");
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = connection.getResponseCode();
            String text = read(status >= 400 ? connection.getErrorStream() : connection.getInputStream());
            return parse(status, text);
        } catch (java.net.SocketTimeoutException e) {
            throw new IOException("The token backend did not answer within 20 s.");
        } catch (java.net.ConnectException | java.net.UnknownHostException e) {
            throw new IOException("Could not reach the token backend at " + baseUrl + ".");
        } finally {
            connection.disconnect();
        }
    }

    /** The backend's answer as JSON, or an IOException with its message. */
    static JsonObject parse(int status, String text) throws IOException {
        JsonObject json = null;
        try {
            JsonElement e = JsonParser.parseString(text == null || text.isEmpty() ? "{}" : text);
            if (e.isJsonObject()) {
                json = e.getAsJsonObject();
            }
        } catch (RuntimeException ignored) {
            // not JSON
        }
        if (json == null) {
            if (status >= 400) {
                throw new IOException("Token backend: HTTP " + status);
            }
            throw new IOException("The token backend did not answer with JSON (HTTP " + status + ").");
        }
        JsonElement success = json.get("success");
        boolean failed = success != null && success.isJsonPrimitive() && success.getAsJsonPrimitive().isBoolean()
                && !success.getAsBoolean();
        if (status >= 400 || failed) {
            throw new IOException("Token backend: " + J.strOr(json, "HTTP " + status, "message", "error"));
        }
        return json;
    }

    static String parseAccessToken(JsonObject json) throws IOException {
        String token = J.str(json, "access_token", "data.access_token");
        if (token.isEmpty()) {
            throw new IOException("The token backend answered without an access_token.");
        }
        return token;
    }

    static MeetingToken parseMeetingToken(JsonObject json) throws IOException {
        String jwt = J.str(json, "jwt", "data.jwt");
        if (jwt.isEmpty()) {
            throw new IOException("The token backend answered without a jwt.");
        }
        return new MeetingToken(jwt, J.str(json, "pcode", "data.pcode"));
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) {
            return "";
        }
        try (InputStream stream = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int n;
            while ((n = stream.read(buffer)) != -1) {
                out.write(buffer, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }
}
