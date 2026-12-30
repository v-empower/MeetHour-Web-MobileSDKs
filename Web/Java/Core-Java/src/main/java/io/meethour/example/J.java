package io.meethour.example;

import java.util.ArrayList;
import java.util.List;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;

/** Small helpers to read API responses, which differ a little from endpoint to endpoint. */
public final class J {
    public static final Gson GSON = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().serializeNulls().create();

    private J() {
    }

    /** Follows a dotted path ("meeting.settings"). Returns null when any step is missing. */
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

    /** The first array found at one of the paths; also looks inside "data". Never null. */
    public static List<JsonObject> list(JsonElement e, String... paths) {
        List<JsonObject> out = new ArrayList<>();
        JsonArray found = null;
        for (String p : paths) {
            JsonElement v = at(e, p);
            if (v == null) {
                v = at(e, "data." + p);
            }
            if (v != null && v.isJsonObject() && v.getAsJsonObject().get("data") != null
                    && v.getAsJsonObject().get("data").isJsonArray()) {
                v = v.getAsJsonObject().get("data"); // Laravel paginator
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

    public static String pretty(Object o) {
        if (o == null) {
            return "";
        }
        if (o instanceof JsonElement) {
            return GSON.toJson((JsonElement) o);
        }
        return GSON.toJson(GSON.toJsonTree(o));
    }

    public static JsonObject parseObject(String text) {
        JsonElement e = JsonParser.parseString(text == null || text.isBlank() ? "{}" : text);
        if (!e.isJsonObject()) {
            throw new IllegalArgumentException("The body must be a JSON object.");
        }
        return e.getAsJsonObject();
    }
}
