package go.meethour.io.sdktest

import java.net.URI

/** Reads a meeting ID from what the user typed: an ID, or a link such as https://meethour.io/MHR123456?pcode=… */
object MeetingIds {
    fun fromInput(input: String?): String {
        val value = input?.trim().orEmpty()
        if (value.startsWith("http://") || value.startsWith("https://")) {
            val path = runCatching { URI(value).path }.getOrNull()
            path?.split("/")?.lastOrNull { it.isNotEmpty() }?.let { return it }
        }
        return value
    }
}
