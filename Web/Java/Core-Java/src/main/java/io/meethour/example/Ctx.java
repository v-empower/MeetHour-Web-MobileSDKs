package io.meethour.example;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import go.meethour.io.javasdk.exceptions.MeetHourApiException;
import go.meethour.io.javasdk.exceptions.MeetHourException;
import go.meethour.io.javasdk.exceptions.MeetHourNetworkException;
import go.meethour.io.javasdk.exceptions.MeetHourValidationException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.Part;

/** One request: its parameters, the SDK calls it made, and the alerts and field errors to show. */
public final class Ctx {
    public final HttpServletRequest request;
    public final Connection conn = Connection.get();
    public final List<Map<String, Object>> calls = new ArrayList<>();
    public final List<Ui.C> alerts = new ArrayList<>();
    public final Map<String, String> fieldErrors = new LinkedHashMap<>();
    /** Status and message of the last failed call (API Explorer shows them). */
    public int lastStatus;
    public String lastError = "";

    public Ctx(HttpServletRequest request) {
        this.request = request;
    }

    public boolean isPost() {
        return "POST".equalsIgnoreCase(request.getMethod());
    }

    public String param(String name) {
        String v = request.getParameter(name);
        return v == null ? "" : v.trim();
    }

    public String param(String name, String fallback) {
        String v = param(name);
        return v.isEmpty() ? fallback : v;
    }

    public int intParam(String name, int fallback) {
        try {
            return Integer.parseInt(param(name));
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    public List<String> params(String name) {
        String[] v = request.getParameterValues(name);
        if (v == null) {
            v = request.getParameterValues(name + "[]");
        }
        return v == null ? Collections.emptyList() : Arrays.asList(v);
    }

    /** Text content of an uploaded file, or "" when none. */
    public String file(String name) {
        try {
            if (request.getContentType() == null || !request.getContentType().startsWith("multipart/")) {
                return "";
            }
            Part part = request.getPart(name);
            if (part == null || part.getSize() == 0) {
                return "";
            }
            try (InputStream in = part.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                in.transferTo(out);
                return out.toString(StandardCharsets.UTF_8);
            }
        } catch (IOException | RuntimeException | jakarta.servlet.ServletException e) {
            return "";
        }
    }

    /** An uploaded file. */
    public static final class Upload {
        public final byte[] bytes;
        public final String filename;
        public final String contentType;

        Upload(byte[] bytes, String filename, String contentType) {
            this.bytes = bytes;
            this.filename = filename;
            this.contentType = contentType;
        }
    }

    /** The uploaded file in a multipart field, or null when none was chosen. */
    public Upload upload(String name) {
        try {
            if (request.getContentType() == null || !request.getContentType().startsWith("multipart/")) {
                return null;
            }
            Part part = request.getPart(name);
            if (part == null || part.getSize() == 0) {
                return null;
            }
            try (InputStream in = part.getInputStream()) {
                String fn = part.getSubmittedFileName();
                return new Upload(in.readAllBytes(), fn == null || fn.isEmpty() ? name : fn,
                        part.getContentType() == null ? "application/octet-stream" : part.getContentType());
            }
        } catch (IOException | RuntimeException | jakarta.servlet.ServletException e) {
            return null;
        }
    }

    /** Base URL of this app as the browser sees it (for the webhook receiver URL). */
    public String origin() {
        String scheme = request.getHeader("X-Forwarded-Proto");
        if (scheme == null) {
            scheme = request.getScheme();
        }
        String host = request.getHeader("X-Forwarded-Host");
        if (host == null) {
            host = request.getHeader("Host");
        }
        return scheme + "://" + host + request.getContextPath();
    }

    /**
     * Runs one SDK call and records it for the "API calls on this page" panel. Returns the response, or null
     * after adding an alert (and field errors) when the call failed.
     */
    public JsonObject call(String method, Object request, Supplier<JsonObject> fn) {
        Map<String, Object> entry = new LinkedHashMap<>();
        entry.put("method", method);
        entry.put("request", J.pretty(request));
        calls.add(entry);
        try {
            JsonObject res = fn.get();
            entry.put("response", J.pretty(res));
            entry.put("ok", true);
            lastStatus = 200;
            return res;
        } catch (MeetHourApiException e) {
            lastStatus = e.getStatus();
            lastError = e.getMessage();
            entry.put("response", e.getBody() == null || e.getBody().isEmpty() ? e.getMessage() : prettyBody(e.getBody()));
            entry.put("ok", false);
            JsonObject errors = e.getErrors();
            if (errors != null) {
                for (Map.Entry<String, JsonElement> f : errors.entrySet()) {
                    JsonElement v = f.getValue();
                    fieldErrors.put(f.getKey(), v.isJsonArray() && v.getAsJsonArray().size() > 0
                            ? v.getAsJsonArray().get(0).getAsString() : v.toString());
                }
            }
            alerts.add(Ui.alert("danger", label(method) + " failed", e.getMessage() == null ? "HTTP " + e.getStatus() : e.getMessage()));
        } catch (MeetHourValidationException e) {
            lastStatus = 0;
            lastError = e.getMessage();
            entry.put("response", "Not sent: missing " + String.join(", ", e.getMissingFields()));
            entry.put("ok", false);
            for (String f : e.getMissingFields()) {
                fieldErrors.put(f, "Required.");
            }
            alerts.add(Ui.alert("danger", label(method) + " was not sent", "Missing: " + String.join(", ", e.getMissingFields())));
        } catch (MeetHourNetworkException e) {
            lastStatus = 0;
            lastError = "Could not reach Meet Hour";
            entry.put("response", "Network error: " + e.getMessage());
            entry.put("ok", false);
            alerts.add(Ui.alert("danger", "Could not reach Meet Hour", "Check MEETHOUR_BASE_URL and your connection."));
        } catch (MeetHourException | IllegalArgumentException e) {
            lastStatus = 0;
            lastError = e.getMessage();
            entry.put("response", String.valueOf(e.getMessage()));
            entry.put("ok", false);
            alerts.add(Ui.alert("danger", label(method) + " failed", String.valueOf(e.getMessage())));
        }
        return null;
    }

    private static String prettyBody(String body) {
        try {
            com.google.gson.JsonElement e = com.google.gson.JsonParser.parseString(body);
            if (e.isJsonObject()) {
                // A server error page can carry a stack trace: show the message, not the trace.
                for (String k : new String[] {"trace", "file", "line"}) {
                    e.getAsJsonObject().remove(k);
                }
            }
            return J.pretty(e);
        } catch (RuntimeException e) {
            return body;
        }
    }

    private static String label(String method) {
        int i = method.indexOf('.');
        return i < 0 ? method : method.substring(i + 1);
    }

    public void flash(String kind, String title, String text) {
        conn.flash = Ui.alert(kind, title, text);
    }
}
