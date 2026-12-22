package io.meethour.example;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Proxy;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpServer;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.Part;

/** The Webinars page against a fake Meet Hour API: tabs render, and each form calls the right SDK method. */
class WebinarsTest {
    private static HttpServer server;
    /** Requests the fake API received: "path body". */
    private static final List<String> HITS = Collections.synchronizedList(new ArrayList<>());
    private static volatile boolean participantsMissing;

    @BeforeAll
    static void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            String path = ex.getRequestURI().getPath();
            byte[] in = ex.getRequestBody().readAllBytes();
            String body = new String(in, StandardCharsets.ISO_8859_1);
            HITS.add(path + " " + ex.getRequestHeaders().getFirst("Content-Type") + " " + body);
            int status = 200;
            String type = "application/json";
            String out;
            if (path.endsWith("oauth/token")) {
                out = "{\"access_token\":\"tok\",\"refresh_token\":\"ref\"}";
            } else if (path.endsWith("userdetails")) {
                out = "{\"success\":{\"id\":1,\"email\":\"host@example.test\"}}";
            } else if (path.endsWith("webinar/view")) {
                out = "{\"success\":true,\"room\":\"WB1\",\"joinURL\":\"https://meethour.io/WB1\",\"schedule\":{\"title\":\"Launch\",\"startAt\":1798452000000,"
                        + "\"endAt\":1798455600000,\"timezone\":\"UTC\"},\"registration\":{\"mode\":\"page\"}}";
            } else if (path.endsWith("webinar/token")) {
                out = "{\"success\":true,\"jwt\":\"j\",\"joinURL\":\"https://meethour.io/WB1?jwt=j\"}";
            } else if (path.endsWith("registration/view")) {
                out = "{\"success\":true,\"room\":\"WB1\",\"registration\":{\"mode\":\"page\",\"open\":true,\"capacity\":100,\"fields\":{\"phone\":\"required\"},"
                        + "\"questions\":[{\"label\":\"Role?\",\"type\":\"select\",\"required\":true,\"options\":[\"Dev\",\"PM\"]}],\"highlights\":[\"Live demo\"],"
                        + "\"price\":{\"amount\":1250,\"currency\":\"usd\"},\"reminders\":[60]}}";
            } else if (path.endsWith("registrants/list")) {
                out = "{\"success\":true,\"registrants\":[{\"id\":7,\"first_name\":\"Raj\",\"last_name\":\"K\",\"email\":\"raj@example.test\"}]}";
            } else if (path.endsWith("payments/list")) {
                out = "{\"success\":true,\"payments\":[{\"id\":1,\"name\":\"Raj\",\"email\":\"raj@example.test\",\"amount\":1250,\"currency\":\"usd\","
                        + "\"gateway\":\"stripe\",\"status\":\"paid\",\"paid_at\":\"2026-12-23 10:00:00\"}]}";
            } else if (path.endsWith("participants/list") && participantsMissing) {
                status = 404;
                out = "{\"message\":\"Not Found\"}";
            } else if (path.endsWith("participants/list")) {
                out = "{\"success\":true,\"participants\":[{\"id\":\"p1\",\"name\":\"Anna\",\"email\":\"anna@example.test\",\"role\":\"panelist\","
                        + "\"initialDestination\":\"backstage\",\"joinUrl\":\"https://meethour.io/WB1?jwt=p\"}]}";
            } else if (path.endsWith("registrants/export")) {
                type = "text/csv";
                out = "email,first_name\nraj@example.test,Raj\n";
            } else if (path.endsWith("registrants/import")) {
                out = "{\"success\":true,\"added\":2,\"already\":1,\"skipped\":0,\"errors\":[]}";
            } else {
                out = "{\"success\":true,\"message\":\"OK\"}";
            }
            byte[] bytes = out.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", type);
            ex.sendResponseHeaders(status, bytes.length);
            try (OutputStream os = ex.getResponseBody()) {
                os.write(bytes);
            }
        });
        server.start();
        Connection conn = Connection.get();
        conn.baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        conn.clientId = "cid";
        conn.clientSecret = "sec";
        conn.username = "host@example.test";
        conn.password = "pw";
        assertTrue(conn.connect(new Ctx(request("GET", Map.of(), null))));
    }

    @AfterAll
    static void stop() {
        Connection.get().disconnect();
        server.stop(0);
    }

    @BeforeEach
    void reset() {
        HITS.clear();
        participantsMissing = false;
        Connection.get().flash = null;
    }

    @Test
    void webinarShowsTheFiveTabs() {
        Page p = Webinars.page(new Ctx(request("GET", Map.of("webinar", "WB1", "tab", "payments"), null)));
        Ui.C tabs = find(p, "tabs");
        assertNotNull(tabs);
        List<String> labels = new ArrayList<>();
        for (Object t : (List<?>) tabs.get("tabs")) {
            labels.add(((Ui.C) t).str("label"));
        }
        assertEquals(List.of("Overview", "Registration", "Registrants", "Payments", "People"), labels);
        assertTrue(((Ui.C) ((List<?>) tabs.get("tabs")).get(3)).get("selected").equals(true));
        String all = p.toString();
        assertTrue(all.contains("12.50 USD"), "payment amount in major units");
        assertTrue(all.contains("Raj"), "registrant row");
        assertTrue(all.contains("Anna"), "people row");
        assertTrue(all.contains("Role? | select | required | Dev; PM"), "questions prefilled");
        for (String path : List.of("webinar/view", "webinar/token", "registration/view", "registrants/list", "payments/list", "participants/list")) {
            assertTrue(hit(path), path);
        }
    }

    @Test
    void peopleTabShowsANoticeWhenTheApiLacksParticipants() {
        participantsMissing = true;
        Ctx ctx = new Ctx(request("GET", Map.of("webinar", "WB1", "tab", "people"), null));
        Page p = Webinars.page(ctx);
        String all = p.toString();
        assertTrue(all.contains("kind=info"), "info notice");
        assertTrue(all.contains("People isn't available yet"));
        assertTrue(ctx.alerts.stream().noneMatch(a -> a.str("title").contains("listParticipants")), "no error alert");
    }

    @Test
    void formsPostToTheRightSdkMethod() {
        Object[][] cases = {
            {Map.of("op", "registrant", "webinar", "WB1", "email", "a@example.test", "first_name", "A"), "webinar/registrants/create"},
            {Map.of("op", "registrant-delete", "webinar", "WB1", "registrant_id", "7"), "webinar/registrants/delete"},
            {Map.of("op", "resend", "webinar", "WB1", "registrant_id", "7"), "webinar/registrants/resend"},
            {Map.of("op", "import", "webinar", "WB1", "paste", "a@example.test, A\nb@example.test, B"), "webinar/registrants/import"},
            {Map.of("op", "person-add", "webinar", "WB1", "name", "Anna", "role", "panelist", "notify", "1"), "webinar/participants/add"},
            {Map.of("op", "person-update", "webinar", "WB1", "participant_id", "p1", "role", "presenter", "initial_destination", "main"), "webinar/participants/update"},
            {Map.of("op", "person-remove", "webinar", "WB1", "participant_id", "p1"), "webinar/participants/remove"},
            {Map.of("op", "registration", "webinar", "WB1", "mode", "page", "open", "1", "price_amount", "12.5"), "webinar/registration/update"},
            {Map.of("op", "delete", "webinar", "WB1"), "webinar/delete"},
            {Map.of("op", "schedule", "title", "Launch", "startAt", "2026-12-28T10:00", "endAt", "2026-12-28T11:00",
                "registration_mode", "page", "registration_capacity", "50", "notify", "1"), "webinar/schedule"},
        };
        for (Object[] c : cases) {
            HITS.clear();
            @SuppressWarnings("unchecked")
            Page p = Webinars.page(new Ctx(request("POST", (Map<String, String>) c[0], null)));
            assertFalse(p.redirectTo().isEmpty(), "redirects after " + c[1]);
            assertTrue(hit((String) c[1]), c[1] + " was called; got " + HITS);
        }
    }

    @Test
    void scheduleSendsRegistrationAndNotify() {
        Webinars.page(new Ctx(request("POST", Map.of("op", "schedule", "title", "Launch", "startAt", "2026-12-28T10:00",
                "endAt", "2026-12-28T11:00", "registration_mode", "page", "registration_capacity", "50", "notify", "1"), null)));
        String body = body("webinar/schedule");
        var json = JsonParser.parseString(body).getAsJsonObject();
        assertEquals("page", json.getAsJsonObject("registration").get("mode").getAsString());
        assertEquals(50, json.getAsJsonObject("registration").get("capacity").getAsInt());
        assertTrue(json.get("notify").getAsBoolean());
    }

    @Test
    void registrationWithABannerIsSentAsMultipart() {
        Webinars.page(new Ctx(request("POST", Map.of("op", "registration", "webinar", "WB1", "mode", "page", "field_phone", "required"),
                new byte[] {(byte) 0x89, 'P', 'N', 'G'})));
        String hit = HITS.stream().filter(h -> h.contains("registration/update")).findFirst().orElse("");
        assertTrue(hit.contains("multipart/form-data"), hit);
        assertTrue(hit.contains("filename=\"banner.png\""), "banner file part");
    }

    @Test
    void exportIsACsvDownload() {
        Page p = Webinars.page(new Ctx(request("GET", Map.of("webinar", "WB1", "export", "csv"), null)));
        assertTrue(p.isDownload());
        assertEquals("webinar-WB1-registrants.csv", p.str("downloadName"));
        assertTrue(p.str("downloadType").startsWith("text/csv"));
        assertTrue(p.str("downloadContent").contains("raj@example.test"));
    }

    @Test
    void parsesQuestionsAndMoney() {
        List<Map<String, Object>> q = Webinars.parseQuestions("Role? | select | required | Dev; PM\nNotes");
        assertEquals("select", q.get(0).get("type"));
        assertEquals(true, q.get(0).get("required"));
        assertEquals(List.of("Dev", "PM"), q.get(0).get("options"));
        assertEquals("text", q.get(1).get("type"));
        assertEquals("12.50 USD", Webinars.money("1250", "usd"));
        assertEquals("1250 JPY", Webinars.money("1250", "jpy"));
    }

    // ---- helpers ----

    private static boolean hit(String path) {
        return HITS.stream().anyMatch(h -> h.split(" ", 2)[0].endsWith(path));
    }

    private static String body(String path) {
        String h = HITS.stream().filter(x -> x.split(" ", 2)[0].endsWith(path)).findFirst().orElse("");
        return h.substring(h.indexOf('{'));
    }

    private static Ui.C find(Object node, String type) {
        if (node instanceof Ui.C) {
            Ui.C c = (Ui.C) node;
            if (type.equals(c.get("type"))) {
                return c;
            }
            for (Object v : c.values()) {
                Ui.C f = find(v, type);
                if (f != null) {
                    return f;
                }
            }
        } else if (node instanceof List) {
            for (Object v : (List<?>) node) {
                Ui.C f = find(v, type);
                if (f != null) {
                    return f;
                }
            }
        }
        return null;
    }

    /** A minimal servlet request: parameters, method, and optionally a "banner" file part. */
    static HttpServletRequest request(String method, Map<String, String> params, byte[] banner) {
        Map<String, String[]> values = new LinkedHashMap<>();
        params.forEach((k, v) -> values.put(k, new String[] {v}));
        Part part = banner == null ? null : (Part) Proxy.newProxyInstance(WebinarsTest.class.getClassLoader(), new Class<?>[] {Part.class},
                (proxy, m, args) -> {
                    switch (m.getName()) {
                        case "getSize": return (long) banner.length;
                        case "getInputStream": return (InputStream) new java.io.ByteArrayInputStream(banner);
                        case "getSubmittedFileName": return "banner.png";
                        case "getContentType": return "image/png";
                        default: return null;
                    }
                });
        return (HttpServletRequest) Proxy.newProxyInstance(WebinarsTest.class.getClassLoader(), new Class<?>[] {HttpServletRequest.class},
                (proxy, m, args) -> {
                    switch (m.getName()) {
                        case "getMethod": return method;
                        case "getParameter": return values.containsKey(args[0]) ? values.get(args[0])[0] : null;
                        case "getParameterValues": return values.get(args[0]);
                        case "getContentType": return banner == null ? null : "multipart/form-data; boundary=x";
                        case "getPart": return "banner".equals(args[0]) ? part : null;
                        case "getScheme": return "http";
                        case "getContextPath": return "";
                        case "getHeader": return "Host".equals(args[0]) ? "localhost" : null;
                        default: return null;
                    }
                });
    }
}
