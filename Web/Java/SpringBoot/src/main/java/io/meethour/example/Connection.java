package io.meethour.example;

import java.util.Map;

import com.google.gson.JsonObject;

import go.meethour.io.javasdk.MeetHourClient;

/**
 * The developer account this example is connected to. One per running app: the example is meant to run on
 * your own machine, so every browser that opens it uses the same connection. Secrets stay in this object, on
 * the server; pages only ever show whether they are set.
 */
public final class Connection {
    private static final Connection INSTANCE = new Connection();

    public String clientId = Env.get("MEETHOUR_CLIENT_ID");
    public String clientSecret = Env.get("MEETHOUR_CLIENT_SECRET");
    public String username = Env.get("MEETHOUR_USERNAME");
    public String password = Env.get("MEETHOUR_PASSWORD");
    public String apiKey = Env.get("MEETHOUR_API_KEY");
    public String baseUrl = Env.get("MEETHOUR_BASE_URL", "https://api.meethour.io");
    public final String webhookSecret = Env.get("MEETHOUR_WEBHOOK_SECRET");

    private volatile MeetHourClient client;
    private volatile String email = "";
    private volatile String subscriptionId = "";
    private volatile String userId = "";
    private volatile boolean triedEnv;
    /** One-shot message shown on the next page after a redirect. */
    public volatile Map<String, Object> flash;

    public static Connection get() {
        return INSTANCE;
    }

    public boolean isConnected() {
        return client != null && client.getAccessToken() != null;
    }

    public MeetHourClient client() {
        return client;
    }

    public String email() {
        return email;
    }

    public String subscriptionId() {
        return subscriptionId;
    }

    /** The signed-in user's id; meetings with another user_id are invitations. */
    public String userId() {
        return userId;
    }

    public boolean hasCredentials() {
        return !clientId.isEmpty() && !clientSecret.isEmpty() && !username.isEmpty() && !password.isEmpty();
    }

    /** A client without a token, for endpoints that need none (time zones, countries). */
    public MeetHourClient anonymous() {
        return client != null ? client : MeetHourClient.builder().baseUrl(baseUrl).build();
    }

    /** Connects once with the .env credentials, so a configured example works on first load. */
    public void autoConnect(Ctx ctx) {
        if (triedEnv || isConnected() || !hasCredentials()) {
            return;
        }
        triedEnv = true;
        connect(ctx);
    }

    /** Logs in with the password grant and reads the account e-mail. */
    public synchronized boolean connect(Ctx ctx) {
        MeetHourClient c = MeetHourClient.builder()
                .baseUrl(baseUrl)
                .clientId(clientId)
                .clientSecret(clientSecret)
                .build();
        JsonObject token = ctx.call("auth.login", Map.of("username", username, "password", "********"),
                () -> c.login(username, password));
        if (token == null || c.getAccessToken() == null) {
            if (token != null) {
                ctx.alerts.add(Ui.alert("danger", "login failed", J.str(token, "message", "error_description", "error").isEmpty()
                        ? "No access token was returned. Check the credentials." : J.str(token, "message", "error_description", "error")));
            }
            client = null;
            return false;
        }
        client = c;
        // The token's user (GET userdetails answers under "success").
        JsonObject me = ctx.call("account.getUserDetailsFromToken", Map.of(), () -> c.account().getUserDetailsFromToken());
        email = J.str(me, "success.email", "data.email", "email");
        if (email.isEmpty()) {
            email = username;
        }
        userId = J.str(me, "success.id", "data.id", "id");
        subscriptionId = J.str(me, "success.subscription_id", "data.subscription_id", "subscription_id");
        return true;
    }

    public synchronized boolean refresh(Ctx ctx) {
        if (client == null) {
            return false;
        }
        MeetHourClient c = client;
        return ctx.call("auth.refreshToken", Map.of("refresh_token", "********"), () -> c.refreshToken()) != null;
    }

    public synchronized void disconnect() {
        client = null;
        email = "";
        subscriptionId = "";
        userId = "";
        triedEnv = true;
    }
}
