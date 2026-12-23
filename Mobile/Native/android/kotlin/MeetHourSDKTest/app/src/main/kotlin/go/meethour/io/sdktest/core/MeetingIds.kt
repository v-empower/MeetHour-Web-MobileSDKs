package go.meethour.io.sdktest.core

import java.net.URI

/** Reads a meeting ID from what the user typed: an ID, or a link such as https://meethour.io/MHR123456?pcode=… */
object MeetingIds {
    fun fromInput(input: String?): String {
        val value = input?.trim().orEmpty()
        if (value.startsWith("http://") || value.startsWith("https://")) {
            try {
                URI(value).path?.split("/")?.lastOrNull { it.isNotEmpty() }?.let { return it }
            } catch (_: Exception) {
                // Not a valid link: use the text as it is.
            }
        }
        return value
    }
}
