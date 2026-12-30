package go.meethour.io.sdktest.pages

import android.widget.LinearLayout
import com.google.android.material.materialswitch.MaterialSwitch
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/** Notifications: the notification centre with unread badges, mark all read, and the notification settings. */
class NotificationsPage(activity: MainActivity) : Page(activity) {
    private val items = mutableListOf<JsonObject>()
    private var loading = false
    private var error: Throwable? = null

    override val title get() = "Notifications"
    override val subtitle get() = "What Meet Hour has told you."
    override val icon get() = R.drawable.ic_notifications

    override val sdkMethods: List<String>
        get() = listOf("notifications.notificationCentre", "notifications.markNotificationsRead", "notifications.saveNotificationSettings")

    override fun load() {
        loading = true
        error = null
        render()
        val q = J.m("limit", 20, "page", 1)
        call("notifications.notificationCentre", q, { c -> c.notifications().notificationCentre(q) }, { r ->
            items.clear()
            items.addAll(J.list(r, "notifications"))
            loading = false
            render()
        }, { e ->
            loading = false
            error = e
            render()
        })
    }

    override fun build(body: LinearLayout) {
        error?.let { errorAlert(body, it) }
        val unread = items.filter { isUnread(it) }.map { J.integer(it, 0, "id") }
        val head = ui.card(body, "Notification centre")
        ui.muted(head, "${unread.size} unread")
        ui.button(head, "Mark all read", Ui.Style.OUTLINED) {
            val q = J.m("ids", unread, "all", 1)
            call("notifications.markNotificationsRead", q, { c -> c.notifications().markNotificationsRead(q) }) { r ->
                ui.toast(J.strOr(r, "Marked as read.", "message"))
                load()
            }
        }.isEnabled = unread.isNotEmpty()

        val list = ui.listCard(body)
        if (items.isEmpty() && loading) {
            ui.loading(list)
        } else if (items.isEmpty()) {
            ui.empty(list, "No notifications. Meet Hour's messages to you appear here.")
        }
        for (n in items) {
            val isUnread = isUnread(n)
            ui.listRow(
                list, null, J.strOr(n, "Notification", "title", "subject", "type"),
                J.str(n, "message", "body", "description") + "\n" + Format.formatWhen(J.str(n, "created_at", "date")),
                listOf(ui.badge(if (isUnread) "Unread" else "Read", if (isUnread) Ui.Kind.WARNING else Ui.Kind.MUTED)), null,
            )
        }

        val settings = ui.card(body, "Settings")
        val me = session.userDetails
        val switches = LinkedHashMap<String, MaterialSwitch>()
        for ((key, label) in SETTINGS) {
            switches[key] = ui.switchRow(settings, label, J.truthy(J.at(me, key)))
        }
        ui.button(settings, "Save settings", Ui.Style.FILLED) {
            val q = LinkedHashMap<String, Any?>()
            for ((key, s) in switches) {
                q[key] = if (s.isChecked) 1 else 0
            }
            call("notifications.saveNotificationSettings", q, { c -> c.notifications().saveNotificationSettings(q) }) { r ->
                ui.toast(J.strOr(r, "Settings saved.", "message"))
            }
        }
    }

    companion object {
        internal val SETTINGS = listOf(
            "email_notification" to "E-mail notifications",
            "participant_notify_email" to "E-mail me when participants join",
            "push_notification" to "Push notifications",
            "sms_notification" to "SMS notifications",
        )

        internal fun isUnread(n: JsonObject): Boolean =
            !J.truthy(J.at(n, "is_read")) && !J.truthy(J.at(n, "read_at")) && !J.truthy(J.at(n, "read"))
    }
}
