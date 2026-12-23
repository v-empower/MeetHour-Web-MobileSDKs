package go.meethour.io.android.sdktest.core;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Reads the JSON the Java SDK returns (Gson {@link JsonObject}). Responses differ a little from endpoint to endpoint
 * (a list under "meetings", "data.contacts", a Laravel paginator...), so every reader takes several paths.
 */
public final class J {
    public static final Gson GSON = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().serializeNulls().create();

    private J() {
    }

    /** Follows a dotted path ("meeting.settings"). Null when a step is missing. */
    public static JsonElement at(JsonElement e, String path) {
        JsonElement cur = e;
        for (String key : path.split("\\.")) {
            if (cur == null || !cur.isJsonObject()) {
                return null;
            }
            cur = cur.getAsJsonObject().get(key);
        }
        return cur == null || cur.isJsonNull() ? null : cur;
    }

    /** The first array found at one of the paths (also under "data"); its objects. Never null. */
    public static List<JsonObject> list(JsonElement e, String... paths) {
        List<JsonObject> out = new ArrayList<>();
        JsonArray found = null;
        for (String p : paths) {
            JsonElement v = at(e, p);
            if (v == null) {
                v = at(e, "data." + p);
            }
            if (v != null && v.isJsonObject() && at(v, "data") != null && at(v, "data").isJsonArray()) {
                v = at(v, "data"); // Laravel paginator
            }
            if (v != null && v.isJsonArray()) {
                found = v.getAsJsonArray();
                break;
            }
        }
        if (found == null) {
            JsonElement d = at(e, "data");
            if (d != null && d.isJsonArray()) {
                found = d.getAsJsonArray();
            }
        }
        if (found != null) {
            for (JsonElement item : found) {
                if (item.isJsonObject()) {
                    out.add(item.getAsJsonObject());
                } else if (item.isJsonPrimitive()) {
                    JsonObject o = new JsonObject();
                    o.add("value", item);
                    out.add(o);
                }
            }
        }
        return out;
    }

    /** The first object at one of the paths (a JSON string holding an object counts). Never null. */
    public static JsonObject obj(JsonElement e, String... paths) {
        for (String p : paths) {
            JsonElement v = at(e, p);
            if (v != null && v.isJsonObject()) {
                return v.getAsJsonObject();
            }
            if (v != null && v.isJsonPrimitive() && v.getAsString().trim().startsWith("{")) {
                try {
                    return JsonParser.parseString(v.getAsString()).getAsJsonObject();
                } catch (RuntimeException ignored) {
                    // not JSON
                }
            }
        }
        return new JsonObject();
    }

    /** The first non-empty value at one of the paths, as text; "" when none. */
    public static String str(JsonElement e, String... paths) {
        for (String p : paths) {
            JsonElement v = at(e, p);
            if (v != null && v.isJsonPrimitive()) {
                String s = v.getAsString();
                if (!s.isEmpty()) {
                    return s;
                }
            }
        }
        return "";
    }

    /** Like {@link #str} with a fallback. */
    public static String strOr(JsonElement e, String fallback, String... paths) {
        String s = str(e, paths);
        return s.isEmpty() ? fallback : s;
    }

    public static int integer(JsonElement e, int fallback, String... paths) {
        try {
            String s = str(e, paths);
            return s.isEmpty() ? fallback : (int) Double.parseDouble(s);
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    /** 1, "1", true, "yes" and any other non-empty value except 0/false are true. */
    public static boolean truthy(JsonElement v) {
        if (v == null || v.isJsonNull()) {
            return false;
        }
        if (v.isJsonPrimitive()) {
            JsonPrimitive p = v.getAsJsonPrimitive();
            if (p.isBoolean()) {
                return p.getAsBoolean();
            }
            String s = p.getAsString();
            return !(s.isEmpty() || s.equals("0") || s.equalsIgnoreCase("false"));
        }
        return true;
    }

    /** Strings of a JSON array at a path; empty when there is none. */
    public static List<String> strings(JsonElement e, String path) {
        List<String> out = new ArrayList<>();
        JsonElement a = at(e, path);
        if (a != null && a.isJsonArray()) {
            for (JsonElement x : a.getAsJsonArray()) {
                out.add(x.isJsonPrimitive() ? x.getAsString() : x.toString());
            }
        }
        return out;
    }

    public static String pretty(Object o) {
        if (o == null) {
            return "";
        }
        if (o instanceof JsonElement) {
            return GSON.toJson((JsonElement) o);
        }
        return GSON.toJson(GSON.toJsonTree(o));
    }

    /** Parses a JSON object typed by the user (API Explorer). Throws IllegalArgumentException when it isn't one. */
    public static JsonObject parseObject(String text) {
        JsonElement e;
        try {
            e = JsonParser.parseString(text == null || text.trim().isEmpty() ? "{}" : text);
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException("Not valid JSON. Check quotes, commas and braces.");
        }
        if (!e.isJsonObject()) {
            throw new IllegalArgumentException("The body must be a JSON object.");
        }
        return e.getAsJsonObject();
    }

    /** An ordered map from key/value pairs: {@code J.m("meeting_id", id, "limit", 10)}. */
    public static Map<String, Object> m(Object... kv) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            out.put((String) kv[i], kv[i + 1]);
        }
        return out;
    }
}
