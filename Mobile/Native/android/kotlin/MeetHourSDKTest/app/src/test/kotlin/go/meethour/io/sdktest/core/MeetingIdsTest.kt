package go.meethour.io.sdktest.core

import org.junit.Assert.assertEquals
import org.junit.Test

class MeetingIdsTest {
    @Test
    fun plainIdIsKept() {
        assertEquals("MHR123456", MeetingIds.fromInput("  MHR123456 "))
    }

    @Test
    fun linkGivesTheLastPathSegment() {
        assertEquals("MHR123456", MeetingIds.fromInput("https://meethour.io/MHR123456?pcode=abc"))
        assertEquals("MHR123456", MeetingIds.fromInput("https://meethour.io/MHR123456/"))
    }

    @Test
    fun emptyStaysEmpty() {
        assertEquals("", MeetingIds.fromInput(null))
    }
}
