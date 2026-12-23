package go.meethour.io.android.sdktest.core;

/** One SDK call as shown in the "API calls on this page" panel. */
public final class ApiCall {
    public final String method;
    public final String request;
    public final String response;
    /** The error message, or null when the call worked. */
    public final String error;
    /** HTTP status (0 when the request wasn't sent). */
    public final int status;
    public final long at = System.currentTimeMillis();

    public ApiCall(String method, String request, String response, String error, int status) {
        this.method = method;
        this.request = request;
        this.response = response;
        this.error = error;
        this.status = status;
    }
}
