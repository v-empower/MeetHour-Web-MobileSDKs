package go.meethour.io.sdktest.pages

import android.text.InputType
import android.view.inputmethod.EditorInfo
import android.widget.LinearLayout
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.gson.JsonObject
import go.meethour.io.sdktest.MainActivity
import go.meethour.io.sdktest.R
import go.meethour.io.sdktest.core.Format
import go.meethour.io.sdktest.core.Forms
import go.meethour.io.sdktest.core.J
import go.meethour.io.sdktest.ui.Page
import go.meethour.io.sdktest.ui.Ui
import java.io.IOException

/** Contacts: contacts and groups, search, add / edit, bulk add to a group, CSV import into a group. */
class ContactsPage(activity: MainActivity) : Page(activity) {
    private var tab = 0
    private var search = ""
    private val contacts = mutableListOf<JsonObject>()
    private val groups = mutableListOf<JsonObject>()
    private val selected = linkedSetOf<Int>()
    private var page = 1
    private var totalPages = 1
    private var loading = false
    private var error: Throwable? = null
    private var openGroup: JsonObject? = null
    private val members = mutableListOf<JsonObject>()

    override val title: String
        get() = "Contacts"

    override val subtitle: String
        get() = "People you can invite to meetings."

    override val icon: Int
        get() = R.drawable.ic_people

    override val sdkMethods: List<String>
        get() = listOf(
            "contacts.listContacts", "contacts.searchContacts", "contacts.addContact", "contacts.editContact",
            "contacts.deleteContact", "contacts.listGroups", "contacts.addGroup", "contacts.editGroup", "contacts.deleteGroup",
            "contacts.listGroupContacts", "contacts.addContactsToGroup", "contacts.removeContactsFromGroup",
            "contacts.importGroupContacts",
        )

    override fun load() {
        loadContacts(true)
        loadGroups()
    }

    private fun loadContacts(reset: Boolean) {
        if (reset) {
            page = 1
            contacts.clear()
        }
        loading = true
        error = null
        render()
        if (search.isNotEmpty()) {
            val q = J.m("search_string", search)
            call("contacts.searchContacts", q, { c -> c.contacts().searchContacts(q) }, { res ->
                contacts.addAll(J.list(res, "usercontacts", "contacts"))
                totalPages = 1
                loading = false
                render()
            }, ::failed)
            return
        }
        val q = J.m("limit", PAGE_SIZE, "page", page)
        call("contacts.listContacts", q, { c -> c.contacts().listContacts(q) }, { res ->
            contacts.addAll(J.list(res, "contacts"))
            totalPages = J.integer(res, 1, "total_pages", "data.total_pages", "last_page")
            loading = false
            render()
        }, ::failed)
    }

    private fun failed(e: Throwable) {
        loading = false
        error = e
        render()
    }

    private fun loadGroups() {
        call("contacts.listGroups", J.m(), { c -> c.contacts().listGroups() }, { res ->
            groups.clear()
            groups.addAll(J.list(res, "groups", "contact_groups"))
            render()
        }, { e ->
            // The Groups tab shows the error when opened.
            error = e
            render()
        })
    }

    private fun loadMembers() {
        val q = J.m("group_id", groupId(openGroup), "limit", 50, "page", 1)
        call("contacts.listGroupContacts", q, { c -> c.contacts().listGroupContacts(q) }, { res ->
            members.clear()
            members.addAll(J.list(res, "contacts", "group_contacts", "members"))
            render()
        })
    }

    override fun build(body: LinearLayout) {
        ui.tabs(body, listOf("Contacts", "Groups"), tab) { i ->
            tab = i
            openGroup = null
            render()
        }
        error?.let { errorAlert(body, it) }
        val group = openGroup
        when {
            tab == 0 -> buildContacts(body)
            group != null -> buildGroup(body, group)
            else -> buildGroups(body)
        }
    }

