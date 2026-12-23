//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import SwiftUI

// MARK: - Contacts

struct ContactsView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var tab = 0
    @State private var search = ""
    @State private var contacts: [Item] = []
    @State private var page = 1
    @State private var totalPages = 1
    @State private var groups: [Item] = []
    @State private var selected: Set<String> = []
    @State private var editing: Item?
    @State private var confirm: Confirmation?
    @State private var newGroup = ""
    @State private var newGroupDescription = ""

    var body: some View {
        Page(icon: "person.2", title: "Contacts", subtitle: "People you can invite to meetings.",
             methods: ["contacts.listContacts", "contacts.searchContacts", "contacts.addContact", "contacts.editContact",
                       "contacts.deleteContact", "contacts.listGroups", "contacts.addGroup", "contacts.editGroup",
                       "contacts.deleteGroup", "contacts.listGroupContacts", "contacts.addContactsToGroup",
                       "contacts.removeContactsFromGroup", "contacts.importGroupContacts"],
             refresh: { await load(reset: true) }) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                Picker("View", selection: $tab) {
                    Text("Contacts").tag(0)
                    Text("Groups").tag(1)
                }
                .pickerStyle(.segmented)
                StatusArea(state: state)
                if tab == 0 { contactsList } else { groupsList }
            }
        }
        .confirmation($confirm)
        .sheet(item: $editing) { item in
            ContactForm(contact: item.id == "new" ? nil : item.json) {
                editing = nil
                Task { await load(reset: true) }
            }
        }
        .task(id: session.isConnected) { await load(reset: true) }
    }

    private var contactsList: some View {
        Card(padding: 0) {
            HStack {
                TextField("Search by name or e-mail", text: $search)
                    .textInputAutocapitalization(.never)
                    .submitLabel(.search)
                    .onSubmit { Task { await load(reset: true) } }
                    .padding(.horizontal, 12).frame(minHeight: 40)
                    .background(Brand.background).clipShape(RoundedRectangle(cornerRadius: 10))
                Button("Add") { editing = Item(id: "new", json: [:]) }.buttonStyle(SecondaryButtonStyle(compact: true))
            }
            .padding([.horizontal, .top], 16)
            if contacts.isEmpty && state.loading { LoadingRow() }
            if contacts.isEmpty && !state.loading {
                EmptyState(text: search.isEmpty ? "No contacts yet. Add people you invite often." : "No contact matches \"\(search)\".", icon: "person.crop.circle.badge.questionmark")
            }
            ForEach(contacts) { contact in
                HStack(spacing: 12) {
                    Button { toggle(contact.id) } label: {
                        Image(systemName: selected.contains(contact.id) ? "checkmark.square.fill" : "square").foregroundColor(Brand.primary)
                    }
                    .accessibilityLabel("Select \(J.personName(contact.json))")
                    VStack(alignment: .leading, spacing: 2) {
                        Text(J.personName(contact.json)).font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
                        Text([J.text(contact["email"], ""), J.text(contact["phone"], "")].filter { !$0.isEmpty }.joined(separator: " · "))
                            .font(.caption).foregroundColor(Brand.muted)
                    }
                    Spacer()
                    Menu {
                        Button("Edit") { editing = contact }
                        Button("Delete", role: .destructive) { delete(contact) }
                    } label: { Image(systemName: "ellipsis.circle").foregroundColor(Brand.primary) }
                    .accessibilityLabel("Actions for \(J.personName(contact.json))")
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 6)
                Divider()
            }
            if !selected.isEmpty && !groups.isEmpty {
                Menu("Add \(selected.count) selected to group") {
                    ForEach(groups) { group in
                        Button(J.text(group["name"])) { addSelected(to: group) }
                    }
                }
                .buttonStyle(.secondary)
                .padding(.horizontal, 16)
            }
            if search.isEmpty && page < totalPages {
                Button("Load more (page \(page + 1) of \(totalPages))") { page += 1; Task { await load() } }
                    .buttonStyle(.secondary).padding(.horizontal, 16)
            }
            Spacer().frame(height: 8)
        }
    }

    private var groupsList: some View {
        VStack(spacing: 16) {
            Card(title: "Groups", padding: 0) {
                if groups.isEmpty && !state.loading { EmptyState(text: "No groups yet. Groups let you invite several people at once.") }
                ForEach(groups) { group in
                    NavigationLink { GroupView(group: group.json) } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(J.text(group["name"])).font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
                                if let description = group["description"] as? String, !description.isEmpty {
                                    Text(description).font(.caption).foregroundColor(Brand.muted)
                                }
                            }
                            Spacer()
                            Text(J.text(J.first(group.json, ["contacts_count", "total_contacts"]), "")).font(.caption).foregroundColor(Brand.muted)
                            Image(systemName: "chevron.right").font(.caption).foregroundColor(Brand.placeholder)
                        }
                        .padding(.horizontal, 16).padding(.vertical, 8)
                    }
                    Divider()
                }
            }
            Card(title: "Add group") {
                LabeledField(label: "Name", text: $newGroup)
                LabeledField(label: "Description", text: $newGroupDescription)
                Button("Add group") { addGroup() }.buttonStyle(.primary).disabled(newGroup.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
    }

    private func toggle(_ id: String) {
        if selected.contains(id) { selected.remove(id) } else { selected.insert(id) }
    }

    private func load(reset: Bool = false) async {
        guard session.isConnected else { return }
        if reset { page = 1; contacts = []; selected = [] }
        await state.load {
            if search.trimmingCharacters(in: .whitespaces).isEmpty {
                let params: JSON = ["limit": 20, "page": page, "exclude_hosts": 0]
                let response = try await session.run("contacts.listContacts", params) { try await $0.contacts.listContacts(params) }
                contacts += J.items(J.list(response, ["contacts", "usercontacts"]))
                totalPages = J.int(response["total_pages"]) ?? 1
            } else {
                let params: JSON = ["search_string": search]
                let response = try await session.run("contacts.searchContacts", params) { try await $0.contacts.searchContacts(params) }
                contacts = J.items(J.list(response, ["usercontacts", "contacts"]))
            }
            let list = try await session.run("contacts.listGroups") { try await $0.contacts.listGroups() }
            groups = J.items(J.list(list, ["groups", "contact_groups"]))
        }
    }

    private func delete(_ contact: Item) {
        confirm = Confirmation(title: "Delete contact?", message: "Deletes \(J.personName(contact.json)). Meetings they're invited to keep them.", action: "Delete") {
            let params: JSON = ["contact_id": J.int(contact["id"]) ?? contact.id]
            await state.act("Contact deleted.") { try await session.run("contacts.deleteContact", params) { try await $0.contacts.deleteContact(params) } }
            await load(reset: true)
        }
    }

    private func addSelected(to group: Item) {
        let params: JSON = ["group_id": J.int(group["id"]) ?? group.id, "contact_id": selected.compactMap { Int($0) }]
        Task {
            await state.act("\(selected.count) contact(s) added to \(J.text(group["name"])).") {
                try await session.run("contacts.addContactsToGroup", params) { try await $0.contacts.addContactsToGroup(params) }
            }
            selected = []
        }
    }

    private func addGroup() {
        let params: JSON = ["name": newGroup.trimmingCharacters(in: .whitespaces), "description": newGroupDescription]
        Task {
            await state.act("Group added.") { try await session.run("contacts.addGroup", params) { try await $0.contacts.addGroup(params) } }
            newGroup = ""
            newGroupDescription = ""
            await load(reset: true)
        }
    }
}

