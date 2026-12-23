package go.meethour.io.android.sdktest.core;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Formatting shared by the pages, written to match the Flutter example and the web examples. */
public final class Format {
    private static final String[] WEEKDAYS = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"};
    private static final String[] MONTHS = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};
    /** Currencies without minor units; the API gives every other amount in cents (or the like). */
    private static final Set<String> ZERO_DECIMAL = new HashSet<>(Arrays.asList(
            "jpy", "krw", "vnd", "clp", "isk", "ugx", "xaf", "xof", "pyg", "rwf"));
    /** Meeting options the server treats as on when the key is missing. */
    private static final Set<String> ON_BY_DEFAULT = new HashSet<>(Arrays.asList("PRESENTATION_MODE", "SHARE_AUDIO", "SHARE_VIDEO"));

    private Format() {
    }

    /** The API's "2026-12-23 10:00:00", an ISO 8601 time, or epoch milliseconds (webinars). Null when unreadable. */
    public static LocalDateTime parseApiDate(String value) {
        if (value == null) {
            return null;
        }
        String v = value.trim();
        if (v.matches("\\d{12,}")) {
            return LocalDateTime.ofInstant(Instant.ofEpochMilli(Long.parseLong(v)), ZoneOffset.UTC);
        }
        if (v.length() < 10) {
            return null;
        }
        v = v.replace(' ', 'T');
        try {
            if (v.length() == 10) {
                return LocalDate.parse(v).atStartOfDay();
            }
            if (v.endsWith("Z") || v.matches(".*[+-]\\d{2}:\\d{2}$")) {
                return java.time.OffsetDateTime.parse(v).toLocalDateTime();
            }
            if (v.length() == 16) {
                v = v + ":00";
            }
            return LocalDateTime.parse(v.length() > 19 && v.charAt(19) != '.' ? v.substring(0, 19) : v);
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** "Today", "Tomorrow", "Yesterday" or "Tue, 23 Dec" (with the year when it isn't this year). */
    public static String formatDay(LocalDateTime d, LocalDate today) {
        long diff = ChronoUnit.DAYS.between(today, d.toLocalDate());
        if (diff == 0) {
            return "Today";
        }
        if (diff == 1) {
            return "Tomorrow";
        }
        if (diff == -1) {
            return "Yesterday";
        }
        String base = WEEKDAYS[d.getDayOfWeek().getValue() - 1] + ", " + d.getDayOfMonth() + " " + MONTHS[d.getMonthValue() - 1];
        return d.getYear() == today.getYear() ? base : base + " " + d.getYear();
    }

    /** "6:30 PM". */
    public static String formatTime(LocalDateTime d) {
        int h = d.getHour() % 12 == 0 ? 12 : d.getHour() % 12;
        return h + ":" + two(d.getMinute()) + (d.getHour() < 12 ? " AM" : " PM");
    }

    /** "Tue, 23 Dec · 10:00 AM", or the text as it is when it can't be read. */
    public static String formatWhen(String value, LocalDate today) {
        LocalDateTime d = parseApiDate(value);
        if (d == null) {
            return value == null || value.isEmpty() ? "—" : value;
        }
        return formatDay(d, today) + " · " + formatTime(d);
    }

    public static String formatWhen(String value) {
        return formatWhen(value, LocalDate.now());
    }

    /** Minutes of a meeting from duration_hr/duration_min or "1:30" / "90" in duration. */
    public static int minutes(JsonObject meeting) {
        String h = J.str(meeting, "duration_hr");
        String m = J.str(meeting, "duration_min");
        try {
            if (!h.isEmpty() || !m.isEmpty()) {
                return (h.isEmpty() ? 0 : Integer.parseInt(h)) * 60 + (m.isEmpty() ? 0 : Integer.parseInt(m));
            }
            return durationMinutes(J.str(meeting, "duration"));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** "1:30" (hours:minutes) or "90" (minutes) as minutes; 0 when unreadable. */
    public static int durationMinutes(String duration) {
        if (duration == null || duration.trim().isEmpty()) {
            return 0;
        }
        try {
            String d = duration.trim();
            if (d.contains(":")) {
                String[] parts = d.split(":");
                return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
            }
            return Integer.parseInt(d);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** 90 -> "1 h 30 min", 60 -> "1 h", 45 -> "45 min", 0 -> "—". */
    public static String formatMinutes(int minutes) {
        if (minutes <= 0) {
            return "—";
        }
        int h = minutes / 60;
        int m = minutes % 60;
        if (h > 0 && m > 0) {
            return h + " h " + m + " min";
        }
        return h > 0 ? h + " h" : m + " min";
    }

    /** "1 h 30 min" for a meeting object. */
    public static String duration(JsonObject meeting) {
        int min = minutes(meeting);
        return min > 0 ? formatMinutes(min) : J.strOr(meeting, "—", "duration");
    }

    /**
     * You organize (or co-host) this meeting: the API marks it is_editable 1. Organizers archive or delete; invitees
     * decline with meetings.cancelMeeting, which the API refuses (403) for the organizer. Missing means organizer.
     */
    public static boolean isOrganizer(JsonObject meeting) {
        String v = J.str(meeting, "is_editable");
        return v.isEmpty() || !v.equals("0");
    }

    public static boolean isRecurring(JsonObject meeting) {
        return J.truthy(J.at(meeting, "is_recurring"));
    }

    /** "Daily", "Weekly", "Monthly", "Recurring" or "One-time". */
    public static String recurrence(JsonObject meeting) {
        if (!isRecurring(meeting)) {
            return "One-time";
        }
        switch (J.str(meeting, "recurrence_type", "recurring_type")) {
            case "1":
            case "daily":
                return "Daily";
            case "2":
            case "weekly":
                return "Weekly";
            case "3":
            case "monthly":
                return "Monthly";
            case "":
                return "Recurring";
            default:
                return humanize(J.str(meeting, "recurrence_type", "recurring_type"));
        }
    }

    /** A meeting setting (1/0) as "On"/"Off"; settings may be an object or a JSON string; options[] counts too. */
    public static String onOff(JsonElement settings, String key) {
        JsonObject s = settings != null && settings.isJsonObject() ? settings.getAsJsonObject() : J.obj(wrap(settings), "s");
        JsonElement v = s.get(key);
        if ((v == null || v.isJsonNull()) && ON_BY_DEFAULT.contains(key)) {
            return "On";
        }
        if (v == null || v.isJsonNull()) {
            for (String o : J.strings(s, "options")) {
                if (o.equals(key)) {
                    return "On";
                }
            }
            return "Off";
        }
        return J.truthy(v) ? "On" : "Off";
    }

    private static JsonObject wrap(JsonElement e) {
        JsonObject o = new JsonObject();
        o.add("s", e);
        return o;
    }

    /** "job_title" -> "Job title", "initialDestination" -> "Initial destination". */
    public static String humanize(String key) {
        if (key == null) {
            return "";
        }
        String s = key.replace('_', ' ').replaceAll("([a-z])([A-Z])", "$1 $2").trim().toLowerCase(Locale.ROOT);
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    /** The API's meeting_date: "24-12-2026". */
    public static String dmy(LocalDate date) {
        return two(date.getDayOfMonth()) + "-" + two(date.getMonthValue()) + "-" + date.getYear();
    }

    /** {"02:30", "PM"} for 14:30: the API's meeting_time and meeting_meridiem. */
    public static String[] time12(int hour, int minute) {
        int h12 = hour % 12 == 0 ? 12 : hour % 12;
        return new String[] {two(h12) + ":" + two(minute), hour >= 12 ? "PM" : "AM"};
    }

    /** "2026-12-24 10:00:00": webinar startAt / endAt and registration closes_at. */
    public static String apiDateTime(LocalDateTime t) {
        return t.truncatedTo(ChronoUnit.MINUTES).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss", Locale.ROOT));
    }

    /** Minor units from the API (1250, "usd") as "12.50 USD"; "" when there is no amount. */
    public static String money(String minor, String currency) {
        if (minor == null || minor.isEmpty()) {
            return "";
        }
        String cur = currency == null ? "" : currency.toLowerCase(Locale.ROOT);
        try {
            return majorAmount(minor, cur) + (cur.isEmpty() ? "" : " " + cur.toUpperCase(Locale.ROOT));
        } catch (NumberFormatException e) {
            return minor;
        }
    }

    /** Minor units as the major amount the Registration form edits: 1250 usd -> "12.50", 500 jpy -> "500". */
    public static String majorAmount(String minor, String currency) {
        double v = Double.parseDouble(minor);
        String cur = currency == null ? "" : currency.toLowerCase(Locale.ROOT);
        return ZERO_DECIMAL.contains(cur) ? String.format(Locale.ROOT, "%.0f", v) : String.format(Locale.ROOT, "%.2f", v / 100);
    }

    /** First letters of a name for an avatar: "Anna Lee" -> "AL". */
    public static String initials(String name) {
        StringBuilder out = new StringBuilder();
        for (String part : (name == null ? "" : name.trim()).split("\\s+")) {
            if (!part.isEmpty() && out.length() < 2) {
                out.append(Character.toUpperCase(part.charAt(0)));
            }
        }
        return out.length() == 0 ? "?" : out.toString();
    }

    /** The webhook receiver of a token backend: http://host:3000/api -> http://host:3000/webhooks/meethour. */
    public static String webhookReceiverUrl(String backendUrl) {
        String base = backendUrl == null ? "" : backendUrl.trim();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        if (base.endsWith("/api")) {
            base = base.substring(0, base.length() - 4);
        }
        return base + "/webhooks/meethour";
    }

    static String two(int n) {
        return n < 10 ? "0" + n : String.valueOf(n);
    }
}