    private fun buildContacts(body: LinearLayout) {
        val tools = ui.card(body, null)
        val q = ui.field(tools, "Search by name or e-mail", search, InputType.TYPE_CLASS_TEXT)
        q.imeOptions = EditorInfo.IME_ACTION_SEARCH
        q.setOnEditorActionListener { _, _, _ ->
            search = Ui.value(q)
            loadContacts(true)
            true
        }
        val b = ui.flow(tools)
        ui.button(b, "Search", Ui.Style.OUTLINED) {
            search = Ui.value(q)
            loadContacts(true)
        }
        ui.button(b, "Add contact", Ui.Style.FILLED) { contactDialog(null) }
        if (selected.isNotEmpty()) {
            ui.button(b, "Add " + selected.size + " to a group", Ui.Style.OUTLINED) { addSelectedToGroup() }
        }

        val list = ui.listCard(body)
        if (contacts.isEmpty() && loading) {
            ui.loading(list)
        } else if (contacts.isEmpty()) {
            ui.empty(list, if (search.isEmpty()) "No contacts yet. Add a contact to invite people to meetings." else "No contacts match.")
        }
        for (c in contacts) {
            val id = J.integer(c, 0, "id")
            val check = ui.checkbox(null, "", id in selected)
            check.contentDescription = "Select " + J.str(c, "email")
            check.setOnCheckedChangeListener { _, on ->
                if (on) selected.add(id) else selected.remove(id)
                render()
            }
            val name = fullName(c)
            val menu = ui.menuButton("Contact actions", "Edit" to { contactDialog(c) }, "!Delete" to { deleteContact(c) })
            val row = ui.listRow(
                list, check, name.ifEmpty { J.str(c, "email") },
                J.str(c, "email") + if (J.str(c, "phone").isEmpty()) "" else " · " + J.str(c, "phone"), null, listOf(menu),
            )
            row.setOnClickListener { contactDialog(c) }
        }
        if (page < totalPages) {
            ui.button(list, if (loading) "Loading…" else "Load more", Ui.Style.OUTLINED) {
                page++
                loadContacts(false)
            }.isEnabled = !loading
        }
    }

