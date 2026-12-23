package go.meethour.io.sdktest.pages

import android.text.InputType
import android.widget.LinearLayout
import com.google.gson.JsonObject
import go.meethour.io.javasdk.MeetHourClient
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/**
 * Subscription: the plan, its features, your subscriptions, and billing actions. Every action changes the real
 * subscription, so each one is behind a confirm dialog that says what happens.
 */
class SubscriptionPage(activity: MainActivity) : Page(activity) {
    private var mine: JsonObject? = null
    private var features: JsonObject? = null
    private val subscriptions = mutableListOf<JsonObject>()
    private var refund: JsonObject? = null
    private var error: Throwable? = null
    private var loading = false

    override val title: String
        get() = "Subscription"

    override val subtitle: String
        get() = "Your plan, licences and billing."

    override val icon: Int
        get() = R.drawable.ic_credit_card

    override val sdkMethods: List<String>
        get() = listOf(
            "subscriptions.mySubscription", "account.getCurrentSubscriptionFeatures", "subscriptions.listUserSubscriptions",
            "subscriptions.refundPreview", "subscriptions.updateLicenceQuantity", "subscriptions.pauseSubscription",
            "subscriptions.resumeSubscription", "subscriptions.cancelSubscription", "subscriptions.cancelScheduledChange",
            "subscriptions.switchSubscription",
        )

    override fun load() {
        loading = true
        error = null
        render()
        call("subscriptions.mySubscription", J.m(), { c -> c.subscriptions().mySubscription() }, { r ->
            mine = r
            loading = false
            render()
        }, { e ->
            error = e
            loading = false
            render()
        })
        call("account.getCurrentSubscriptionFeatures", J.m(), { c -> c.account().getCurrentSubscriptionFeatures() }, { r ->
            features = r
            render()
        }, { })
        call("subscriptions.listUserSubscriptions", J.m(), { c -> c.subscriptions().listUserSubscriptions() }, { r ->
            subscriptions.clear()
            subscriptions.addAll(J.list(r, "subscriptions", "user_subscriptions"))
            render()
        }, { })
    }

    private fun plan(): JsonObject = J.obj(mine, "data.subscription", "subscription", "data")