/// Add or edit a contact.
struct ContactForm: View {
    let contact: JSON?
    let done: () -> Void
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var firstName = ""
    @State private var lastName = ""
    @State private var email = ""
    @State private var phone = ""

    var body: some View {
        NavigationView {
            Form {
                if let problem = state.problem { AlertBanner(problem) }
                TextField("First name", text: $firstName)
                TextField("Last name", text: $lastName)
                TextField("E-mail", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never)
                TextField("Phone", text: $phone).keyboardType(.phonePad)
            }
            .navigationTitle(contact == nil ? "Add contact" : "Edit contact")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: done) }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(firstName.isEmpty || email.isEmpty) }
            }
        }
        .onAppear {
            guard let contact else { return }
            firstName = J.text(J.first(contact, ["firstname", "first_name"]), "")
            lastName = J.text(J.first(contact, ["lastname", "last_name"]), "")
            email = J.text(contact["email"], "")
            phone = J.text(contact["phone"], "")
        }
    }

    private func save() async {
        var params: JSON = ["firstname": firstName, "lastname": lastName, "email": email, "phone": phone]
        await state.act("Saved.") {
            if let contact {
                params["contact_id"] = J.int(contact["id"]) ?? contact["id"] ?? ""
                try await session.run("contacts.editContact", params) { try await $0.contacts.editContact(params) }
            } else {
                params["is_show_portal"] = 1
                try await session.run("contacts.addContact", params) { try await $0.contacts.addContact(params) }
            }
        }
        if state.problem == nil { done() }
    }
}

