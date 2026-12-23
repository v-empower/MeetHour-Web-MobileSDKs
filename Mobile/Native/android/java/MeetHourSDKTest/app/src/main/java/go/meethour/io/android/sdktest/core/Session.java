package go.meethour.io.android.sdktest.core;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import go.meethour.io.android.sdktest.BuildConfig;
import go.meethour.io.javasdk.MeetHourClient;
import go.meethour.io.javasdk.exceptions.MeetHourApiException;
import go.meethour.io.javasdk.exceptions.MeetHourException;

/**
 * App-wide state: the token backend URL, the Meet Hour Java SDK client and the last SDK calls (for the "API calls on
 * this page" panel). The access token is kept in memory only; on start the app asks the backend for a new one.
 */
public final class Session {
    /** One SDK call. */
    public interface SdkCall<T> {
        T call(MeetHourClient client) throws Exception;
    }

    public interface Callback<T> {
        void done(T value);
    }

    /** A join asked for on another screen (a meeting row, a webinar role): read and cleared by the Join screen. */
    public static final class JoinRequest {
        public final String meetingId;
        public final String pcode;
        /** A JWT that came with the request (a webinar role link); empty to ask the backend. */
        public final String jwt;
        /** What the JWT joins as, e.g. "Panelist". */
        public final String label;

        public JoinRequest(String meetingId, String pcode) {
            this(meetingId, pcode, "", "");
        }

        public JoinRequest(String meetingId, String pcode, String jwt, String label) {
            this.meetingId = meetingId;
            this.pcode = pcode;
            this.jwt = jwt == null ? "" : jwt;
            this.label = label == null ? "" : label;
        }
    }

    private static final Session INSTANCE = new Session();
    private static final String PREFS = "meethour_example";

    private final ExecutorService executor = Executors.newFixedThreadPool(4);
    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Runnable> listeners = new ArrayList<>();
    private final List<ApiCall> calls = new ArrayList<>();

    private SharedPreferences prefs;
    private String backendUrl = BuildConfig.MEETHOUR_BACKEND_URL;
    private String apiUrl = BuildConfig.MEETHOUR_API_URL;
    private MeetHourClient client;
    private boolean connecting;
    private String connectError;
    private String userEmail = "";
    private String userName = "";
    private String userDetailsError;
    private JsonObject userDetails = new JsonObject();
    private JoinRequest pendingJoin;

    private Session() {
    }

    public static Session get() {
        return INSTANCE;
    }

    public void init(Context context) {
        if (prefs != null) {
            return;
        }
        prefs = context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        backendUrl = prefs.getString("backend_url", backendUrl);
        apiUrl = prefs.getString("api_url", apiUrl);
    }

    public SharedPreferences prefs() {
        return prefs;
    }

    // ---- listeners ----

    public void addListener(Runnable listener) {
        listeners.add(listener);
    }

    public void removeListener(Runnable listener) {
        listeners.remove(listener);
    }

    private void notifyListeners() {
        for (Runnable r : new ArrayList<>(listeners)) {
            r.run();
        }
    }

    // ---- state ----

    public boolean isConnected() {
        return client != null;
    }

    public boolean isConnecting() {
        return connecting;
    }

    public String getConnectError() {
        return connectError;
    }

    public String getUserEmail() {
        return userEmail;
    }

    public String getUserName() {
        return userName;
    }

    public String getUserDetailsError() {
        return userDetailsError;
    }

    /** account.getUserDetails' data, as read when connecting. */
    public JsonObject getUserDetails() {
        return userDetails;
    }

    public String getBackendUrl() {
        return backendUrl;
    }

    public String getApiUrl() {
        return apiUrl;
    }

    public void saveUrls(String backend, String api) {
        backendUrl = backend.trim();
        apiUrl = api.trim().isEmpty() ? BuildConfig.MEETHOUR_API_URL : api.trim();
        if (prefs != null) {
            prefs.edit().putString("backend_url", backendUrl).putString("api_url", apiUrl).apply();
        }
        notifyListeners();
    }

    public TokenBackend backend() {
        return new TokenBackend(backendUrl);
    }

    public List<ApiCall> getCalls() {
        return calls;
    }

    public void requestJoin(JoinRequest request) {
        pendingJoin = request;
        notifyListeners();
    }

    public boolean hasPendingJoin() {
        return pendingJoin != null;
    }

    public JoinRequest takePendingJoin() {
        JoinRequest r = pendingJoin;
        pendingJoin = null;
        return r;
    }

    // ---- connect ----

