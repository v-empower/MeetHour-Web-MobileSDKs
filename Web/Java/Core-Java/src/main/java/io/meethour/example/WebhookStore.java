package io.meethour.example;

import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

import com.google.gson.JsonParser;

import go.meethour.io.javasdk.webhooks.WebhookEvent;
import go.meethour.io.javasdk.webhooks.Webhooks;

/** The last 50 webhook deliveries, kept in memory, with the result of the signature check. */
public final class WebhookStore {
    private static final int MAX = 50;
    private static final Deque<Event> EVENTS = new ArrayDeque<>();
    private static int seq;

    /** One delivery. */
    public static final class Event {
        public final int seq;
        public final String receivedAt = LocalDateTime.now().withNano(0).toString().replace('T', ' ');
        public final String type;
        public final String eventId;
        public final boolean verified;
        public final String reason;
        public final String payload;

        Event(int seq, String type, String eventId, boolean verified, String reason, String payload) {
            this.seq = seq;
            this.type = type;
            this.eventId = eventId;
            this.verified = verified;
            this.reason = reason;
            this.payload = payload;
        }
    }

    private WebhookStore() {
    }

    /**
     * Verifies the X-Signature of a raw body and records the delivery.
     *
     * @return true when the signature is valid
     */
    public static synchronized boolean receive(String rawBody, String signature, String secret) {
        boolean ok = false;
        String reason;
        if (secret == null || secret.isEmpty()) {
            reason = "No secret set";
        } else if (signature == null || signature.isEmpty()) {
            reason = "No signature";
        } else {
            ok = Webhooks.verifySignature(rawBody, signature, secret);
            reason = ok ? "Valid" : "Bad signature";
        }
        String type = "unknown";
        String id = "";
        String pretty = rawBody;
        try {
            WebhookEvent e = Webhooks.parseEvent(rawBody);
            type = e.getEventType() == null ? "unknown" : e.getEventType();
            id = e.getEventId() == null ? "" : e.getEventId();
            pretty = J.pretty(JsonParser.parseString(rawBody));
        } catch (RuntimeException ex) {
            reason = ok ? "Bad JSON" : reason;
            ok = false;
        }
        EVENTS.addFirst(new Event(++seq, type, id, ok, reason, pretty));
        while (EVENTS.size() > MAX) {
            EVENTS.removeLast();
        }
        return ok;
    }

    public static synchronized List<Event> all() {
        return new ArrayList<>(EVENTS);
    }

    public static synchronized void clear() {
        EVENTS.clear();
    }
}