/// One group: members, rename, remove members, CSV import, delete.
struct GroupView: View {
    let group: JSON
    @EnvironmentObject var session: AppSession
    @Environment(\.dismiss) private var dismiss
    @StateObject private var state = PageState()
    @State private var members: [Item] = []
    @State private var selected: Set<String> = []
    @State private var name = ""
    @State private var description = ""
    @State private var csv = ""
    @State private var confirm: Confirmation?

    private var groupId: Any { J.int(group["id"]) ?? group["id"] ?? "" }

    var body: some View {
        Page(icon: "person.3", title: J.text(group["name"], "Group"), subtitle: "Contacts in this group.",
             methods: ["contacts.listGroupContacts", "contacts.editGroup", "contacts.removeContactsFromGroup",
                       "contacts.importGroupContacts", "contacts.deleteGroup"], refresh: load) {
            StatusArea(state: state)
            Card(title: "Members", padding: 0) {
                if members.isEmpty && !state.loading { EmptyState(text: "No contacts in this group.") }
                ForEach(members) { member in
                    Button {
                        if selected.contains(member.id) { selected.remove(member.id) } else { selected.insert(member.id) }
                    } label: {
                        HStack {
                            Image(systemName: selected.contains(member.id) ? "checkmark.square.fill" : "square").foregroundColor(Brand.primary)
                            VStack(alignment: .leading) {
                                Text(J.personName(member.json)).font(.subheadline).foregroundColor(Brand.text)
                                Text(J.text(member["email"], "")).font(.caption).foregroundColor(Brand.muted)
                            }
                            Spacer()
                        }
                        .padding(.horizontal, 16).padding(.vertical, 6)
                    }
                    Divider()
                }
                if !selected.isEmpty {
                    Button("Remove \(selected.count) from the group") { removeSelected() }
                        .buttonStyle(SecondaryButtonStyle(tint: Brand.Tone.danger.foreground)).padding(16)
                }
            }
            Card(title: "Rename") {
                LabeledField(label: "Name", text: $name)
                LabeledField(label: "Description", text: $description)
                Button("Save") { rename() }.buttonStyle(.primary)
            }
            Card(title: "Import CSV into this group") {
                Text("One contact per line: first_name,last_name,email (a header row is fine).").font(.caption).foregroundColor(Brand.muted)
                TextEditor(text: $csv).font(.system(.footnote, design: .monospaced)).frame(minHeight: 100)
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(Brand.border))
                    .accessibilityLabel("CSV rows")
                Button("Import") { importCSV() }.buttonStyle(.primary).disabled(csv.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            Button("Delete group") {
                confirm = Confirmation(title: "Delete the group?", message: "Its contacts stay.", action: "Delete") {
                    let params: JSON = ["group_id": groupId]
                    do {
                        try await session.run("contacts.deleteGroup", params) { try await $0.contacts.deleteGroup(params) }
                        dismiss()
                    } catch { state.problem = Problem(error) }
                }
            }
            .buttonStyle(SecondaryButtonStyle(tint: Brand.Tone.danger.foreground))
        }
        .confirmation($confirm)
        .task { await load() }
        .onAppear {
            name = J.text(group["name"], "")
            description = J.text(group["description"], "")
        }
    }

    private func load() async {
        let params: JSON = ["group_id": groupId, "limit": 100, "page": 1]
        await state.load {
            let response = try await session.run("contacts.listGroupContacts", params) { try await $0.contacts.listGroupContacts(params) }
            members = J.items(J.list(response, ["contacts", "group_contacts"]), idKeys: ["contact_id", "id"])
        }
    }

    private func removeSelected() {
        let params: JSON = ["group_id": groupId, "contact_id": selected.compactMap { Int($0) }]
        Task {
            await state.act("Removed from the group.") {
                try await session.run("contacts.removeContactsFromGroup", params) { try await $0.contacts.removeContactsFromGroup(params) }
            }
            selected = []
            await load()
        }
    }

    private func rename() {
        let params: JSON = ["group_id": groupId, "name": name, "description": description]
        Task { await state.act("Group saved.") { try await session.run("contacts.editGroup", params) { try await $0.contacts.editGroup(params) } } }
    }

    private func importCSV() {
        let params: JSON = ["group_id": groupId, "contacts": parseCSV(csv)]
        Task {
            await state.act("Contacts imported.") {
                try await session.run("contacts.importGroupContacts", params) { try await $0.contacts.importGroupContacts(params) }
            }
            csv = ""
            await load()
        }
    }
}

/// Rows of "first,last,email" (or a header naming the columns) as objects.
func parseCSV(_ text: String) -> [JSON] {
    let lines = text.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    guard let firstLine = lines.first else { return [] }
    let head = firstLine.split(separator: ",", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces).lowercased() }
    let hasHeader = head.contains("email")
    let columns = (hasHeader ? head : ["first_name", "last_name", "email"]).map { ["firstname": "first_name", "lastname": "last_name"][$0] ?? $0 }
    return (hasHeader ? Array(lines.dropFirst()) : lines).map { line in
        let cells = line.split(separator: ",", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
        var row: JSON = [:]
        for (index, column) in columns.enumerated() { row[column] = index < cells.count ? cells[index] : "" }
        return row
    }
}

// MARK: - Hosts

struct HostsView: View {
    static let permissions = [
        ("create_contact", "Create contacts"), ("get_own_contacts", "See own contacts"), ("get_all_contacts", "See all contacts"),
        ("get_own_recordings", "See own recordings"), ("get_all_recordings", "See all recordings"),
        ("get_own_analytics", "See own analytics"), ("get_all_analytics", "See all analytics"),
        ("get_own_invoice", "See own invoices"), ("get_all_invoices", "See all invoices"),
        ("config_settings", "Conference settings"), ("ui_settings", "UI settings"), ("theme_settings", "Theme settings"),
        ("developer_settings", "Developer settings"),
    ]

    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var hosts: [Item] = []
    @State private var contacts: [Item] = []
    @State private var subscriptionId = ""
    @State private var contactId = ""
    @State private var confirm: Confirmation?

