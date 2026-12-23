package go.meethour.io.android.sdktest;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Gets a meeting JWT from your token backend: POST {backendUrl}/jwt with {"meeting_id": "..."} answers
 * {"jwt": "...", "pcode": "..."}. The backend holds the Meet Hour client ID, client secret and password; this app
 * never sees them. The Node.js example's /api implements the route.
 */
public final class TokenBackend {
    /** What the backend returned. pcode may be empty. */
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
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
    }

    /** Blocking: call it off the main thread. */
    public MeetingToken fetchMeetingJwt(String meetingId) throws IOException {
        JSONObject body = new JSONObject();
        try {
            body.put("meeting_id", meetingId);
        } catch (JSONException e) {
            throw new IOException(e);
        }
        HttpURLConnection connection = (HttpURLConnection) new URL(baseUrl + "/jwt").openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(20000);
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setRequestProperty("Accept", "application/json");
        try (OutputStream out = connection.getOutputStream()) {
            out.write(body.toString().getBytes(StandardCharsets.UTF_8));
        }
        int status = connection.getResponseCode();
        String text = read(status >= 400 ? connection.getErrorStream() : connection.getInputStream());
        connection.disconnect();
        return parse(status, text);
    }

    /** Turns the backend's answer into a token, or an error with the backend's message. */
    static MeetingToken parse(int status, String text) throws IOException {
        JSONObject json;
        try {
            json = new JSONObject(text == null || text.isEmpty() ? "{}" : text);
        } catch (JSONException e) {
            throw new IOException("The token backend did not answer with JSON (HTTP " + status + ").");
        }
        if (status >= 400 || !json.optBoolean("success", true)) {
            String message = json.optString("message", json.optString("error", "HTTP " + status));
            throw new IOException("Token backend: " + message);
        }
        String jwt = json.optString("jwt", "");
        if (jwt.isEmpty()) {
            throw new IOException("The token backend answered without a jwt.");
        }
        return new MeetingToken(jwt, json.optString("pcode", ""));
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
            return out.toString("UTF-8");
        }
    }
}
