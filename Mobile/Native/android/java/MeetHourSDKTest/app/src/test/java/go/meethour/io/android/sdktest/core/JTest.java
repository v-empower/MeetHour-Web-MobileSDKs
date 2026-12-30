package go.meethour.io.android.sdktest.core;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonPrimitive;

import org.junit.Test;

public class JTest {
    private static JsonObject json(String s) {
        return JsonParser.parseString(s).getAsJsonObject();
    }

    @Test
    public void listsAreFoundUnderAnyKey() {
        assertEquals(2, J.list(json("{\"meetings\":[{},{}]}"), "meetings").size());
        assertEquals(1, J.list(json("{\"data\":{\"usercontacts\":[{}]}}"), "usercontacts", "contacts").size());
        assertEquals(3, J.list(json("{\"data\":[{},{},{}]}"), "nothing").size());
        assertEquals(1, J.list(json("{\"recordings\":{\"data\":[{}],\"total\":1}}"), "recordings").size());
        assertEquals("a", J.str(J.list(json("{\"x\":[\"a\"]}"), "x").get(0), "value"));
        assertTrue(J.list(null, "x").isEmpty());
    }

    @Test
    public void valuesByPath() {
        JsonObject o = json("{\"meeting\":{\"id\":7,\"topic\":\"\",\"settings\":\"{\\\"A\\\":1}\"},\"n\":null}");
        assertEquals("7", J.str(o, "meeting.id"));
        assertEquals("fallback", J.strOr(o, "fallback", "meeting.topic", "n"));
        assertEquals(7, J.integer(o, 0, "meeting.id"));
        assertEquals(1, J.integer(J.obj(o, "meeting.settings"), 0, "A"));
        assertEquals(5, J.integer(o, 5, "missing"));
    }

    @Test
    public void truthy() {
        assertTrue(J.truthy(new JsonPrimitive(1)));
        assertTrue(J.truthy(new JsonPrimitive("yes")));
        assertFalse(J.truthy(new JsonPrimitive("0")));
        assertFalse(J.truthy(new JsonPrimitive(false)));
        assertFalse(J.truthy(null));
    }

    @Test(expected = IllegalArgumentException.class)
    public void explorerBodyMustBeAnObject() {
        J.parseObject("[1, 2]");
    }
}