    var body: some View {
        Page(icon: "person.badge.key", title: "Hosts", subtitle: "Licensed hosts on your subscription and what they may do.",
             methods: ["hosts.listHosts", "hosts.addHost", "hosts.editHost", "hosts.deleteHost", "hosts.listHostPermissions",
                       "hosts.getHostPermissions", "hosts.saveHostPermissions", "contacts.listContacts", "subscriptions.mySubscription"],
             refresh: load) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                Card(title: "Hosts", padding: 0) {
                    if hosts.isEmpty && !state.loading { EmptyState(text: "No hosts yet. Hosts are contacts with a licence on your subscription.") }
                    ForEach(hosts) { host in
                        HStack {
                            VStack(alignment: .leading) {
                                Text(J.personName(host.json)).font(.subheadline.weight(.semibold))
                                Text(J.text(host["email"], "")).font(.caption).foregroundColor(Brand.muted)
                            }
                            Spacer()
                            NavigationLink("Permissions") { HostPermissionsView(hostId: host.id, name: J.personName(host.json)) }
                                .buttonStyle(.small)
                            Button("Remove") { remove(host) }.buttonStyle(.smallDanger)
                        }
                        .padding(.horizontal, 16).padding(.vertical, 8)
                        Divider()
                    }
                }
                Card(title: "Add host") {
                    Picker("Contact", selection: $contactId) {
                        Text("Choose a contact").tag("")
                        ForEach(contacts) { Text("\(J.personName($0.json)) (\(J.text($0["email"], "")))").tag($0.id) }
                    }
                    .pickerStyle(.menu)
            .menuRow("Contact")
                    LabeledField(label: "Subscription ID", text: $subscriptionId, keyboard: .numberPad)
                    Button("Add host") { add() }.buttonStyle(.primary).disabled(contactId.isEmpty || subscriptionId.isEmpty)
                }
            }
        }
        .confirmation($confirm)
        .task(id: session.isConnected) { await load() }
    }

    private func load() async {
        guard session.isConnected else { return }
        await state.load {
            let list = try await session.run("hosts.listHosts") { try await $0.hosts.listHosts() }
            hosts = J.items(J.list(list, ["hosts"]), idKeys: ["host_id", "id"])
            let params: JSON = ["limit": 100, "page": 1, "exclude_hosts": 1]
            if let response = try? await session.run("contacts.listContacts", params, { try await $0.contacts.listContacts(params) }) {
                contacts = J.items(J.list(response, ["contacts"]))
            }
            if subscriptionId.isEmpty, let mine = try? await session.run("subscriptions.mySubscription", [:], { try await $0.subscriptions.mySubscription() }) {
                subscriptionId = J.text(J.first(J.objectFrom(mine, ["subscription", "data"]), ["subscription_id", "id"]), "")
            }
        }
    }

    private func add() {
        let params: JSON = ["subscription_id": Int(subscriptionId) ?? subscriptionId, "usercontact_id": Int(contactId) ?? contactId]
        Task {
            await state.act("Host added.") { try await session.run("hosts.addHost", params) { try await $0.hosts.addHost(params) } }
            contactId = ""
            await load()
        }
    }

    private func remove(_ host: Item) {
        confirm = Confirmation(title: "Remove host?", message: "\(J.personName(host.json)) loses the licence; the contact stays.", action: "Remove") {
            let params: JSON = ["host_id": Int(host.id) ?? host.id]
            await state.act("Host removed.") { try await session.run("hosts.deleteHost", params) { try await $0.hosts.deleteHost(params) } }
            await load()
        }
    }
}

