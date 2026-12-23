package go.meethour.io.android.sdktest.core;

import java.net.URI;

/** Reads a meeting ID from what the user typed: an ID, or a link such as https://meethour.io/MHR123456?pcode=… */
public final class MeetingIds {
    private MeetingIds() {
    }

    public static String fromInput(String input) {
        String value = input == null ? "" : input.trim();
        if (value.startsWith("http://") || value.startsWith("https://")) {
            try {
                String path = new URI(value).getPath();
                if (path != null) {
                    String[] parts = path.split("/");
                    for (int i = parts.length - 1; i >= 0; i--) {
                        if (!parts[i].isEmpty()) {
                            return parts[i];
                        }
                    }
                }
            } catch (Exception ignored) {
                // Not a valid link: use the text as it is.
            }
        }
        return value;
    }
}
