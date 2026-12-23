package go.meethour.io.sdktest.pages

import android.text.InputType
import android.widget.EditText
import android.widget.LinearLayout
import go.meethour.io.sdktest.BuildConfig
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/**
 * Settings: the token backend URL and the API base URL. The backend holds the client ID, client secret, e-mail and
 * password and gives the app an access token (`POST /token`); nothing secret is stored on the device.
 */
class SettingsPage(activity: MainActivity) : Page(activity) {
    private lateinit var backend: EditText
    private lateinit var api: EditText

    override val title get() = "Settings"
    override val subtitle get() = "Your token backend. Your Meet Hour credentials stay on it, never in this app."
    override val icon get() = R.drawable.ic_settings
    override val needsConnection get() = false

    override fun build(body: LinearLayout) {
        val form = ui.card(body, "Connection settings")
        ui.muted(
            form,
            "The app asks POST <backend>/token for an access token and calls the Meet Hour API with the Java " +
                "SDK. Android emulator: your computer is 10.0.2.2.",
        )
        val uri = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        backend = ui.field(form, "Token backend URL", session.backendUrl, uri)
        api = ui.field(form, "Meet Hour API base URL", session.apiUrl, uri)
        val buttons = ui.flow(form)
        ui.button(buttons, if (session.isConnecting) "Connecting…" else "Save & connect", Ui.Style.FILLED) {
            session.saveUrls(Ui.value(backend), Ui.value(api))
            session.connect { ok ->
                if (isAlive) {
                    val email = session.userEmail
                    ui.toast(if (ok) "Connected" + (if (email.isEmpty()) "." else " as $email.") else session.connectError.orEmpty())
                    render()
                }
            }
            render()
        }.isEnabled = !session.isConnecting
        ui.button(buttons, "Reset", Ui.Style.TEXT) {
            backend.setText(BuildConfig.MEETHOUR_BACKEND_URL)
            api.setText(BuildConfig.MEETHOUR_API_URL)
        }

        val status = ui.card(body, "Connection")
        session.connectError?.let { ui.alert(status, it, Ui.Kind.DANGER) }
        ui.kv(
            status, "Status",
            when {
                session.isConnected -> "Connected"
                session.isConnecting -> "Connecting…"
                else -> "Not connected"
            },
        )
        ui.kv(status, "Account", session.userEmail)
        ui.kv(status, "Name", session.userName)
        ui.kv(status, "Access token", if (session.isConnected) "In memory only" else "None")
        ui.kv(status, "Conference server", BuildConfig.MEETHOUR_SERVER_URL)
        session.userDetailsError?.let {
            ui.alert(status, "Connected, but user details could not be read: $it", Ui.Kind.WARNING)
        }
        if (session.isConnected) {
            val actions = ui.flow(status)
            ui.button(actions, "New access token", Ui.Style.OUTLINED) {
                session.connect { ok ->
                    if (isAlive) {
                        ui.toast(if (ok) "A new access token is in memory." else session.connectError.orEmpty())
                    }
                }
            }
            ui.button(actions, "Disconnect", Ui.Style.DANGER) {
                ui.confirm(
                    "Disconnect?",
                    "The access token is dropped from memory. Connect again to load your data.", "Disconnect", true,
                ) {
                    session.disconnect()
                    render()
                }
            }
        }

        val about = ui.card(body, "Token backend contract")
        ui.kv(about, "Access token", "POST <backend>/token → {access_token}")
        ui.kv(about, "Meeting JWT", "POST <backend>/jwt {meeting_id, contact_id?} → {jwt, pcode}")
        ui.kv(about, "Webhook events", "GET <backend>/webhooks/events → {events}")
        ui.muted(
            about,
            "The Node.js example's /api implements these routes. In production, put your own user sign-in in " +
                "front of them.",
        )
    }
}