/// The permission checklist of one host.
struct HostPermissionsView: View {
    let hostId: String
    let name: String
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var granted: Set<String> = []

    var body: some View {
        Page(icon: "checklist", title: name, subtitle: "What this host may do.",
             methods: ["hosts.listHostPermissions", "hosts.getHostPermissions", "hosts.saveHostPermissions"]) {
            StatusArea(state: state)
            Card(title: "Permissions") {
                ForEach(HostsView.permissions, id: \.0) { key, label in
                    Toggle(label, isOn: Binding(get: { granted.contains(key) }, set: { if $0 { granted.insert(key) } else { granted.remove(key) } }))
                        .tint(Brand.primary)
                }
                Button("Save permissions") { save() }.buttonStyle(.primary)
            }
        }
        .task { await load() }
    }

    private func load() async {
        let params: JSON = ["host_id": Int(hostId) ?? hostId]
        await state.load {
            _ = try? await session.run("hosts.listHostPermissions") { try await $0.hosts.listHostPermissions() }
            let response = try await session.run("hosts.getHostPermissions", params) { try await $0.hosts.getHostPermissions(params) }
            let data = J.objectFrom(response, ["permissions", "host_permissions"])
            granted = Set(HostsView.permissions.map(\.0).filter { J.bool(data[$0]) })
        }
    }

    private func save() {
        var params: JSON = ["host_id": Int(hostId) ?? hostId]
        for (key, _) in HostsView.permissions { params[key] = granted.contains(key) ? 1 : 0 }
        Task { await state.act("Permissions saved.") { try await session.run("hosts.saveHostPermissions", params) { try await $0.hosts.saveHostPermissions(params) } } }
    }
}
