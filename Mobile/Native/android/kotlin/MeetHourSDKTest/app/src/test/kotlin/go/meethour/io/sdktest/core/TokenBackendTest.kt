package go.meethour.io.sdktest.core

import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test
import java.io.IOException

class TokenBackendTest {
    @Test
    fun readsTheAccessTokenAndTheMeetingJwt() {
        assertEquals("tok", TokenBackend.parseAccessToken(TokenBackend.parse(200, "{\"access_token\":\"tok\",\"expires_in\":604800}")))
        val t = TokenBackend.parseMeetingToken(TokenBackend.parse(200, "{\"jwt\":\"j\",\"pcode\":\"p\"}"))
        assertEquals("j", t.jwt)
        assertEquals("p", t.pcode)
    }

    @Test
    fun errorsCarryTheBackendsMessage() {
        expect("Token backend: MEETHOUR_CLIENT_SECRET is not set") {
            TokenBackend.parse(500, "{\"message\":\"MEETHOUR_CLIENT_SECRET is not set\"}")
        }
        expect("Token backend: nope") { TokenBackend.parse(200, "{\"success\":false,\"error\":\"nope\"}") }
        expect("Token backend: HTTP 502") { TokenBackend.parse(502, "<html>") }
        expect("The token backend did not answer with JSON (HTTP 200).") { TokenBackend.parse(200, "<html>") }
        expect("The token backend answered without an access_token.") {
            TokenBackend.parseAccessToken(TokenBackend.parse(200, "{}"))
        }
    }

    @Test
    fun emptyBackendUrlIsExplained() {
        expect("Set the token backend URL in Settings first.") { TokenBackend("  ").fetchAccessToken() }
    }

    @Test
    fun trailingSlashesAreDropped() {
        assertEquals("http://10.0.2.2:3000/api", TokenBackend("http://10.0.2.2:3000/api//").baseUrl)
    }

    private fun expect(message: String, call: () -> Any) {
        try {
            call()
            fail("expected an error")
        } catch (e: IOException) {
            assertEquals(message, e.message)
        }
    }
}
