package go.meethour.io.sdktest.core

import com.google.gson.Gson
import com.google.gson.GsonBuilder
import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser

/**
 * Reads the JSON the Java SDK returns (Gson [JsonObject]). Responses differ a little from endpoint to endpoint
 * (a list under "meetings", "data.contacts", a Laravel paginator...), so every reader takes several paths.
 */
object J {
    val GSON: Gson = GsonBuilder().setPrettyPrinting().disableHtmlEscaping().serializeNulls().create()

    /** Follows a dotted path ("meeting.settings"). Null when a step is missing. */
    fun at(e: JsonElement?, path: String): JsonElement? {
        var cur = e
        for (key in path.split(".")) {
            if (cur == null || !cur.isJsonObject) {
                return null
            }
            cur = cur.asJsonObject.get(key)
        }
        return if (cur == null || cur.isJsonNull) null else cur
    }

    /** The first array found at one of the paths (also under "data"); its objects. Never null. */
    fun list(e: JsonElement?, vararg paths: String): MutableList<JsonObject> {
        val out = mutableListOf<JsonObject>()
        var found: JsonArray? = null
        for (p in paths) {
            var v = at(e, p) ?: at(e, "data.$p")
            val inner = at(v, "data")
            if (v != null && v.isJsonObject && inner != null && inner.isJsonArray) {
                v = inner // Laravel paginator
            }
            if (v != null && v.isJsonArray) {
                found = v.asJsonArray
                break
            }
        }
        if (found == null) {
            val d = at(e, "data")
            if (d != null && d.isJsonArray) {
                found = d.asJsonArray
            }
        }
        found?.forEach { item ->
            if (item.isJsonObject) {
                out.add(item.asJsonObject)
            } else if (item.isJsonPrimitive) {
                out.add(JsonObject().apply { add("value", item) })
            }
        }
        return out
    }

    /** The first object at one of the paths (a JSON string holding an object counts). Never null. */
    fun obj(e: JsonElement?, vararg paths: String): JsonObject {
        for (p in paths) {
            val v = at(e, p)
            if (v != null && v.isJsonObject) {
                return v.asJsonObject
            }
            if (v != null && v.isJsonPrimitive && v.asString.trim().startsWith("{")) {
                try {
                    return JsonParser.parseString(v.asString).asJsonObject
                } catch (_: RuntimeException) {
                    // not JSON
                }
            }
        }
        return JsonObject()
    }

    /** The first non-empty value at one of the paths, as text; "" when none. */
    fun str(e: JsonElement?, vararg paths: String): String {
        for (p in paths) {
            val v = at(e, p)
            if (v != null && v.isJsonPrimitive) {
                val s = v.asString
                if (s.isNotEmpty()) {
                    return s
                }
            }
        }
        return ""
    }

    /** Like [str] with a fallback. */
    fun strOr(e: JsonElement?, fallback: String, vararg paths: String): String = str(e, *paths).ifEmpty { fallback }

    fun integer(e: JsonElement?, fallback: Int, vararg paths: String): Int = try {
        val s = str(e, *paths)
        if (s.isEmpty()) fallback else s.toDouble().toInt()
    } catch (_: NumberFormatException) {
        fallback
    }

    /** 1, "1", true, "yes" and any other non-empty value except 0/false are true. */
    fun truthy(v: JsonElement?): Boolean {
        if (v == null || v.isJsonNull) {
            return false
        }
        if (v.isJsonPrimitive) {
            val p = v.asJsonPrimitive
            if (p.isBoolean) {
                return p.asBoolean
            }
            val s = p.asString
            return !(s.isEmpty() || s == "0" || s.equals("false", ignoreCase = true))
        }
        return true
    }

    /** Strings of a JSON array at a path; empty when there is none. */
    fun strings(e: JsonElement?, path: String): MutableList<String> {
        val a = at(e, path)
        if (a == null || !a.isJsonArray) {
            return mutableListOf()
        }
        return a.asJsonArray.mapTo(mutableListOf()) { if (it.isJsonPrimitive) it.asString else it.toString() }
    }

    fun pretty(o: Any?): String = when (o) {
        null -> ""
        is JsonElement -> GSON.toJson(o)
        else -> GSON.toJson(GSON.toJsonTree(o))
    }

    /** Parses a JSON object typed by the user (API Explorer). Throws IllegalArgumentException when it isn't one. */
    fun parseObject(text: String?): JsonObject {
        val e = try {
            JsonParser.parseString(if (text.isNullOrBlank()) "{}" else text)
        } catch (_: RuntimeException) {
            throw IllegalArgumentException("Not valid JSON. Check quotes, commas and braces.")
        }
        require(e.isJsonObject) { "The body must be a JSON object." }
        return e.asJsonObject
    }

    /** An ordered map from key/value pairs: `J.m("meeting_id", id, "limit", 10)`. */
    fun m(vararg kv: Any?): MutableMap<String, Any?> {
        val out = LinkedHashMap<String, Any?>()
        var i = 0
        while (i + 1 < kv.size) {
            out[kv[i] as String] = kv[i + 1]
            i += 2
        }
        return out
    }
}
