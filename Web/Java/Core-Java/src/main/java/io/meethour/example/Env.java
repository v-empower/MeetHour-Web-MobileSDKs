package io.meethour.example;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.HashMap;
import java.util.Map;

/**
 * Configuration: environment variables, then a {@code .env} file in the working directory
 * (or the folder named by {@code MEETHOUR_ENV_FILE}). Environment variables win.
 */
public final class Env {
    private static final Map<String, String> FILE = load();

    private Env() {
    }

    public static String get(String key) {
        return get(key, "");
    }

    public static String get(String key, String fallback) {
        String v = System.getenv(key);
        if (v == null || v.isEmpty()) {
            v = FILE.get(key);
        }
        return v == null || v.isEmpty() ? fallback : v;
    }

    private static Map<String, String> load() {
        Map<String, String> out = new HashMap<>();
        String custom = System.getenv("MEETHOUR_ENV_FILE");
        Path path = Paths.get(custom != null && !custom.isEmpty() ? custom : ".env");
        if (!Files.isRegularFile(path)) {
            return out;
        }
        try {
            for (String line : Files.readAllLines(path, StandardCharsets.UTF_8)) {
                String t = line.trim();
                if (t.isEmpty() || t.startsWith("#") || !t.contains("=")) {
                    continue;
                }
                int i = t.indexOf('=');
                String k = t.substring(0, i).trim();
                String v = t.substring(i + 1).trim();
                if (v.length() >= 2 && (v.startsWith("\"") && v.endsWith("\"") || v.startsWith("'") && v.endsWith("'"))) {
                    v = v.substring(1, v.length() - 1);
                }
                out.put(k, v);
            }
        } catch (IOException e) {
            // no .env: environment variables only
        }
        return out;
    }
}
