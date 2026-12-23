package io.meethour.example;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.google.gson.JsonParser;

class ExampleTest {
    private static final String BODY = "{\"event_type\":\"join_meeting\",\"event_id\":\"evt_1\",\"timestamp\":\"2026-12-22 10:00:00\",\"data\":{\"meeting_id\":\"MH123\"}}";
    private static final String SIG = "b9edf99e74452702bd18d69e0575c45fbdb82aeab86aa8b3619106499cc18a1d";

    @Test
    void convertsFormDateAndTimeToApiFormat() {
        assertEquals("24-12-2026", Pages.dmy("2026-12-24"));
        assertArrayEquals(new String[] {"02:30", "PM"}, Pages.time12("14:30"));
        assertArrayEquals(new String[] {"12:05", "AM"}, Pages.time12("00:05"));
        assertArrayEquals(new String[] {"12:00", "PM"}, Pages.time12("12:00"));
        assertEquals("24 Dec 2026, 10:00 AM", Pages.when("2026-12-24 10:00:00"));
        assertEquals("soon", Pages.when("soon"));
        assertEquals("28 Dec 2026, 10:00 AM UTC", Pages.when("1798452000000"));
        assertEquals("weekly", Pages.recurrenceKey("2"));
        assertEquals("monthly", Pages.recurrenceKey("monthly"));
    }

    @Test
    void formatsTheWhenColumnInTheMeetingsTimeZone() {
        java.time.Instant now = java.time.Instant.parse("2026-12-23T10:00:00Z");
        // 13:00 UTC is 6:30 PM in Kolkata, the same day there.
        assertArrayEquals(new String[] {"Today", "6:30 PM · 1 h 30 min"}, Pages.whenParts("2026-12-23 13:00:00", "Asia/Kolkata", "1 h 30 min", now));
        // 20:00 UTC on the 23rd is already the 24th in Kolkata.
        assertArrayEquals(new String[] {"Tomorrow", "1:30 AM"}, Pages.whenParts("2026-12-23 20:00:00", "Asia/Kolkata", "", now));
        assertArrayEquals(new String[] {"Tue, 29 Dec", "4:00 PM · 30 min"}, Pages.whenParts("2026-12-29 16:00:00", "Not/AZone", "30 min", now));
        assertArrayEquals(new String[] {"Fri, 1 Jan 2027", "9:00 AM"}, Pages.whenParts("2027-01-01 09:00:00", "UTC", "", now));
        assertEquals("WP", Ui.initials("Weekly product sync"));
        assertEquals("M", Ui.initials("  "));
    }

    @Test
    void readsMeetingDuration() {
        assertEquals("1 h 30 min", Pages.duration(JsonParser.parseString("{\"duration_hr\":1,\"duration_min\":30}").getAsJsonObject()));
        assertEquals("45 min", Pages.duration(JsonParser.parseString("{\"duration\":\"00:45\"}").getAsJsonObject()));
    }

    @Test
    void parsesContactsCsv() {
        List<Map<String, String>> rows = Csv.parse("email,firstname,last name\r\nanna@example.com,Anna,\"Lee, Jr\"\n\n");
        assertEquals(1, rows.size());
        assertEquals("anna@example.com", rows.get(0).get("email"));
        assertEquals("Lee, Jr", rows.get(0).get("last_name"));
    }

    @Test
    void webhookReceiverChecksTheSignature() {
        WebhookStore.clear();
        assertTrue(WebhookStore.receive(BODY, SIG, "whsec_test"));
        assertTrue(WebhookStore.receive(BODY, "sha256=" + SIG.toUpperCase(), "whsec_test"));
        assertFalse(WebhookStore.receive(BODY, SIG, "other_secret"));
        assertFalse(WebhookStore.receive(BODY, "", "whsec_test"));
        assertFalse(WebhookStore.receive(BODY, SIG, ""));
        assertEquals(5, WebhookStore.all().size());
        assertEquals("join_meeting", WebhookStore.all().get(0).type);
        assertEquals("No secret set", WebhookStore.all().get(0).reason);
    }

    @Test
    void readsListsWherever_theApiPutsThem() {
        assertEquals(2, J.list(JsonParser.parseString("{\"meetings\":[{\"a\":1},{\"a\":2}]}"), "meetings").size());
        assertEquals(1, J.list(JsonParser.parseString("{\"data\":{\"contacts\":[{\"a\":1}]}}"), "contacts").size());
        assertEquals(1, J.list(JsonParser.parseString("{\"contacts\":{\"data\":[{\"a\":1}]}}"), "contacts").size());
        assertEquals("x", J.str(JsonParser.parseString("{\"data\":{\"email\":\"x\"}}"), "email", "data.email"));
    }
}
