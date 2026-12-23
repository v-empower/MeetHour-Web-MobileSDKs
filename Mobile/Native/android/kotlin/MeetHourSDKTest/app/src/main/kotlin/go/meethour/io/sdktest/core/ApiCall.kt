package go.meethour.io.sdktest.core

/** One SDK call as shown in the "API calls on this page" panel. */
data class ApiCall(
    val method: String,
    val request: String,
    val response: String,
    /** The error message, or null when the call worked. */
    val error: String?,
    /** HTTP status (0 when the request wasn't sent). */
    val status: Int,
) {
    val at: Long = System.currentTimeMillis()
}
