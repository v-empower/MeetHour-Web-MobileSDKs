package go.meethour.io.sdktest.core

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Formatting shared by the pages, written to match the Flutter example and the web examples. */
object Format {
    private val WEEKDAYS = arrayOf("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
    private val MONTHS = arrayOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

    /** Currencies without minor units; the API gives every other amount in cents (or the like). */
    private val ZERO_DECIMAL = setOf("jpy", "krw", "vnd", "clp", "isk", "ugx", "xaf", "xof", "pyg", "rwf")

    /** Meeting options the server treats as on when the key is missing. */
    private val ON_BY_DEFAULT = setOf("PRESENTATION_MODE", "SHARE_AUDIO", "SHARE_VIDEO")

    /** The API's "2026-12-23 10:00:00", an ISO 8601 time, or epoch milliseconds (webinars). Null when unreadable. */
    fun parseApiDate(value: String?): LocalDateTime? {
        if (value == null) {
            return null
        }
        var v = value.trim()
        if (v.matches(Regex("\\d{12,}"))) {
            return LocalDateTime.ofInstant(Instant.ofEpochMilli(v.toLong()), ZoneOffset.UTC)
        }
        if (v.length < 10) {
            return null
        }
        v = v.replace(' ', 'T')
        return try {
            when {
                v.length == 10 -> LocalDate.parse(v).atStartOfDay()
                v.endsWith("Z") || v.matches(Regex(".*[+-]\\d{2}:\\d{2}$")) -> OffsetDateTime.parse(v).toLocalDateTime()
                else -> {
                    if (v.length == 16) {
                        v = "$v:00"
                    }
                    LocalDateTime.parse(if (v.length > 19 && v[19] != '.') v.substring(0, 19) else v)
                }
            }
        } catch (_: RuntimeException) {
            null
        }
    }

    /** "Today", "Tomorrow", "Yesterday" or "Tue, 23 Dec" (with the year when it isn't this year). */
    fun formatDay(d: LocalDateTime, today: LocalDate): String {
        return when (ChronoUnit.DAYS.between(today, d.toLocalDate())) {
            0L -> "Today"
            1L -> "Tomorrow"
            -1L -> "Yesterday"
            else -> {
                val base = "${WEEKDAYS[d.dayOfWeek.value - 1]}, ${d.dayOfMonth} ${MONTHS[d.monthValue - 1]}"
                if (d.year == today.year) base else "$base ${d.year}"
            }
        }
    }

    /** "6:30 PM". */
    fun formatTime(d: LocalDateTime): String {
        val h = if (d.hour % 12 == 0) 12 else d.hour % 12
        return "$h:${two(d.minute)}${if (d.hour < 12) " AM" else " PM"}"
    }

    /** "Tue, 23 Dec · 10:00 AM", or the text as it is when it can't be read. */
    fun formatWhen(value: String?, today: LocalDate = LocalDate.now()): String {
        val d = parseApiDate(value) ?: return if (value.isNullOrEmpty()) "—" else value
        return formatDay(d, today) + " · " + formatTime(d)
    }

    /** Minutes of a meeting from duration_hr/duration_min or "1:30" / "90" in duration. */
    fun minutes(meeting: JsonObject): Int {
        val h = J.str(meeting, "duration_hr")
        val m = J.str(meeting, "duration_min")
        return try {
            if (h.isNotEmpty() || m.isNotEmpty()) {
                (if (h.isEmpty()) 0 else h.toInt()) * 60 + (if (m.isEmpty()) 0 else m.toInt())
            } else {
                durationMinutes(J.str(meeting, "duration"))
            }
        } catch (_: NumberFormatException) {
            0
        }
    }

    /** "1:30" (hours:minutes) or "90" (minutes) as minutes; 0 when unreadable. */
    fun durationMinutes(duration: String?): Int {
        if (duration.isNullOrBlank()) {
            return 0
        }
        return try {
            val d = duration.trim()
            if (d.contains(":")) {
                val parts = d.split(":")
                parts[0].toInt() * 60 + parts[1].toInt()
            } else {
                d.toInt()
            }
        } catch (_: NumberFormatException) {
            0
        }
    }

    /** 90 -> "1 h 30 min", 60 -> "1 h", 45 -> "45 min", 0 -> "—". */
    fun formatMinutes(minutes: Int): String {
        if (minutes <= 0) {
            return "—"
        }
        val h = minutes / 60
        val m = minutes % 60
        return when {
            h > 0 && m > 0 -> "$h h $m min"
            h > 0 -> "$h h"
            else -> "$m min"
        }
    }

    /** "1 h 30 min" for a meeting object. */
    fun duration(meeting: JsonObject): String {
        val min = minutes(meeting)
        return if (min > 0) formatMinutes(min) else J.strOr(meeting, "—", "duration")
    }

    /**
     * You organize (or co-host) this meeting: the API marks it is_editable 1. Organizers archive or delete; invitees
     * decline with meetings.cancelMeeting, which the API refuses (403) for the organizer. Missing means organizer.
     */
    fun isOrganizer(meeting: JsonObject): Boolean {
        val v = J.str(meeting, "is_editable")
        return v.isEmpty() || v != "0"
    }

    fun isRecurring(meeting: JsonObject): Boolean = J.truthy(J.at(meeting, "is_recurring"))

    /** "Daily", "Weekly", "Monthly", "Recurring" or "One-time". */
    fun recurrence(meeting: JsonObject): String {
        if (!isRecurring(meeting)) {
            return "One-time"
        }
        return when (val type = J.str(meeting, "recurrence_type", "recurring_type")) {
            "1", "daily" -> "Daily"
            "2", "weekly" -> "Weekly"
            "3", "monthly" -> "Monthly"
            "" -> "Recurring"
            else -> humanize(type)
        }
    }

    /** A meeting setting (1/0) as "On"/"Off"; settings may be an object or a JSON string; options[] counts too. */
    fun onOff(settings: JsonElement?, key: String): String {
        val s = if (settings != null && settings.isJsonObject) settings.asJsonObject else J.obj(wrap(settings), "s")
        val v = s.get(key)
        if ((v == null || v.isJsonNull) && key in ON_BY_DEFAULT) {
            return "On"
        }
        if (v == null || v.isJsonNull) {
            return if (J.strings(s, "options").contains(key)) "On" else "Off"
        }
        return if (J.truthy(v)) "On" else "Off"
    }

    private fun wrap(e: JsonElement?): JsonObject = JsonObject().apply { add("s", e) }

    /** "job_title" -> "Job title", "initialDestination" -> "Initial destination". */
    fun humanize(key: String?): String {
        if (key == null) {
            return ""
        }
        val s = key.replace('_', ' ').replace(Regex("([a-z])([A-Z])"), "$1 $2").trim().lowercase(Locale.ROOT)
        return s.replaceFirstChar { it.uppercaseChar() }
    }

    /** The API's meeting_date: "24-12-2026". */
    fun dmy(date: LocalDate): String = two(date.dayOfMonth) + "-" + two(date.monthValue) + "-" + date.year

    /** {"02:30", "PM"} for 14:30: the API's meeting_time and meeting_meridiem. */
    fun time12(hour: Int, minute: Int): Array<String> {
        val h12 = if (hour % 12 == 0) 12 else hour % 12
        return arrayOf(two(h12) + ":" + two(minute), if (hour >= 12) "PM" else "AM")
    }

    /** "2026-12-24 10:00:00": webinar startAt / endAt and registration closes_at. */
    fun apiDateTime(t: LocalDateTime): String =
        t.truncatedTo(ChronoUnit.MINUTES).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss", Locale.ROOT))

    /** Minor units from the API (1250, "usd") as "12.50 USD"; "" when there is no amount. */
    fun money(minor: String?, currency: String?): String {
        if (minor.isNullOrEmpty()) {
            return ""
        }
        val cur = currency.orEmpty().lowercase(Locale.ROOT)
        return try {
            majorAmount(minor, cur) + if (cur.isEmpty()) "" else " " + cur.uppercase(Locale.ROOT)
        } catch (_: NumberFormatException) {
            minor
        }
    }

    /** Minor units as the major amount the Registration form edits: 1250 usd -> "12.50", 500 jpy -> "500". */
    fun majorAmount(minor: String, currency: String?): String {
        val v = minor.toDouble()
        val cur = currency.orEmpty().lowercase(Locale.ROOT)
        return if (cur in ZERO_DECIMAL) String.format(Locale.ROOT, "%.0f", v) else String.format(Locale.ROOT, "%.2f", v / 100)
    }

    /** First letters of a name for an avatar: "Anna Lee" -> "AL". */
    fun initials(name: String?): String {
        val out = name.orEmpty().trim().split(Regex("\\s+"))
            .filter { it.isNotEmpty() }
            .take(2)
            .joinToString("") { it[0].uppercaseChar().toString() }
        return out.ifEmpty { "?" }
    }

    /** The webhook receiver of a token backend: http://host:3000/api -> http://host:3000/webhooks/meethour. */
    fun webhookReceiverUrl(backendUrl: String?): String {
        var base = backendUrl.orEmpty().trim().trimEnd('/')
        if (base.endsWith("/api")) {
            base = base.substring(0, base.length - 4)
        }
        return "$base/webhooks/meethour"
    }

    internal fun two(n: Int): String = if (n < 10) "0$n" else n.toString()
}
