package go.meethour.io.sdktest.core

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.google.gson.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class JTest {
    private fun json(s: String): JsonObject = JsonParser.parseString(s).asJsonObject

    @Test
    fun listsAreFoundUnderAnyKey() {
        assertEquals(2, J.list(json("{\"meetings\":[{},{}]}"), "meetings").size)
        assertEquals(1, J.list(json("{\"data\":{\"usercontacts\":[{}]}}"), "usercontacts", "contacts").size)
        assertEquals(3, J.list(json("{\"data\":[{},{},{}]}"), "nothing").size)
        assertEquals(1, J.list(json("{\"recordings\":{\"data\":[{}],\"total\":1}}"), "recordings").size)
        assertEquals("a", J.str(J.list(json("{\"x\":[\"a\"]}"), "x")[0], "value"))
        assertTrue(J.list(null, "x").isEmpty())
    }

    @Test
    fun valuesByPath() {
        val o = json("{\"meeting\":{\"id\":7,\"topic\":\"\",\"settings\":\"{\\\"A\\\":1}\"},\"n\":null}")
        assertEquals("7", J.str(o, "meeting.id"))
        assertEquals("fallback", J.strOr(o, "fallback", "meeting.topic", "n"))
        assertEquals(7, J.integer(o, 0, "meeting.id"))
        assertEquals(1, J.integer(J.obj(o, "meeting.settings"), 0, "A"))
        assertEquals(5, J.integer(o, 5, "missing"))
    }

    @Test
    fun truthy() {
        assertTrue(J.truthy(JsonPrimitive(1)))
        assertTrue(J.truthy(JsonPrimitive("yes")))
        assertFalse(J.truthy(JsonPrimitive("0")))
        assertFalse(J.truthy(JsonPrimitive(false)))
        assertFalse(J.truthy(null))
    }

    @Test(expected = IllegalArgumentException::class)
    fun explorerBodyMustBeAnObject() {
        J.parseObject("[1, 2]")
    }
}
