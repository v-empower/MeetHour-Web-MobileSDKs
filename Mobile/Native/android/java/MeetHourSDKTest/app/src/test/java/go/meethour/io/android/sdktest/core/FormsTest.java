package go.meethour.io.android.sdktest.core;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

import org.junit.Test;

public class FormsTest {
    @Test
    public void questionsRoundTrip() {
        List<Map<String, Object>> q = Forms.parseQuestions("What's your role? | select | required | Developer; Manager\n\nAnything else?");
        assertEquals(2, q.size());
        assertEquals("select", q.get(0).get("type"));
        assertEquals(true, q.get(0).get("required"));
        assertEquals(Arrays.asList("Developer", "Manager"), q.get(0).get("options"));
        assertEquals("text", q.get(1).get("type"));
        assertEquals(false, q.get(1).get("required"));

        JsonObject reg = JsonParser.parseString("{\"questions\":[{\"label\":\"Role\",\"type\":\"select\",\"required\":true,"
                + "\"options\":[\"A\",\"B\"]},{\"label\":\"Notes\",\"type\":\"textarea\",\"required\":false}]}").getAsJsonObject();
        assertEquals("Role | select | required | A; B\nNotes | textarea | optional", Forms.questionsText(reg));
        assertEquals("", Forms.questionsText(new JsonObject()));
    }

    @Test
    public void peopleAndRegistrantLines() {
        List<Map<String, Object>> people = Forms.parsePeople("Anna Lee, anna@example.com, Presenter\nRaj, raj@example.com\nbad line");
        assertEquals(2, people.size());
        assertEquals("presenter", people.get(0).get("role"));
        assertEquals("panelist", people.get(1).get("role"));

        List<Map<String, Object>> rows = Forms.parseRegistrantLines("anna@example.com, Anna, Lee\nraj@example.com");
        assertEquals("Lee", rows.get(0).get("last_name"));
        assertEquals("", rows.get(1).get("first_name"));
        assertFalse(rows.get(1).containsKey("last_name"));
    }

    @Test
    public void csvWithQuotesAndCrlf() {
        List<Map<String, Object>> rows = Forms.parseCsv("\uFEFFEmail,First Name,lastname\r\n"
                + "anna@example.com,\"Anna, Jr\",\"Lee \"\"AL\"\"\"\r\n,,\r\nraj@example.com,Raj,\n");
        assertEquals(2, rows.size());
        assertEquals("anna@example.com", rows.get(0).get("email"));
        assertEquals("Anna, Jr", rows.get(0).get("first_name"));
        assertEquals("Lee \"AL\"", rows.get(0).get("lastname"));
        assertEquals("Raj", rows.get(1).get("first_name"));
        assertTrue(Forms.parseCsv("email\n").isEmpty());
    }

    @Test
    public void importSummary() {
        JsonObject res = JsonParser.parseString("{\"added\":2,\"already\":1,\"skipped\":0,"
                + "\"errors\":[{\"email\":\"x@y\",\"message\":\"invalid e-mail\"}]}").getAsJsonObject();
        assertEquals("Added 2, already registered 1, skipped 0. Errors: x@y (invalid e-mail).", Forms.importSummary(res));
        assertEquals("Added 0, already registered 0, skipped 0.", Forms.importSummary(new JsonObject()));
    }

    @Test
    public void printableHidesSecretsAndFiles() {
        Map<String, Object> p = Forms.printable(J.m("client_secret", "s3cret", "banner",
                go.meethour.io.javasdk.MeetHourFile.of(new byte[] {1, 2}, "b.png", "image/png"), "room", "MH1"));
        assertEquals("********", p.get("client_secret"));
        assertEquals("<file b.png>", p.get("banner"));
        assertEquals("MH1", p.get("room"));
    }
}
