package go.meethour.io.android.sdktest.core;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class MeetingIdsTest {
    @Test
    public void plainIdIsKept() {
        assertEquals("MHR123456", MeetingIds.fromInput("  MHR123456 "));
    }

    @Test
    public void linkGivesTheLastPathSegment() {
        assertEquals("MHR123456", MeetingIds.fromInput("https://meethour.io/MHR123456?pcode=abc"));
        assertEquals("MHR123456", MeetingIds.fromInput("https://meethour.io/MHR123456/"));
    }

    @Test
    public void emptyStaysEmpty() {
        assertEquals("", MeetingIds.fromInput(null));
    }
}