    private fun contactDialog(c: JsonObject?) {
        val form = ui.column()
        val first = ui.field(form, "First name", J.str(c, "firstname", "first_name"))
        val last = ui.field(form, "Last name", J.str(c, "lastname", "last_name"))
        val email = ui.field(form, "E-mail", J.str(c, "email"), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val phone = ui.field(form, "Phone", J.str(c, "phone"), InputType.TYPE_CLASS_PHONE)
        ui.formDialog(if (c == null) "Add contact" else "Edit contact", form, if (c == null) "Add" else "Save") {
            if (Ui.value(first).isEmpty() || Ui.value(email).isEmpty()) {
                ui.toast("First name and e-mail are required.")
                return@formDialog false
            }
            val q = J.m("firstname", Ui.value(first), "lastname", Ui.value(last), "email", Ui.value(email), "phone", Ui.value(phone))
            if (c == null) {
                call("contacts.addContact", q, { x -> x.contacts().addContact(q) }, { r ->
                    ui.toast(J.strOr(r, "Contact added.", "message"))
                    loadContacts(true)
                })
            } else {
                q["contact_id"] = J.integer(c, 0, "id")
                call("contacts.editContact", q, { x -> x.contacts().editContact(q) }, { r ->
                    ui.toast(J.strOr(r, "Contact saved.", "message"))
                    loadContacts(true)
                })
            }
            true
        }
    }

    private fun deleteContact(c: JsonObject) {
        ui.confirm("Delete this contact?", "Removes " + J.str(c, "email") + " from your contacts.", "Delete", true) {
            val q = J.m("contact_id", J.integer(c, 0, "id"))
            call("contacts.deleteContact", q, { x -> x.contacts().deleteContact(q) }, {
                ui.toast("Contact deleted.")
                selected.remove(J.integer(c, 0, "id"))
                loadContacts(true)
            })
        }
    }

    private fun addSelectedToGroup() {
        if (groups.isEmpty()) {
            ui.toast("Add a group on the Groups tab first.")
            return
        }
        val names = groups.map { J.str(it, "name") }.toTypedArray()
        MaterialAlertDialogBuilder(activity)
            .setTitle("Add " + selected.size + " contacts to")
            .setItems(names) { _, which ->
                val g = groups[which]
                val q = J.m("group_id", groupId(g), "contact_id", ArrayList(selected))
                call("contacts.addContactsToGroup", q, { x -> x.contacts().addContactsToGroup(q) }, { r ->
                    ui.toast(J.strOr(r, "Added to " + J.str(g, "name") + ".", "message"))
                    selected.clear()
                    render()
                })
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun buildGroups(body: LinearLayout) {
        val list = ui.listCard(body)
        if (groups.isEmpty()) {
            ui.empty(list, "No groups yet. Groups let you invite several contacts at once.")
        }
        for (g in groups) {
            val count = J.str(g, "contacts_count", "total_contacts")
            val description = J.str(g, "description")
            val menu = ui.menuButton(
                "Group actions",
                "Members" to { openGroup(g) },
                "Edit" to { groupDialog(g) },
                "!Delete" to { deleteGroup(g) },
            )
            val row = ui.listRow(
                list, ui.avatar(Format.initials(J.str(g, "name"))), J.str(g, "name"),
                description + if (count.isEmpty()) "" else (if (description.isEmpty()) "" else " · ") + count + " contacts",
                null, listOf(menu),
            )
            row.setOnClickListener { openGroup(g) }
        }
        ui.button(body, "Add group", Ui.Style.FILLED) { groupDialog(null) }
    }

    private fun openGroup(g: JsonObject) {
        openGroup = g
        members.clear()
        render()
        loadMembers()
    }

    private fun buildGroup(body: LinearLayout, group: JsonObject) {
        val card = ui.card(body, "Group: " + J.str(group, "name"))
        ui.muted(card, J.str(group, "description"))
        val b = ui.flow(card)
        ui.button(b, "Back to groups", Ui.Style.OUTLINED) {
            openGroup = null
            render()
        }
        ui.button(b, "Import CSV", Ui.Style.FILLED) { importCsv() }
        ui.button(b, "Edit", Ui.Style.OUTLINED) { groupDialog(group) }
        ui.muted(
            card,
            "CSV: the first row is the header (email, firstname, lastname, phone). Add contacts to the group from the " +
                "Contacts tab by selecting them.",
        ).setPadding(0, ui.dp(8), 0, 0)
        val list = ui.listCard(body)
        if (members.isEmpty()) {
            ui.empty(list, "No members yet.")
        }
        for (c in members) {
            val name = fullName(c).ifEmpty { J.str(c, "email") }
            val remove = ui.menuButton("Member actions", "!Remove from group" to { removeMember(c) })
            ui.listRow(list, ui.avatar(Format.initials(name)), name, J.str(c, "email"), null, listOf(remove))
        }
    }

    private fun importCsv() {
        val g = openGroup
        activity.pickFile(arrayOf("text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel")) { uri ->
            val rows = try {
                Forms.parseCsv(activity.readBytes(uri).toString(Charsets.UTF_8))
            } catch (e: IOException) {
                ui.toast(e.message.orEmpty())
                return@pickFile
            }
            if (rows.isEmpty()) {
                ui.toast("The CSV needs a header row and at least one contact.")
                return@pickFile
            }
            val q = J.m("group_id", groupId(g), "contacts", rows)
            call("contacts.importGroupContacts", q, { x -> x.contacts().importGroupContacts(q) }, { r ->
                val added = J.str(r, "data.added", "added")
                ui.toast(
                    if (added.isEmpty()) {
                        rows.size.toString() + " rows sent. " + J.str(r, "message")
                    } else {
                        "Added " + added + ", created " + J.strOr(r, "0", "data.created", "created") + ", skipped " +
                            J.strOr(r, "0", "data.skipped", "skipped") + "."
                    },
                )
                loadMembers()
            })
        }
    }

    private fun removeMember(c: JsonObject) {
        val group = openGroup
        ui.confirm(
            "Remove from group?", "Removes " + J.str(c, "email") + " from " + J.str(group, "name") + ". The contact stays.", "Remove", true,
        ) {
            val q = J.m("group_id", groupId(group), "contact_id", listOf(J.integer(c, 0, "id", "contact_id")))
            call("contacts.removeContactsFromGroup", q, { x -> x.contacts().removeContactsFromGroup(q) }, {
                ui.toast("Removed.")
                loadMembers()
            })
        }
    }

    private fun groupDialog(g: JsonObject?) {
        val form = ui.column()
        val name = ui.field(form, "Group name", J.str(g, "name"))
        val description = ui.field(form, "Description", J.str(g, "description"))
        ui.formDialog(if (g == null) "Add group" else "Edit group", form, if (g == null) "Add" else "Save") {
            if (Ui.value(name).isEmpty()) {
                ui.toast("Enter a group name.")
                return@formDialog false
            }
            val q = J.m("name", Ui.value(name), "description", Ui.value(description))
            if (g == null) {
                call("contacts.addGroup", q, { x -> x.contacts().addGroup(q) }, {
                    ui.toast("Group added.")
                    loadGroups()
                })
            } else {
                q["group_id"] = groupId(g)
                call("contacts.editGroup", q, { x -> x.contacts().editGroup(q) }, {
                    ui.toast("Group saved.")
                    g.addProperty("name", Ui.value(name))
                    g.addProperty("description", Ui.value(description))
                    loadGroups()
                })
            }
            true
        }
    }

    private fun deleteGroup(g: JsonObject) {
        ui.confirm("Delete this group?", "Deletes " + J.str(g, "name") + ". Its contacts stay.", "Delete", true) {
            val q = J.m("group_id", groupId(g))
            call("contacts.deleteGroup", q, { x -> x.contacts().deleteGroup(q) }, {
                ui.toast("Group deleted.")
                loadGroups()
            })
        }
    }

    private companion object {
        const val PAGE_SIZE = 20

        fun groupId(g: JsonObject?): Int = J.integer(g, 0, "id", "group_id")

        fun fullName(c: JsonObject): String = (J.str(c, "firstname", "first_name") + " " + J.str(c, "lastname", "last_name")).trim()
    }
}
