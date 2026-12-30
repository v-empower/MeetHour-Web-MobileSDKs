package go.meethour.io.sdktest.core

import com.google.gson.JsonObject
import go.meethour.io.javasdk.MeetHourFile
import java.util.Locale

/** Turns what people type in the forms into API request fields, and API answers into text. */
object Forms {
    val ROLES: List<String> = listOf("moderator", "panelist", "presenter", "participant", "visitor")

    fun nonEmptyLines(text: String?): List<String> =
        text.orEmpty().split(Regex("\\r?\\n")).map { it.trim() }.filter { it.isNotEmpty() }

    /** "label | type | required | a; b" lines into the API's questions array. */
    fun parseQuestions(text: String?): List<MutableMap<String, Any?>> = nonEmptyLines(text).map { line ->
        val parts = line.split("|")
        val q = LinkedHashMap<String, Any?>()
        q["label"] = parts[0].trim()
        q["type"] = if (parts.size > 1 && parts[1].isNotBlank()) parts[1].trim().lowercase(Locale.ROOT) else "text"
        q["required"] = parts.size > 2 && parts[2].trim().equals("required", ignoreCase = true)
        q["options"] = if (parts.size > 3) parts[3].split(";").map { it.trim() }.filter { it.isNotEmpty() } else emptyList()
        q
    }

    /** The registration's questions back as the lines [parseQuestions] reads. */
    fun questionsText(registration: JsonObject): String {
        val qs = J.at(registration, "questions")
        if (qs == null || !qs.isJsonArray) {
            return ""
        }
        return qs.asJsonArray.joinToString("\n") { e ->
            val opts = J.strings(e, "options")
            val line = J.str(e, "label") + " | " + J.strOr(e, "text", "type") + " | " +
                if (J.truthy(J.at(e, "required"))) "required" else "optional"
            if (opts.isEmpty()) line else line + " | " + opts.joinToString("; ")
        }
    }

    /** "Name, e-mail, role" lines into scheduleWebinar's people. A missing role is panelist. */
    fun parsePeople(text: String?): List<MutableMap<String, Any?>> = nonEmptyLines(text).mapNotNull { line ->
        val parts = line.split(",")
        if (parts.size >= 2 && parts[0].isNotBlank()) {
            val role = if (parts.size > 2 && parts[2].isNotBlank()) parts[2].trim().lowercase(Locale.ROOT) else "panelist"
            J.m("name", parts[0].trim(), "email", parts[1].trim(), "role", role)
        } else {
            null
        }
    }

    /** "e-mail, first name, last name" lines into importRegistrants' registrants. */
    fun parseRegistrantLines(text: String?): List<MutableMap<String, Any?>> = nonEmptyLines(text).map { line ->
        val parts = line.split(",")
        val r = J.m("email", parts[0].trim(), "first_name", if (parts.size > 1) parts[1].trim() else "")
        if (parts.size > 2 && parts[2].isNotBlank()) {
            r["last_name"] = parts[2].trim()
        }
        r
    }

    /**
     * A CSV with a header row into one map per row, keys lowercased. Handles quoted fields with commas and doubled
     * quotes. Rows without any value are dropped.
     */
    fun parseCsv(text: String?): List<MutableMap<String, Any?>> {
        val out = mutableListOf<MutableMap<String, Any?>>()
        val rows = csvRows(text.orEmpty())
        if (rows.size < 2) {
            return out
        }
        val header = rows[0].map { it.trim().lowercase(Locale.ROOT).replace(' ', '_').replace("\uFEFF", "") }
        for (cells in rows.drop(1)) {
            val row = LinkedHashMap<String, Any?>()
            var any = false
            for (c in 0 until minOf(header.size, cells.size)) {
                val v = cells[c].trim()
                if (header[c].isNotEmpty()) {
                    row[header[c]] = v
                    any = any or v.isNotEmpty()
                }
            }
            if (any) {
                out.add(row)
            }
        }
        return out
    }

    private fun csvRows(text: String): List<List<String>> {
        val rows = mutableListOf<List<String>>()
        var row = mutableListOf<String>()
        val cell = StringBuilder()
        var quoted = false
        var i = 0
        while (i < text.length) {
            val ch = text[i]
            if (quoted) {
                if (ch == '"' && i + 1 < text.length && text[i + 1] == '"') {
                    cell.append('"')
                    i++
                } else if (ch == '"') {
                    quoted = false
                } else {
                    cell.append(ch)
                }
            } else {
                when (ch) {
                    '"' -> quoted = true
                    ',' -> {
                        row.add(cell.toString())
                        cell.setLength(0)
                    }
                    '\n', '\r' -> {
                        if (ch == '\r' && i + 1 < text.length && text[i + 1] == '\n') {
                            i++
                        }
                        row.add(cell.toString())
                        cell.setLength(0)
                        rows.add(row)
                        row = mutableListOf()
                    }
                    else -> cell.append(ch)
                }
            }
            i++
        }
        if (cell.isNotEmpty() || row.isNotEmpty()) {
            row.add(cell.toString())
            rows.add(row)
        }
        return rows
    }

    /** importRegistrants' answer as one sentence: "Added 2, already registered 1, skipped 0. Errors: x (reason)." */
    fun importSummary(res: JsonObject): String {
        val s = StringBuilder(
            "Added " + num(res, "added") + ", already registered " + num(res, "already") +
                ", skipped " + num(res, "skipped") + "."
        )
        val errors = J.at(res, "errors") ?: J.at(res, "data.errors")
        if (errors != null && errors.isJsonArray && errors.asJsonArray.size() > 0) {
            val parts = errors.asJsonArray.map { J.str(it, "email") + " (" + J.str(it, "message") + ")" }
            s.append(" Errors: ").append(parts.joinToString(", ")).append('.')
        }
        return s.toString()
    }

    private fun num(res: JsonObject, key: String): String = J.strOr(res, "0", key, "data.$key")

    /** A copy of the request for the API panel without secrets or file bytes. */
    fun printable(params: Map<String, Any?>): MutableMap<String, Any?> {
        val copy = LinkedHashMap<String, Any?>()
        for ((k, value) in params) {
            copy[k] = when {
                k == "client_secret" || k == "password" || k == "refresh_token" -> "********"
                value is MeetHourFile -> "<file " + value.filename + ">"
                else -> value
            }
        }
        return copy
    }
}
