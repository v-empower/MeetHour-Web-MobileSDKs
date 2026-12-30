package go.meethour.io.android.sdktest.core;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.fail;

import java.io.IOException;

import org.junit.Test;

public class TokenBackendTest {
    @Test
    public void readsTheAccessTokenAndTheMeetingJwt() throws IOException {
        assertEquals("tok", TokenBackend.parseAccessToken(TokenBackend.parse(200, "{\"access_token\":\"tok\",\"expires_in\":604800}")));
        TokenBackend.MeetingToken t = TokenBackend.parseMeetingToken(TokenBackend.parse(200, "{\"jwt\":\"j\",\"pcode\":\"p\"}"));
        assertEquals("j", t.jwt);
        assertEquals("p", t.pcode);
    }

    @Test
    public void errorsCarryTheBackendsMessage() {
        expect(() -> TokenBackend.parse(500, "{\"message\":\"MEETHOUR_CLIENT_SECRET is not set\"}"),
                "Token backend: MEETHOUR_CLIENT_SECRET is not set");
        expect(() -> TokenBackend.parse(200, "{\"success\":false,\"error\":\"nope\"}"), "Token backend: nope");
        expect(() -> TokenBackend.parse(502, "<html>"), "Token backend: HTTP 502");
        expect(() -> TokenBackend.parse(200, "<html>"), "The token backend did not answer with JSON (HTTP 200).");
        expect(() -> TokenBackend.parseAccessToken(TokenBackend.parse(200, "{}")), "The token backend answered without an access_token.");
    }

    @Test
    public void emptyBackendUrlIsExplained() {
        expect(() -> new TokenBackend("  ").fetchAccessToken(), "Set the token backend URL in Settings first.");
    }

    @Test
    public void trailingSlashesAreDropped() {
        assertEquals("http://10.0.2.2:3000/api", new TokenBackend("http://10.0.2.2:3000/api//").getBaseUrl());
    }

    private interface Call {
        Object run() throws IOException;
    }

    private static void expect(Call call, String message) {
        try {
            call.run();
            fail("expected an error");
        } catch (IOException e) {
            assertEquals(message, e.getMessage());
        }
    }
}
