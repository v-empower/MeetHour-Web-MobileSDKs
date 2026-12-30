package go.meethour.io.android.sdktest.core;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.time.LocalDate;
import java.time.LocalDateTime;

import org.junit.Test;

public class FormatTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 23);

    private static JsonObject json(String s) {
        return JsonParser.parseString(s).getAsJsonObject();
    }

    @Test
    public void parsesTheApiDateFormats() {
        assertEquals(LocalDateTime.of(2026, 12, 23, 18, 30), Format.parseApiDate("2026-12-23 18:30:00"));
        assertEquals(LocalDateTime.of(2026, 12, 23, 18, 30), Format.parseApiDate("2026-12-23T18:30:00.000000Z"));
        assertEquals(LocalDateTime.of(2026, 12, 23, 0, 0), Format.parseApiDate("2026-12-23"));
        assertEquals(LocalDateTime.of(2026, 12, 24, 10, 0), Format.parseApiDate("1798106400000"));
        assertNull(Format.parseApiDate("soon"));
        assertNull(Format.parseApiDate(null));
    }

    @Test
    public void daysAreRelativeToToday() {
        assertEquals("Today", Format.formatDay(LocalDateTime.of(2026, 12, 23, 9, 0), TODAY));
        assertEquals("Tomorrow", Format.formatDay(LocalDateTime.of(2026, 12, 24, 9, 0), TODAY));
        assertEquals("Yesterday", Format.formatDay(LocalDateTime.of(2026, 12, 22, 9, 0), TODAY));
        assertEquals("Mon, 28 Dec", Format.formatDay(LocalDateTime.of(2026, 12, 28, 9, 0), TODAY));
        assertEquals("Fri, 1 Jan 2027", Format.formatDay(LocalDateTime.of(2027, 1, 1, 9, 0), TODAY));
    }

    @Test
    public void timesUseTwelveHours() {
        assertEquals("6:30 PM", Format.formatTime(LocalDateTime.of(2026, 1, 1, 18, 30)));
        assertEquals("12:05 AM", Format.formatTime(LocalDateTime.of(2026, 1, 1, 0, 5)));
        assertEquals("12:00 PM", Format.formatTime(LocalDateTime.of(2026, 1, 1, 12, 0)));
        assertEquals("Today · 6:30 PM", Format.formatWhen("2026-12-23 18:30:00", TODAY));
        assertEquals("next week", Format.formatWhen("next week", TODAY));
        assertEquals("—", Format.formatWhen("", TODAY));
    }

    @Test
    public void durations() {
        assertEquals("1 h 30 min", Format.duration(json("{\"duration\":\"1:30\"}")));
        assertEquals("45 min", Format.duration(json("{\"duration_hr\":0,\"duration_min\":45}")));
        assertEquals("2 h", Format.duration(json("{\"duration\":\"120\"}")));
        assertEquals("—", Format.duration(json("{}")));
        assertEquals(90, Format.durationMinutes("1:30"));
        assertEquals(0, Format.durationMinutes("abc"));
    }

    @Test
    public void organizerAndRecurrence() {
        assertTrue(Format.isOrganizer(json("{\"is_editable\":1}")));
        assertTrue(Format.isOrganizer(json("{}")));
        assertFalse(Format.isOrganizer(json("{\"is_editable\":\"0\"}")));
        assertEquals("One-time", Format.recurrence(json("{\"is_recurring\":0}")));
        assertEquals("Weekly", Format.recurrence(json("{\"is_recurring\":1,\"recurrence_type\":\"2\"}")));
        assertEquals("Monthly", Format.recurrence(json("{\"is_recurring\":\"1\",\"recurring_type\":\"monthly\"}")));
        assertEquals("Recurring", Format.recurrence(json("{\"is_recurring\":true}")));
    }

    @Test
    public void meetingSettings() {
        JsonObject s = json("{\"WHITE_BOARD\":1,\"LIVEPAD\":0,\"options\":[\"ENABLE_LOBBY\"]}");
        assertEquals("On", Format.onOff(s, "WHITE_BOARD"));
        assertEquals("Off", Format.onOff(s, "LIVEPAD"));
        assertEquals("On", Format.onOff(s, "ENABLE_LOBBY"));
        assertEquals("Off", Format.onOff(s, "ALLOW_GUEST"));
        // Missing presentation / share keys mean on, as in the meeting JWT.
        assertEquals("On", Format.onOff(s, "SHARE_VIDEO"));
        // Settings may come as a JSON string.
        assertEquals("Off", Format.onOff(new com.google.gson.JsonPrimitive("{\"SHARE_AUDIO\":0}"), "SHARE_AUDIO"));
        assertEquals("Off", Format.onOff(null, "WHITE_BOARD"));
    }

    @Test
    public void requestFieldFormats() {
        assertEquals("05-01-2027", Format.dmy(LocalDate.of(2027, 1, 5)));
        assertArrayEquals(new String[] {"02:30", "PM"}, Format.time12(14, 30));
        assertArrayEquals(new String[] {"12:00", "AM"}, Format.time12(0, 0));
        assertArrayEquals(new String[] {"12:15", "PM"}, Format.time12(12, 15));
        assertEquals("2026-12-24 10:00:00", Format.apiDateTime(LocalDateTime.of(2026, 12, 24, 10, 0, 42)));
    }

    @Test
    public void money() {
        assertEquals("12.50 USD", Format.money("1250", "usd"));
        assertEquals("500 JPY", Format.money("500", "JPY"));
        assertEquals("", Format.money("", "usd"));
        assertEquals("12.50", Format.majorAmount("1250", "eur"));
    }

    @Test
    public void textHelpers() {
        assertEquals("Job title", Format.humanize("job_title"));
        assertEquals("Initial destination", Format.humanize("initialDestination"));
        assertEquals("AL", Format.initials("Anna Lee"));
        assertEquals("?", Format.initials(" "));
        assertEquals("http://10.0.2.2:3000/webhooks/meethour", Format.webhookReceiverUrl("http://10.0.2.2:3000/api/"));
        assertEquals("https://example.com/webhooks/meethour", Format.webhookReceiverUrl("https://example.com"));
    }
}
