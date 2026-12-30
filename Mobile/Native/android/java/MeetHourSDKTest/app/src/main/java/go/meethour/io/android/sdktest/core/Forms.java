package go.meethour.io.android.sdktest.core;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Turns what people type in the forms into API request fields, and API answers into text. */
public final class Forms {
    public static final String[] ROLES = {"moderator", "panelist", "presenter", "participant", "visitor"};

    private Forms() {
    }

    public static List<String> nonEmptyLines(String text) {
        List<String> out = new ArrayList<>();
        for (String l : (text == null ? "" : text).split("\\r?\\n")) {
            if (!l.trim().isEmpty()) {
                out.add(l.trim());
            }
        }
        return out;
    }

    /** "label | type | required | a; b" lines into the API's questions array. */
    public static List<Map<String, Object>> parseQuestions(String text) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String line : nonEmptyLines(text)) {
            String[] parts = line.split("\\|");
            Map<String, Object> q = new LinkedHashMap<>();
            q.put("label", parts[0].trim());
            q.put("type", parts.length > 1 && !parts[1].trim().isEmpty() ? parts[1].trim().toLowerCase(Locale.ROOT) : "text");
            q.put("required", parts.length > 2 && parts[2].trim().equalsIgnoreCase("required"));
            List<String> options = new ArrayList<>();
            if (parts.length > 3) {
                for (String o : parts[3].split(";")) {
                    if (!o.trim().isEmpty()) {
                        options.add(o.trim());
                    }
                }
            }
            q.put("options", options);
            out.add(q);
        }
        return out;
    }

    /** The registration's questions back as the lines {@link #parseQuestions} reads. */
    public static String questionsText(JsonObject registration) {
        JsonElement qs = J.at(registration, "questions");
        if (qs == null || !qs.isJsonArray()) {
            return "";
        }
        List<String> lines = new ArrayList<>();
        for (JsonElement e : qs.getAsJsonArray()) {
            List<String> opts = J.strings(e, "options");
            String line = J.str(e, "label") + " | " + J.strOr(e, "text", "type") + " | "
                    + (J.truthy(J.at(e, "required")) ? "required" : "optional");
            lines.add(opts.isEmpty() ? line : line + " | " + String.join("; ", opts));
        }
        return String.join("\n", lines);
    }

    /** "Name, e-mail, role" lines into scheduleWebinar's people. A missing role is panelist. */
    public static List<Map<String, Object>> parsePeople(String text) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String line : nonEmptyLines(text)) {
            String[] parts = line.split(",");
            if (parts.length >= 2 && !parts[0].trim().isEmpty()) {
                String role = parts.length > 2 && !parts[2].trim().isEmpty() ? parts[2].trim().toLowerCase(Locale.ROOT) : "panelist";
                out.add(J.m("name", parts[0].trim(), "email", parts[1].trim(), "role", role));
            }
        }
        return out;
    }

    /** "e-mail, first name, last name" lines into importRegistrants' registrants. */
    public static List<Map<String, Object>> parseRegistrantLines(String text) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (String line : nonEmptyLines(text)) {
            String[] parts = line.split(",");
            Map<String, Object> r = J.m("email", parts[0].trim(), "first_name", parts.length > 1 ? parts[1].trim() : "");
            if (parts.length > 2 && !parts[2].trim().isEmpty()) {
                r.put("last_name", parts[2].trim());
            }
            out.add(r);
        }
        return out;
    }

    /**
     * A CSV with a header row into one map per row, keys lowercased. Handles quoted fields with commas and doubled
     * quotes. Rows without any value are dropped.
     */
    public static List<Map<String, Object>> parseCsv(String text) {
        List<Map<String, Object>> out = new ArrayList<>();
        List<List<String>> rows = csvRows(text == null ? "" : text);
        if (rows.size() < 2) {
            return out;
        }
        List<String> header = new ArrayList<>();
        for (String h : rows.get(0)) {
            header.add(h.trim().toLowerCase(Locale.ROOT).replace(' ', '_').replace("\uFEFF", ""));
        }
        for (int i = 1; i < rows.size(); i++) {
            Map<String, Object> row = new LinkedHashMap<>();
            boolean any = false;
            List<String> cells = rows.get(i);
            for (int c = 0; c < header.size() && c < cells.size(); c++) {
                String v = cells.get(c).trim();
                if (!header.get(c).isEmpty()) {
                    row.put(header.get(c), v);
                    any |= !v.isEmpty();
                }
            }
            if (any) {
                out.add(row);
            }
        }
        return out;
    }

    private static List<List<String>> csvRows(String text) {
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (quoted) {
                if (ch == '"' && i + 1 < text.length() && text.charAt(i + 1) == '"') {
                    cell.append('"');
                    i++;
                } else if (ch == '"') {
                    quoted = false;
                } else {
                    cell.append(ch);
                }
            } else if (ch == '"') {
                quoted = true;
            } else if (ch == ',') {
                row.add(cell.toString());
                cell.setLength(0);
            } else if (ch == '\n' || ch == '\r') {
                if (ch == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') {
                    i++;
                }
                row.add(cell.toString());
                cell.setLength(0);
                rows.add(row);
                row = new ArrayList<>();
            } else {
                cell.append(ch);
            }
        }
        if (cell.length() > 0 || !row.isEmpty()) {
            row.add(cell.toString());
            rows.add(row);
        }
        return rows;
    }

    /** importRegistrants' answer as one sentence: "Added 2, already registered 1, skipped 0. Errors: x (reason)." */
    public static String importSummary(JsonObject res) {
        StringBuilder s = new StringBuilder("Added " + num(res, "added") + ", already registered " + num(res, "already")
                + ", skipped " + num(res, "skipped") + ".");
        JsonElement errors = J.at(res, "errors");
        if (errors == null) {
            errors = J.at(res, "data.errors");
        }
        if (errors != null && errors.isJsonArray() && errors.getAsJsonArray().size() > 0) {
            List<String> parts = new ArrayList<>();
            for (JsonElement e : errors.getAsJsonArray()) {
                parts.add(J.str(e, "email") + " (" + J.str(e, "message") + ")");
            }
            s.append(" Errors: ").append(String.join(", ", parts)).append('.');
        }
        return s.toString();
    }

    private static String num(JsonObject res, String key) {
        return J.strOr(res, "0", key, "data." + key);
    }

    /** A copy of the request for the API panel without secrets or file bytes. */
    public static Map<String, Object> printable(Map<String, Object> params) {
        Map<String, Object> copy = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : params.entrySet()) {
            Object v = e.getValue();
            String k = e.getKey();
            if (k.equals("client_secret") || k.equals("password") || k.equals("refresh_token")) {
                v = "********";
            } else if (v instanceof go.meethour.io.javasdk.MeetHourFile) {
                v = "<file " + ((go.meethour.io.javasdk.MeetHourFile) v).getFilename() + ">";
            }
            copy.put(k, v);
        }
        return copy;
    }
}
