package go.meethour.io.sdktest.pages

import android.widget.LinearLayout
import com.google.android.material.checkbox.MaterialCheckBox
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui

/** Hosts: licensed hosts on the subscription, adding one from contacts, and each host's permissions. */
class HostsPage(activity: MainActivity) : Page(activity) {
    private val hosts = mutableListOf<JsonObject>()
    private val contacts = mutableListOf<JsonObject>()
    private var loading = false
    private var error: Throwable? = null

    override val title: String
        get() = "Hosts"

    override val subtitle: String
        get() = "Licensed hosts on your subscription and what they may do."

    override val icon: Int
        get() = R.drawable.ic_person

    override val sdkMethods: List<String>
        get() = listOf(
            "hosts.listHosts", "hosts.addHost", "hosts.editHost", "hosts.deleteHost", "hosts.listHostPermissions",
            "hosts.getHostPermissions", "hosts.saveHostPermissions", "contacts.listContacts",
        )

    override fun load() {
        loading = true
        error = null
        render()
        call("hosts.listHosts", J.m(), { c -> c.hosts().listHosts() }, { res ->
            hosts.clear()
            hosts.addAll(J.list(res, "hosts"))
            loading = false
            render()
        }, { e ->
            loading = false
            error = e
            render()
        })
        val cq = J.m("limit", 100, "page", 1, "exclude_hosts", 1)
        call("contacts.listContacts", cq, { c -> c.contacts().listContacts(cq) }, { res ->
            contacts.clear()
            contacts.addAll(J.list(res, "contacts"))
            render()
        }, { })
    }

    private fun subscriptionId(): String =
        J.str(session.userDetails, "subscription_id", "current_subscription_id", "subscription.subscription_id", "subscription.id")

    override fun build(body: LinearLayout) {
        error?.let { errorAlert(body, it) }
        val list = ui.listCard(body)
        if (hosts.isEmpty() && loading) {
            ui.loading(list)
        } else if (hosts.isEmpty()) {
            ui.empty(list, "No hosts yet. Add a contact as a host to give them a licence.")
        }
        for (h in hosts) {
            val name = J.str(h, "name", "contact.name", "firstname", "first_name")
            val email = J.str(h, "email", "contact.email")
            val menu = ui.menuButton(
                "Host actions",
                "Permissions" to { permissions(h) },
                "Change contact" to { chooseContact("Change contact") { contact -> edit(h, contact) } },
                "!Remove" to { remove(h) },
            )
            val shown = name.ifEmpty { email }
            val row = ui.listRow(
                list, ui.avatar(Format.initials(shown)), shown, email,
                listOf(ui.badge(J.strOr(h, "Active", "status"), Ui.Kind.SUCCESS)), listOf(menu),
            )
            row.setOnClickListener { permissions(h) }
        }
        val add = ui.card(body, "Add host from contacts")
        ui.muted(
            add,
            if (contacts.isEmpty()) {
                "Add contacts first: a host is a contact with a licence."
            } else {
                "Each host uses one licence of your subscription" + if (subscriptionId().isEmpty()) "." else " (" + subscriptionId() + ")."
            },
        )
        ui.button(add, "Add host", Ui.Style.FILLED) { chooseContact("Add host", ::addHost) }.isEnabled = contacts.isNotEmpty()
    }

    private fun chooseContact(title: String, onPick: (JsonObject) -> Unit) {
        if (contacts.isEmpty()) {
            ui.toast("No contacts to choose from.")
            return
        }
        val labels = contacts.map { J.str(it, "email") }.toTypedArray()
        MaterialAlertDialogBuilder(activity).setTitle(title)
            .setItems(labels) { _, which -> onPick(contacts[which]) }
            .setNegativeButton("Cancel", null).show()
    }

    private fun addHost(contact: JsonObject) {
        val q = J.m("usercontact_id", J.integer(contact, 0, "id"), "subscription_id", subscriptionId())
        call("hosts.addHost", q, { c -> c.hosts().addHost(q) }, { r ->
            ui.toast(J.strOr(r, "Host added.", "message"))
            load()
        })
    }

    private fun edit(host: JsonObject, contact: JsonObject) {
        val q = J.m("host_id", J.integer(host, 0, "id", "host_id"), "usercontact_id", J.integer(contact, 0, "id"))
        call("hosts.editHost", q, { c -> c.hosts().editHost(q) }, { r ->
            ui.toast(J.strOr(r, "Host saved.", "message"))
            load()
        })
    }

    private fun remove(host: JsonObject) {
        ui.confirm("Remove this host?", "Their licence is freed.", "Remove", true) {
            val q = J.m("host_id", J.integer(host, 0, "id", "host_id"))
            call("hosts.deleteHost", q, { c -> c.hosts().deleteHost(q) }, {
                ui.toast("Host removed.")
                load()
            })
        }
    }

    /** The permissions checklist: listHostPermissions for the labels, getHostPermissions for the values. */
    private fun permissions(host: JsonObject) {
        val hostId = J.integer(host, 0, "id", "host_id")
        call("hosts.listHostPermissions", J.m(), { c -> c.hosts().listHostPermissions() }, {
            val q = J.m("host_id", hostId)
            call("hosts.getHostPermissions", q, { c -> c.hosts().getHostPermissions(q) }, { res ->
                val current = J.obj(res, "permissions", "host_permissions", "data.permissions", "data")
                val form = ui.column()
                val boxes = LinkedHashMap<String, MaterialCheckBox>()
                for (k in PERMISSIONS) {
                    boxes[k] = ui.checkbox(form, Format.humanize(k), J.truthy(current.get(k)))
                }
                ui.formDialog("Permissions: " + J.str(host, "email", "name"), form, "Save") {
                    val save = J.m("host_id", hostId)
                    for ((key, box) in boxes) {
                        save[key] = if (box.isChecked) 1 else 0
                    }
                    call("hosts.saveHostPermissions", save, { c -> c.hosts().saveHostPermissions(save) }, { r ->
                        ui.toast(J.strOr(r, "Permissions saved.", "message"))
                    })
                    true
                }
            })
        })
    }

    private companion object {
        val PERMISSIONS = listOf(
            "create_contact", "get_all_contacts", "get_own_contacts", "get_all_recordings",
            "get_own_recordings", "get_all_analytics", "get_own_analytics", "get_all_invoices", "get_own_invoice", "ui_settings",
            "theme_settings", "config_settings", "developer_settings",
        )
    }
}