    override fun build(body: LinearLayout) {
        error?.let { errorAlert(body, it) }
        if (loading && mine == null) {
            ui.loading(body)
        }
        val plan = plan()
        ui.stats(
            body,
            "Plan" to J.str(plan, "plan_name", "subscription_name", "name", "plan", "plan.name"),
            "Licences" to J.str(plan, "quantity", "licence_quantity", "licenses", "total_licenses", "qty"),
            "Status" to Format.humanize(J.str(plan, "status", "subscription_status")),
        )
        val card = ui.card(body, "Plan")
        kvFrom(card, plan)

        val feat = ui.card(body, "Features")
        val fo = J.obj(features, "data.features", "features", "data")
        var n = 0
        for ((key, value) in fo.entrySet()) {
            if (value.isJsonPrimitive && n++ < 30) {
                val v = value.asString
                ui.kv(
                    feat, Format.humanize(key),
                    if (value.asJsonPrimitive.isBoolean || v.matches(Regex("[01]"))) (if (J.truthy(value)) "Yes" else "No") else v,
                )
            }
        }
        if (n == 0) {
            for (f in J.list(features, "features")) {
                ui.kv(feat, J.str(f, "name", "feature", "value"), J.str(f, "value", "enabled", "status"))
                n++
            }
        }
        if (n == 0) {
            ui.muted(feat, if (features == null) "Loading…" else "No features listed.")
        }

        ui.label(body, "YOUR SUBSCRIPTIONS").setPadding(ui.dp(4), 0, 0, ui.dp(6))
        val list = ui.listCard(body)
        if (subscriptions.isEmpty()) {
            ui.empty(list, "No other subscriptions.")
        }
        for (s in subscriptions) {
            val id = J.str(s, "subscription_id", "id")
            ui.listRow(
                list, null, J.strOr(s, id, "plan_name", "subscription_name", "name"), "Subscription $id",
                listOf(ui.badge(Format.humanize(J.strOr(s, "—", "status")), Ui.Kind.PRIMARY)),
                listOf(
                    ui.menuButton(
                        "Subscription actions",
                        "Switch to this" to {
                            ui.confirm(
                                "Switch subscription?", "Your active subscription becomes $id. New meetings use its licences.",
                                "Switch", false,
                            ) { act("subscriptions.switchSubscription", J.m("subscription_id", id)) }
                        },
                    )
                ),
            )
        }

        val actions = ui.card(body, "Billing actions")
        ui.alert(actions, "These change your real subscription and billing.", Ui.Kind.WARNING)
        val qty = ui.field(actions, "Licences", J.strOr(plan, "1", "quantity", "licence_quantity", "qty"), InputType.TYPE_CLASS_NUMBER)
        ui.button(actions, "Update licences", Ui.Style.OUTLINED) {
            val q = parse(Ui.value(qty))
            ui.confirm("Change the number of licences?", "You'll have $q licences. Your next invoice changes.", "Update", false) {
                act("subscriptions.updateLicenceQuantity", J.m("qty", q))
            }
        }
        val months = ui.dropdown(actions, "Pause for", "1", "1" to "1 month", "2" to "2 months", "3" to "3 months")
        ui.button(actions, "Pause subscription", Ui.Style.OUTLINED) {
            ui.confirm(
                "Pause your subscription?", "Paid features stop for " + months.value + " month(s), until it resumes.", "Pause", true,
            ) { act("subscriptions.pauseSubscription", J.m("months", parse(months.value))) }
        }
        val whenCancel = ui.dropdown(
            actions, "Cancel", "end_of_term", "end_of_term" to "At the end of the term", "immediately" to "Immediately",
        )
        ui.button(actions, "Cancel subscription", Ui.Style.DANGER) {
            ui.confirm(
                "Cancel your subscription?",
                if (whenCancel.value == "immediately") "Paid features end now." else "Paid features end at the end of the term.",
                "Cancel subscription", true,
            ) { act("subscriptions.cancelSubscription", J.m("cancel_type", whenCancel.value)) }
        }
        val more = ui.flow(actions)
        ui.button(more, "Preview refund", Ui.Style.OUTLINED) {
            call("subscriptions.refundPreview", J.m(), { c -> c.subscriptions().refundPreview() }) { r ->
                refund = J.obj(r, "data")
                render()
            }
        }
        ui.button(more, "Resume", Ui.Style.OUTLINED) {
            ui.confirm("Resume your subscription?", "Billing restarts.", "Resume", false) {
                act("subscriptions.resumeSubscription", J.m())
            }
        }
        ui.button(more, "Cancel scheduled change", Ui.Style.OUTLINED) {
            ui.confirm(
                "Cancel the scheduled change?", "The plan change waiting for the next term is dropped.", "Cancel change", false,
            ) { act("subscriptions.cancelScheduledChange", J.m()) }
        }
        refund?.let {
            ui.label(actions, "Refund preview")
            kvFrom(actions, it)
        }
    }

    private fun act(method: String, q: MutableMap<String, Any?>) {
        val sdk: (MeetHourClient) -> JsonObject = { c ->
            when (method) {
                "subscriptions.updateLicenceQuantity" -> c.subscriptions().updateLicenceQuantity(q)
                "subscriptions.pauseSubscription" -> c.subscriptions().pauseSubscription(q)
                "subscriptions.resumeSubscription" -> c.subscriptions().resumeSubscription()
                "subscriptions.cancelSubscription" -> c.subscriptions().cancelSubscription(q)
                "subscriptions.cancelScheduledChange" -> c.subscriptions().cancelScheduledChange()
                else -> c.subscriptions().switchSubscription(q)
            }
        }
        call(method, q, sdk) { r ->
            ui.toast(J.strOr(r, "Done.", "message"))
            load()
        }
    }

    private fun kvFrom(card: LinearLayout, o: JsonObject) {
        var n = 0
        for ((key, value) in o.entrySet()) {
            if (n >= 16) {
                break
            }
            if (value.isJsonPrimitive) {
                ui.kv(card, Format.humanize(key), value.asString)
                n++
            }
        }
        if (n == 0) {
            ui.muted(card, if (mine == null) "Loading…" else "No data.")
        }
    }

    private companion object {
        fun parse(s: String): Int = (s.trim().toIntOrNull() ?: 1).coerceAtLeast(1)
    }
}