    /** Gets an access token from the backend, builds the SDK client and reads who is connected. */
    public void connect(Callback<Boolean> done) {
        connecting = true;
        connectError = null;
        notifyListeners();
        executor.execute(() -> {
            MeetHourClient c = null;
            String error = null;
            JsonObject details = null;
            String detailsError = null;
            try {
                String token = backend().fetchAccessToken();
                c = MeetHourClient.builder().baseUrl(apiUrl).accessToken(token).build();
                // Who is connected. A failure here doesn't undo the connection: the token works, and user details
                // also read billing data, which fails on an API without Stripe.
                try {
                    final MeetHourClient fc = c;
                    details = track("account.getUserDetails", J.m(), () -> fc.account().getUserDetails());
                } catch (Exception e) {
                    detailsError = describeError(e);
                }
            } catch (Exception e) {
                error = describeError(e);
            }
            final MeetHourClient fc = c;
            final String fe = error;
            final JsonObject fd = details;
            final String fde = detailsError;
            main.post(() -> {
                connecting = false;
                client = fe == null ? fc : null;
                connectError = fe;
                userDetailsError = fde;
                userDetails = fd == null ? new JsonObject() : J.obj(fd, "data");
                userEmail = J.str(userDetails, "email");
                userName = J.str(userDetails, "name");
                notifyListeners();
                if (done != null) {
                    done.done(fe == null);
                }
            });
        });
    }

    public void disconnect() {
        client = null;
        userEmail = "";
        userName = "";
        userDetails = new JsonObject();
        notifyListeners();
    }

    // ---- SDK calls ----

    /**
     * Runs one SDK call off the main thread and records it for the API panel. {@code method} is the SDK name, e.g.
     * {@code meetings.viewMeeting}. One of the callbacks runs on the main thread.
     */
    public <T> void run(String method, Map<String, Object> params, SdkCall<T> call, Callback<T> ok, Callback<Throwable> failed) {
        MeetHourClient c = client;
        if (c == null) {
            failed.done(new IllegalStateException("Not connected. Connect on the Home screen first."));
            return;
        }
        executor.execute(() -> {
            try {
                T result = track(method, params, () -> call.call(c));
                main.post(() -> ok.done(result));
            } catch (Throwable e) {
                main.post(() -> failed.done(e));
            }
        });
    }

    /** Runs blocking work (the token backend) off the main thread. */
    public <T> void background(java.util.concurrent.Callable<T> work, Callback<T> ok, Callback<Throwable> failed) {
        executor.execute(() -> {
            try {
                T result = work.call();
                main.post(() -> ok.done(result));
            } catch (Throwable e) {
                main.post(() -> failed.done(e));
            }
        });
    }

    private interface Work<T> {
        T run() throws Exception;
    }

    private <T> T track(String method, Map<String, Object> params, Work<T> work) throws Exception {
        String request = J.pretty(Forms.printable(params));
        try {
            T result = work.run();
            String response = result instanceof String
                    ? truncate((String) result) : J.pretty(result);
            record(new ApiCall(method, request, response, null, 200));
            return result;
        } catch (MeetHourApiException e) {
            record(new ApiCall(method, request, e.getBody() == null ? e.getMessage() : truncate(e.getBody()), e.getMessage(), e.getStatus()));
            throw e;
        } catch (Exception e) {
            record(new ApiCall(method, request, "", describeError(e), 0));
            throw e;
        }
    }

    private static String truncate(String s) {
        return s.length() > 4000 ? s.substring(0, 4000) + "\n…" : s;
    }

    private void record(ApiCall call) {
        main.post(() -> {
            calls.add(0, call);
            if (calls.size() > 50) {
                calls.remove(calls.size() - 1);
            }
            notifyListeners();
        });
    }

    /** The API's message, never a stack trace. */
    public static String describeError(Throwable error) {
        if (error instanceof MeetHourException || error instanceof java.io.IOException || error instanceof IllegalStateException
                || error instanceof IllegalArgumentException) {
            String m = error.getMessage();
            return m == null || m.isEmpty() ? error.getClass().getSimpleName() : m;
        }
        return String.valueOf(error);
    }

    /** HTTP status of an API error; 0 for anything else. */
    public static int statusOf(Throwable error) {
        return error instanceof MeetHourApiException ? ((MeetHourApiException) error).getStatus() : 0;
    }

    /** The plan lacks the feature (code 1181, or 402/403 that talks about the plan), e.g. webinars without the Webinar plan. */
    public static boolean isPlanError(Throwable error) {
        if (!(error instanceof MeetHourApiException)) {
            return false;
        }
        MeetHourApiException e = (MeetHourApiException) error;
        String m = e.getMessage() == null ? "" : e.getMessage().toLowerCase(java.util.Locale.ROOT);
        return "1181".equals(e.getCode()) || e.getStatus() == 402
                || (e.getStatus() == 403 && (m.contains("plan") || m.contains("upgrade") || m.contains("subscription")));
    }
}
