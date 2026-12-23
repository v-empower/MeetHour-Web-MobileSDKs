package go.meethour.io.sdktest.core

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import go.meethour.io.javasdk.MeetHourFile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FormsTest {
    @Test
    fun questionsRoundTrip() {
        val q = Forms.parseQuestions("What's your role? | select | required | Developer; Manager\n\nAnything else?")
        assertEquals(2, q.size)
        assertEquals("select", q[0]["type"])
        assertEquals(true, q[0]["required"])
        assertEquals(listOf("Developer", "Manager"), q[0]["options"])
        assertEquals("text", q[1]["type"])
        assertEquals(false, q[1]["required"])

        val reg = JsonParser.parseString(
            "{\"questions\":[{\"label\":\"Role\",\"type\":\"select\",\"required\":true," +
                "\"options\":[\"A\",\"B\"]},{\"label\":\"Notes\",\"type\":\"textarea\",\"required\":false}]}"
        ).asJsonObject
        assertEquals("Role | select | required | A; B\nNotes | textarea | optional", Forms.questionsText(reg))
        assertEquals("", Forms.questionsText(JsonObject()))
    }

    @Test
    fun peopleAndRegistrantLines() {
        val people = Forms.parsePeople("Anna Lee, anna@example.com, Presenter\nRaj, raj@example.com\nbad line")
        assertEquals(2, people.size)
        assertEquals("presenter", people[0]["role"])
        assertEquals("panelist", people[1]["role"])

        val rows = Forms.parseRegistrantLines("anna@example.com, Anna, Lee\nraj@example.com")
        assertEquals("Lee", rows[0]["last_name"])
        assertEquals("", rows[1]["first_name"])
        assertFalse(rows[1].containsKey("last_name"))
    }

    @Test
    fun csvWithQuotesAndCrlf() {
        val rows = Forms.parseCsv(
            "\uFEFFEmail,First Name,lastname\r\n" +
                "anna@example.com,\"Anna, Jr\",\"Lee \"\"AL\"\"\"\r\n,,\r\nraj@example.com,Raj,\n"
        )
        assertEquals(2, rows.size)
        assertEquals("anna@example.com", rows[0]["email"])
        assertEquals("Anna, Jr", rows[0]["first_name"])
        assertEquals("Lee \"AL\"", rows[0]["lastname"])
        assertEquals("Raj", rows[1]["first_name"])
        assertTrue(Forms.parseCsv("email\n").isEmpty())
    }

    @Test
    fun importSummary() {
        val res = JsonParser.parseString(
            "{\"added\":2,\"already\":1,\"skipped\":0," +
                "\"errors\":[{\"email\":\"x@y\",\"message\":\"invalid e-mail\"}]}"
        ).asJsonObject
        assertEquals("Added 2, already registered 1, skipped 0. Errors: x@y (invalid e-mail).", Forms.importSummary(res))
        assertEquals("Added 0, already registered 0, skipped 0.", Forms.importSummary(JsonObject()))
    }

    @Test
    fun printableHidesSecretsAndFiles() {
        val p = Forms.printable(
            J.m("client_secret", "s3cret", "banner", MeetHourFile.of(byteArrayOf(1, 2), "b.png", "image/png"), "room", "MH1")
        )
        assertEquals("********", p["client_secret"])
        assertEquals("<file b.png>", p["banner"])
        assertEquals("MH1", p["room"])
    }
}
