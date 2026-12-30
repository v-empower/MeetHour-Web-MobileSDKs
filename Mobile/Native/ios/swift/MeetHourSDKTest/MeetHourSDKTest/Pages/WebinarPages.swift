//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import MeetHourAPI
import SwiftUI
import UniformTypeIdentifiers

let webinarRoles = ["moderator", "panelist", "presenter", "participant", "visitor"]

func roomOf(_ webinar: JSON) -> String {
    J.text(J.first(webinar, ["room", "meeting_id"]) ?? J.object(webinar["schedule"])["room"], "")
}

// MARK: - List

struct WebinarsView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var webinars: [Item] = []
    @State private var scheduling = false

    var body: some View {
        Page(icon: "person.3.sequence", title: "Webinars", subtitle: "Webinars with registration, panelists and an audience.",
             methods: ["webinars.listWebinars", "webinars.scheduleWebinar"], refresh: load) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                Button("Schedule a webinar") { scheduling = true }.buttonStyle(.primary)
                Card(padding: 0) {
                    if webinars.isEmpty && state.loading { LoadingRow() }
                    if webinars.isEmpty && !state.loading && state.problem == nil { EmptyState(text: "No webinars yet.", icon: "person.3.sequence") }
                    ForEach(webinars) { webinar in
                        NavigationLink { WebinarDetailsView(room: roomOf(webinar.json), title: J.text(J.first(webinar.json, ["topic", "title"]), roomOf(webinar.json))) } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(J.text(J.first(webinar.json, ["topic", "title"]), roomOf(webinar.json))).font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
                                    Text("\(roomOf(webinar.json)) · \(Dates.when(J.first(webinar.json, ["startAt", "start_time"])))").font(.caption).foregroundColor(Brand.muted)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(.caption).foregroundColor(Brand.placeholder)
                            }
                            .padding(.horizontal, 16).padding(.vertical, 10)
                        }
                        Divider()
                    }
                }
            }
        }
        .sheet(isPresented: $scheduling) {
            ScheduleWebinarSheet { scheduling = false; Task { await load() } }
        }
        .task(id: session.isConnected) { await load() }
    }

    private func load() async {
        guard session.isConnected else { return }
        await state.load {
            let response = try await session.run("webinars.listWebinars") { try await $0.webinars.listWebinars() }
            webinars = J.items(J.list(response, ["schedules", "webinars", "meetings", "items"]).map { item in
                // The list nests the meeting under `schedule`; flatten it so rows read topic and startAt.
                var flat = J.object(item["schedule"])
                item.forEach { flat[$0.key] = $0.value }
                return flat
            }, idKeys: ["room", "meeting_id", "id"])
        }
    }
}

struct ScheduleWebinarSheet: View {
    let done: () -> Void
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var title = ""
    @State private var start = Calendar.current.date(byAdding: .hour, value: 1, to: Date())!
    @State private var minutes = 60
    @State private var timezone = TimeZone.current.identifier
    @State private var visitors = true
    @State private var registration = "none"
    @State private var externalURL = ""
    @State private var capacity = ""
    @State private var notify = false
    @State private var saving = false

    var body: some View {
        NavigationView {
            Form {
                if let problem = state.problem { AlertBanner(problem) }
                TextField("Title", text: $title)
                DatePicker("Starts", selection: $start)
                Stepper("Length: \(Dates.duration(minutes))", value: $minutes, in: 15...600, step: 15)
                TextField("Time zone", text: $timezone).textInputAutocapitalization(.never)
                Toggle("Audience joins as visitors", isOn: $visitors).tint(Brand.primary)
                Picker("Registration", selection: $registration) {
                    Text("None").tag("none")
                    Text("Meet Hour page").tag("page")
                    Text("External").tag("external")
                }
                if registration == "external" { TextField("External URL", text: $externalURL).keyboardType(.URL).textInputAutocapitalization(.never) }
                if registration != "none" { TextField("Capacity (optional)", text: $capacity).keyboardType(.numberPad) }
                Toggle("Notify people", isOn: $notify).tint(Brand.primary)
                Text("E-mail everyone with a role their link.").font(.caption).foregroundColor(Brand.muted)
            }
            .navigationTitle("Schedule a webinar")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: done) }
                ToolbarItem(placement: .confirmationAction) {
                    Button(saving ? "Saving…" : "Schedule") { Task { await save() } }.disabled(saving || title.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        var reg: JSON = ["mode": registration]
        if registration == "external" { reg["external_url"] = externalURL.trimmingCharacters(in: .whitespaces) }
        if registration != "none", let cap = Int(capacity) { reg["capacity"] = cap }
        let end = start.addingTimeInterval(Double(minutes) * 60)
        let params: JSON = [
            "topic": title.trimmingCharacters(in: .whitespaces),
            "startAt": Dates.format(start, "yyyy-MM-dd HH:mm"),
            "endAt": Dates.format(end, "yyyy-MM-dd HH:mm"),
            "timezone": timezone,
            "setup": ["visitors": visitors],
            "people": [["name": "Audience link", "role": "visitor"]],
            "registration": reg,
            "notify": notify,
        ]
        await state.act("Webinar scheduled.") { try await session.run("webinars.scheduleWebinar", params) { try await $0.webinars.scheduleWebinar(params) } }
        if state.problem == nil { done() }
    }
}

// MARK: - Details

struct WebinarDetailsView: View {
    enum Tab: String, CaseIterable { case overview = "Overview", registration = "Registration", registrants = "Registrants", payments = "Payments", people = "People" }

    let room: String
    let title: String
    @State private var tab: Tab = .overview

    var body: some View {
        Page(icon: "person.3.sequence", title: title, subtitle: "Webinar \(room).", methods: methods) {
            PillTabs(tabs: Tab.allCases, selection: $tab) { $0.rawValue }
            switch tab {
            case .overview: WebinarOverview(room: room)
            case .registration: WebinarRegistration(room: room)
            case .registrants: WebinarRegistrants(room: room)
            case .payments: WebinarPayments(room: room)
            case .people: WebinarPeople(room: room)
            }
        }
        .navigationTitle("Webinar")
    }

    private var methods: [String] {
        switch tab {
        case .overview: return ["webinars.viewWebinar", "webinars.webinarToken", "webinars.deleteWebinar"]
        case .registration: return ["webinars.viewRegistration", "webinars.updateRegistration", "webinars.uploadRegistrationMedia"]
        case .registrants: return ["webinars.listRegistrants", "webinars.viewRegistrant", "webinars.createRegistrant", "webinars.resendRegistrantEmail",
                                   "webinars.deleteRegistrants", "webinars.importRegistrants", "webinars.exportRegistrants", "contacts.listGroups"]
        case .payments: return ["webinars.listWebinarPayments"]
        case .people: return ["webinars.listParticipants", "webinars.addParticipant", "webinars.updateParticipant", "webinars.removeParticipant"]
        }
    }
}

/// Details and the role links.
struct WebinarOverview: View {
    let room: String
    @EnvironmentObject var session: AppSession
    @Environment(\.dismiss) private var dismiss
    @StateObject private var state = PageState()
    @State private var webinar: JSON = [:]
    @State private var tokens: [String: JSON] = [:]
    @State private var confirm: Confirmation?

    var body: some View {
        let schedule = webinar["schedule"] as? JSON ?? webinar
        VStack(spacing: 16) {
            StatusArea(state: state)
            Card(title: "Details") {
                KeyValueRow("Room", room, mono: true)
                KeyValueRow("Starts", Dates.when(schedule["startAt"]))
                KeyValueRow("Ends", Dates.when(schedule["endAt"]))
                KeyValueRow("Time zone", J.text(schedule["timezone"]))
                Button("Remove webinar") {
                    confirm = Confirmation(title: "Remove webinar?", message: "Turns \(room) back into a normal meeting. The meeting itself stays.", action: "Remove") {
                        let params: JSON = ["room": room]
                        do {
                            try await session.run("webinars.deleteWebinar", params) { try await $0.webinars.deleteWebinar(params) }
                            dismiss()
                        } catch { state.problem = Problem(error) }
                    }
                }
                .buttonStyle(SecondaryButtonStyle(tint: Brand.Tone.danger.foreground))
            }
            Card(title: "Role links") {
                Text("Each link carries a join token for one role. Treat it like a password.").font(.caption).foregroundColor(Brand.muted)
                ForEach(webinarRoles, id: \.self) { role in
                    HStack {
                        Text(role.capitalized).font(.subheadline.weight(.semibold)).frame(width: 96, alignment: .leading)
                        if let token = tokens[role] {
                            CopyButton(value: J.text(J.first(token, ["joinURL", "joinUrl"]), ""), label: "Copy link")
                            Button("Join") { join(role, token) }.buttonStyle(.small)
                        } else {
                            Button("Get link") { Task { await fetch(role) } }.buttonStyle(.small)
                        }
                        Spacer()
                    }
                }
            }
        }
        .confirmation($confirm)
        .task {
            let params: JSON = ["room": room]
            await state.load { webinar = try await session.run("webinars.viewWebinar", params) { try await $0.webinars.viewWebinar(params) } }
        }
    }

    private func fetch(_ role: String) async {
        let params: JSON = ["room": room, "role": role, "name": role == "visitor" ? "Audience" : "Example \(role)"]
        do {
            tokens[role] = try await session.run("webinars.webinarToken", params) { try await $0.webinars.webinarToken(params) }
        } catch { state.problem = Problem(error) }
    }

    private func join(_ role: String, _ token: JSON) {
        let link = URLComponents(string: J.text(J.first(token, ["joinURL", "joinUrl"]), ""))
        let pcode = link?.queryItems?.first { $0.name == "pcode" }?.value
        session.requestJoin(JoinRequest(meetingId: room, jwt: J.text(token["jwt"], ""), pcode: pcode, label: "Webinar · \(role)"))
    }
}

/// How people sign up, and the landing page.
struct WebinarRegistration: View {
    static let fieldNames = [("phone", "Phone"), ("org", "Organisation"), ("job_title", "Job title"), ("country", "Country")]
    static let reminderOptions = [(1440, "1 day before"), (60, "1 hour before"), (15, "15 minutes before")]

    let room: String
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var mode = "none"
    @State private var open = true
    @State private var externalURL = ""
    @State private var capacity = ""
    @State private var closesAt = ""
    @State private var fields: [String: String] = [:]
    @State private var questions: [JSON] = []
    @State private var highlights = ""
    @State private var showSpeakers = true
    @State private var showHost = true
    @State private var showSeatsLeft = false
    @State private var free = true
    @State private var amount = ""
    @State private var currency = "usd"
    @State private var reminders: Set<Int> = []
    @State private var bannerURL: String?
    @State private var banner: MeetHourUpload?
    @State private var removeBanner = false
    @State private var mediaURLs: [String] = []
    @State private var importing: ImportTarget?
    @State private var newQuestion = ""
    @State private var newQuestionType = "text"
    @State private var newQuestionRequired = false
    @State private var saving = false

    enum ImportTarget: Identifiable { case banner, media; var id: Int { self == .banner ? 0 : 1 } }

    var body: some View {
        VStack(spacing: 16) {
            StatusArea(state: state)
            Card(title: "Sign-up") {
                Picker("Mode", selection: $mode) {
                    Text("None").tag("none"); Text("Meet Hour page").tag("page"); Text("External").tag("external")
                }
                .pickerStyle(.segmented)
                Toggle("Registration open", isOn: $open)
                if mode == "external" { LabeledField(label: "External URL", text: $externalURL, keyboard: .URL) }
                LabeledField(label: "Capacity (empty = unlimited)", text: $capacity, keyboard: .numberPad)
                LabeledField(label: "Closes at (yyyy-mm-dd hh:mm, optional)", text: $closesAt, keyboard: .numbersAndPunctuation)
            }
            Card(title: "Form fields") {
                ForEach(Self.fieldNames, id: \.0) { key, label in
                    Picker(label, selection: Binding(get: { fields[key] ?? "off" }, set: { fields[key] = $0 })) {
                        Text("Off").tag("off"); Text("Optional").tag("optional"); Text("Required").tag("required")
                    }
                    .pickerStyle(.menu)
                    .menuRow(label)
                }
                Text("Questions").font(.subheadline.weight(.semibold)).padding(.top, 4)
                ForEach(Array(questions.enumerated()), id: \.offset) { index, question in
                    HStack {
                        Text("\(J.text(question["label"])) · \(J.text(question["type"]))\(J.bool(question["required"]) ? " · required" : "")").font(.subheadline)
                        Spacer()
                        Button { questions.remove(at: index) } label: { Image(systemName: "trash") }.foregroundColor(Brand.Tone.danger.foreground)
                            .accessibilityLabel("Remove question")
                    }
                }
                LabeledField(label: "New question", text: $newQuestion)
                HStack {
                    Picker("Type", selection: $newQuestionType) {
                        ForEach(["text", "textarea", "number", "checkbox"], id: \.self) { Text($0).tag($0) }
                    }
                    .pickerStyle(.menu)
            .menuRow("Type")
                    Toggle("Required", isOn: $newQuestionRequired)
                }
                Button("Add question") {
                    questions.append(["label": newQuestion, "type": newQuestionType, "required": newQuestionRequired, "options": [String]()])
                    newQuestion = ""
                }
                .buttonStyle(.small)
                .disabled(newQuestion.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            Card(title: "Landing page") {
                Text("Highlights, one per line").font(.caption.weight(.semibold)).foregroundColor(Brand.muted)
                TextEditor(text: $highlights).frame(minHeight: 70).overlay(RoundedRectangle(cornerRadius: 8).stroke(Brand.border)).accessibilityLabel("Highlights")
                Toggle("Show speakers", isOn: $showSpeakers)
                Toggle("Show host", isOn: $showHost)
                Toggle("Show seats left", isOn: $showSeatsLeft)
                if let bannerURL, banner == nil, !removeBanner { KeyValueRow("Banner", bannerURL) }
                if let banner { KeyValueRow("New banner", banner.filename) }
                HStack {
                    Button("Choose banner") { importing = .banner }.buttonStyle(.small)
                    if bannerURL != nil { Button(removeBanner ? "Keep banner" : "Remove banner") { removeBanner.toggle(); banner = nil }.buttonStyle(.smallDanger) }
                }
                Button("Upload a photo or video") { importing = .media }.buttonStyle(.small)
                ForEach(mediaURLs, id: \.self) { url in HStack { Text(url).font(.caption).lineLimit(1); CopyButton(value: url) } }
            }
            Card(title: "Price and reminders") {
                Toggle("Free", isOn: $free)
                if !free {
                    HStack {
                        LabeledField(label: "Amount", text: $amount, keyboard: .decimalPad)
                        LabeledField(label: "Currency", text: $currency, keyboard: .asciiCapable)
                    }
                }
                ForEach(Self.reminderOptions, id: \.0) { minutes, label in
                    Toggle(label, isOn: Binding(get: { reminders.contains(minutes) }, set: { if $0 { reminders.insert(minutes) } else { reminders.remove(minutes) } }))
                }
            }
            .tint(Brand.primary)
            Button(saving ? "Saving…" : "Save registration") { Task { await save() } }.buttonStyle(.primary).disabled(saving)
        }
        .tint(Brand.primary)
        .fileImporter(isPresented: Binding(get: { importing != nil }, set: { if !$0 { importing = nil } }),
                      allowedContentTypes: importing == .media ? [.image, .movie] : [.image]) { result in
            let target = importing
            importing = nil
            guard case .success(let url) = result else { return }
            let access = url.startAccessingSecurityScopedResource()
            defer { if access { url.stopAccessingSecurityScopedResource() } }
            guard let upload = try? MeetHourUpload(fileURL: url) else { return }
            if target == .banner {
                banner = upload
                removeBanner = false
            } else {
                Task { await uploadMedia(upload) }
            }
        }
        .task {
            let params: JSON = ["room": room]
            await state.load {
                let response = try await session.run("webinars.viewRegistration", params) { try await $0.webinars.viewRegistration(params) }
                fill(J.object(response["registration"]))
            }
        }
    }

    private func fill(_ reg: JSON) {
        mode = J.text(reg["mode"], "none")
        open = reg["open"].map { !($0 is NSNull) && J.bool($0) } ?? true
        externalURL = J.text(reg["external_url"], "")
        capacity = J.text(reg["capacity"], "")
        closesAt = J.text(reg["closes_at"], "")
        highlights = (reg["highlights"] as? [Any] ?? []).map { J.text($0, "") }.joined(separator: "\n")
        J.object(reg["fields"]).forEach { fields[$0.key] = J.text($0.value, "off") }
        questions = reg["questions"] as? [JSON] ?? []
        showSpeakers = reg["show_speakers"].map(J.bool) ?? true
        showHost = reg["show_host"].map(J.bool) ?? true
        showSeatsLeft = J.bool(reg["show_seats_left"])
        let price = reg["price"] as? JSON
        free = price == nil
        if let price {
            // The API returns the amount in minor units (cents); the form uses major units.
            amount = String(format: "%.2f", (J.double(price["amount"]) ?? 0) / 100)
            currency = J.text(price["currency"], "usd")
        }
        reminders = Set((reg["reminders"] as? [Any] ?? []).compactMap(J.int))
        bannerURL = (reg["banner_url"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        var params: JSON = [
            "room": room, "mode": mode, "open": open,
            "fields": fields,
            "questions": questions,
            "highlights": highlights.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty },
            "show_speakers": showSpeakers, "show_host": showHost, "show_seats_left": showSeatsLeft,
            // Price in major units (e.g. 19.99); null makes the webinar free.
            "price": free ? NSNull() : ["amount": majorUnits(amount), "currency": currency.trimmingCharacters(in: .whitespaces)] as Any,
            "reminders": reminders.sorted(),
        ]
        if mode == "external" { params["external_url"] = externalURL.trimmingCharacters(in: .whitespaces) }
        if let cap = Int(capacity) { params["capacity"] = cap }
        if !closesAt.trimmingCharacters(in: .whitespaces).isEmpty { params["closes_at"] = closesAt.trimmingCharacters(in: .whitespaces) }
        if removeBanner { params["remove_banner"] = true }
        // A chosen file makes the SDK send the request as multipart/form-data.
        if let banner { params["banner"] = banner }
        var logged = params
        if let banner { logged["banner"] = "\(banner.filename) (\(banner.data.count) bytes)" }
        do {
            let response = try await session.run("webinars.updateRegistration", logged) { try await $0.webinars.updateRegistration(params) }
            if let saved = response["registration"] as? JSON { fill(saved) }
            banner = nil
            removeBanner = false
            state.problem = nil
            state.notice = J.text(response["message"], "Registration saved.")
        } catch {
            state.problem = Problem(error)
        }
    }

    /// "19.99" as an exact decimal, so JSON carries 19.99 and not 19.989999….
    private func majorUnits(_ text: String) -> NSDecimalNumber {
        let value = NSDecimalNumber(string: text.trimmingCharacters(in: .whitespaces), locale: Locale(identifier: "en_US_POSIX"))
        return value == .notANumber ? .zero : value
    }

    private func uploadMedia(_ file: MeetHourUpload) async {
        let kind = file.contentType.hasPrefix("video") ? "video" : "photo"
        let params: JSON = ["room": room, "kind": kind, "file": file]
        await state.act("Uploaded.") {
            let response = try await session.run("webinars.uploadRegistrationMedia", ["room": room, "kind": kind, "file": file.filename]) {
                try await $0.webinars.uploadRegistrationMedia(params)
            }
            mediaURLs.append(J.text(response["url"], ""))
        }
    }
}

/// Who signed up: view, resend, delete, add, import and export.
struct WebinarRegistrants: View {
    let room: String
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var rows: [Item] = []
    @State private var selected: Set<String> = []
    @State private var confirm: Confirmation?
    @State private var adding = false
    @State private var importing = false
    @State private var csvFile: URL?
    @State private var viewing: JSON?

    var body: some View {
        VStack(spacing: 16) {
            StatusArea(state: state)
            HStack {
                Button("Add") { adding = true }.buttonStyle(.secondary)
                Button("Import") { importing = true }.buttonStyle(.secondary)
                Button("Export CSV") { Task { await export() } }.buttonStyle(.secondary)
            }
            Card(padding: 0) {
                if rows.isEmpty && state.loading { LoadingRow() }
                if rows.isEmpty && !state.loading { EmptyState(text: "Nobody has registered yet.", icon: "person.crop.circle.badge.plus") }
                ForEach(rows) { row in
                    HStack(alignment: .top, spacing: 10) {
                        Button {
                            if selected.contains(row.id) { selected.remove(row.id) } else { selected.insert(row.id) }
                        } label: { Image(systemName: selected.contains(row.id) ? "checkmark.square.fill" : "square").foregroundColor(Brand.primary) }
                        .accessibilityLabel("Select \(J.personName(row.json))")
                        VStack(alignment: .leading, spacing: 2) {
                            Text(J.personName(row.json)).font(.subheadline.weight(.semibold))
                            Text("\(J.text(row["email"], "")) · \(Dates.when(row["registered_at"]))").font(.caption).foregroundColor(Brand.muted)
                        }
                        Spacer()
                        Menu {
                            Button("View and join link") { Task { await view(row) } }
                            Button("Resend e-mail") { resend(row) }
                            Button("Delete", role: .destructive) { delete([row.id]) }
                        } label: { Image(systemName: "ellipsis.circle").foregroundColor(Brand.primary) }
                        .accessibilityLabel("Actions for \(J.personName(row.json))")
                    }
                    .padding(.horizontal, 16).padding(.vertical, 8)
                    Divider()
                }
                if !selected.isEmpty {
                    Button("Delete \(selected.count) selected") { delete(Array(selected)) }
                        .buttonStyle(SecondaryButtonStyle(tint: Brand.Tone.danger.foreground)).padding(16)
                }
            }
        }
        .confirmation($confirm)
        .sheet(isPresented: $adding) { AddRegistrantSheet(room: room) { adding = false; Task { await load() } } }
        .sheet(isPresented: $importing) { ImportRegistrantsSheet(room: room) { importing = false; Task { await load() } } }
        .sheet(item: Binding(get: { csvFile.map { Item(id: $0.path, json: [:]) } }, set: { csvFile = $0.map { URL(fileURLWithPath: $0.id) } })) { item in
            ShareSheet(items: [URL(fileURLWithPath: item.id)])
        }
        .alert("Registrant", isPresented: Binding(get: { viewing != nil }, set: { if !$0 { viewing = nil } }), presenting: viewing) { registrant in
            Button("Copy join link") { UIPasteboard.general.string = J.text(registrant["join_url"], "") }
            Button("Close", role: .cancel) {}
        } message: { registrant in
            Text("\(J.personName(registrant))\n\(J.text(registrant["email"], ""))\n\(J.text(registrant["join_url"], "No join link"))")
        }
        .task { await load() }
    }

    private func load() async {
        let params: JSON = ["room": room]
        await state.load {
            let response = try await session.run("webinars.listRegistrants", params) { try await $0.webinars.listRegistrants(params) }
            rows = J.items(J.list(response, ["registrants"]))
            selected = selected.filter { id in rows.contains { $0.id == id } }
        }
    }

    private func view(_ row: Item) async {
        let params: JSON = ["room": room, "registrant_id": J.int(row["id"]) ?? row.id]
        do {
            let response = try await session.run("webinars.viewRegistrant", params) { try await $0.webinars.viewRegistrant(params) }
            viewing = response["registrant"] as? JSON ?? row.json
        } catch { state.problem = Problem(error) }
    }

    private func resend(_ row: Item) {
        let params: JSON = ["room": room, "registrant_id": J.int(row["id"]) ?? row.id]
        Task { await state.act("E-mail sent again.") { try await session.run("webinars.resendRegistrantEmail", params) { try await $0.webinars.resendRegistrantEmail(params) } } }
    }

    private func delete(_ ids: [String]) {
        confirm = Confirmation(title: "Delete \(ids.count) registrant(s)?", message: "Their join links stop working.", action: "Delete") {
            let params: JSON = ["room": room, "registrant_ids": ids.map { Int($0) ?? 0 }]
            await state.act("Deleted.") { try await session.run("webinars.deleteRegistrants", params) { try await $0.webinars.deleteRegistrants(params) } }
            selected = []
            await load()
        }
    }

    private func export() async {
        let params: JSON = ["room": room]
        do {
            let csv = try await session.runText("webinars.exportRegistrants", params) { try await $0.webinars.exportRegistrants(params) }
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("registrants-\(room).csv")
            try csv.write(to: url, atomically: true, encoding: .utf8)
            csvFile = url
        } catch { state.problem = Problem(error) }
    }
}

struct AddRegistrantSheet: View {
    let room: String
    let done: () -> Void
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var first = ""
    @State private var last = ""
    @State private var email = ""

    var body: some View {
        NavigationView {
            Form {
                if let problem = state.problem { AlertBanner(problem) }
                TextField("First name", text: $first)
                TextField("Last name", text: $last)
                TextField("E-mail", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never)
                Text("Meet Hour e-mails them their join link.").font(.caption).foregroundColor(Brand.muted)
            }
            .navigationTitle("Add registrant")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: done) }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") {
                        Task {
                            let params: JSON = ["room": room, "first_name": first, "last_name": last, "email": email]
                            await state.act("Registered.") { try await session.run("webinars.createRegistrant", params) { try await $0.webinars.createRegistrant(params) } }
                            if state.problem == nil { done() }
                        }
                    }
                    .disabled(first.isEmpty || email.isEmpty)
                }
            }
        }
    }
}

struct ImportRegistrantsSheet: View {
    let room: String
    let done: () -> Void
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var text = ""
    @State private var groups: [Item] = []
    @State private var groupId = ""
    @State private var result: JSON?

    var body: some View {
        NavigationView {
            Form {
                if let problem = state.problem { AlertBanner(problem) }
                Section("One person per line: first name, last name, e-mail") {
                    TextEditor(text: $text).font(.system(.footnote, design: .monospaced)).frame(minHeight: 120).accessibilityLabel("Registrants")
                }
                Section("Or a contact group") {
                    Picker("Group", selection: $groupId) {
                        Text("None").tag("")
                        ForEach(groups) { Text(J.text($0["name"], "Group")).tag($0.id) }
                    }
                }
                if let result {
                    Section("Import finished") {
                        KeyValueRow("Added", J.text(result["added"], "0"))
                        KeyValueRow("Already registered", J.text(result["already"], "0"))
                        KeyValueRow("Skipped", J.text(result["skipped"], "0"))
                        ForEach(J.items(J.list(result, ["errors"]), idKeys: ["email"]).prefix(5)) { error in
                            Text("\(J.text(error["email"])): \(J.text(error["message"]))").font(.caption).foregroundColor(Brand.Tone.danger.foreground)
                        }
                    }
                }
            }
            .navigationTitle("Import registrants")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(result == nil ? "Cancel" : "Close", action: done) }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Import") { Task { await run() } }.disabled(text.isEmpty && groupId.isEmpty)
                }
            }
        }
        .task {
            if let response = try? await session.run("contacts.listGroups", [:], { try await $0.contacts.listGroups() }) {
                groups = J.items(J.list(response, ["groups", "contact_groups"]))
            }
        }
    }

    private func run() async {
        var params: JSON = ["room": room]
        let people = parseCSV(text)
        if !people.isEmpty { params["registrants"] = people }
        if let id = Int(groupId) { params["contact_group_id"] = id }
        await state.load {
            result = try await session.run("webinars.importRegistrants", params) { try await $0.webinars.importRegistrants(params) }
        }
    }
}

/// Payments for a paid webinar.
struct WebinarPayments: View {
    let room: String
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var rows: [Item] = []

    var body: some View {
        VStack(spacing: 16) {
            StatusArea(state: state)
            Card(padding: 0) {
                if rows.isEmpty && state.loading { LoadingRow() }
                if rows.isEmpty && !state.loading { EmptyState(text: "No payments. Free webinars have none; set a price on the Registration tab.", icon: "creditcard") }
                ForEach(rows) { row in
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(J.text(row["name"])).font(.subheadline.weight(.semibold))
                            Spacer()
                            Text(formatMinor(row["amount"], currency: row["currency"])).font(.subheadline.weight(.semibold))
                        }
                        HStack(spacing: 6) {
                            Text(J.text(row["email"], "")).font(.caption).foregroundColor(Brand.muted)
                            Spacer()
                            Badge(J.text(row["gateway"]), tone: .muted)
                            Badge(J.text(row["status"]), tone: J.text(row["status"]) == "paid" ? .success : .warning)
                        }
                        Text("Paid \(Dates.when(row["paid_at"]))").font(.caption).foregroundColor(Brand.muted)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 8)
                    Divider()
                }
            }
        }
        .task {
            let params: JSON = ["room": room]
            await state.load {
                let response = try await session.run("webinars.listWebinarPayments", params) { try await $0.webinars.listWebinarPayments(params) }
                rows = J.items(J.list(response, ["payments"]))
            }
        }
    }
}

/// People with a role: add, change role or destination, remove.
struct WebinarPeople: View {
    static let roles = ["moderator", "panelist", "presenter", "participant", "visitor"]

    let room: String
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var people: [Item] = []
    @State private var notDeployed = false
    @State private var name = ""
    @State private var email = ""
    @State private var role = "panelist"
    @State private var destination = "main"
    @State private var notify = true
    @State private var confirm: Confirmation?

    var body: some View {
        VStack(spacing: 16) {
            if notDeployed {
                AlertBanner("This Meet Hour server doesn't offer webinar people management yet (the API answered 404).", tone: .info)
            } else {
                StatusArea(state: state)
                Card(padding: 0) {
                    if people.isEmpty && !state.loading { EmptyState(text: "Nobody has a role yet.") }
                    ForEach(people) { person in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(J.text(person["name"])).font(.subheadline.weight(.semibold))
                                    Text(J.text(person["email"], "")).font(.caption).foregroundColor(Brand.muted)
                                }
                                Spacer()
                                Badge(J.text(person["role"]), tone: .violet)
                                Badge(J.text(J.first(person.json, ["initialDestination", "initial_destination"]), "main"), tone: .muted)
                            }
                            HStack {
                                CopyButton(value: J.text(J.first(person.json, ["joinUrl", "join_url"]), ""), label: "Copy link")
                                Menu("Change") {
                                    ForEach(Self.roles, id: \.self) { newRole in Button("Role: \(newRole)") { update(person, ["role": newRole]) } }
                                    Button("Destination: main") { update(person, ["initial_destination": "main"]) }
                                    Button("Destination: backstage") { update(person, ["initial_destination": "backstage"]) }
                                }
                                .buttonStyle(.small)
                                Spacer()
                                Button("Remove") { remove(person) }.buttonStyle(.smallDanger)
                            }
                        }
                        .padding(.horizontal, 16).padding(.vertical, 8)
                        Divider()
                    }
                }
                Card(title: "Add a person") {
                    LabeledField(label: "Name", text: $name)
                    LabeledField(label: "E-mail", text: $email, keyboard: .emailAddress)
                    Picker("Role", selection: $role) { ForEach(Self.roles, id: \.self) { Text($0).tag($0) } }.pickerStyle(.menu)
            .menuRow("Role")
                    Picker("Joins", selection: $destination) {
                        Text("Main stage").tag("main"); Text("Backstage").tag("backstage")
                    }
                    .pickerStyle(.segmented)
                    Toggle("E-mail them their link", isOn: $notify).tint(Brand.primary)
                    Button("Add") { add() }.buttonStyle(.primary).disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
        .confirmation($confirm)
        .task { await load() }
    }

    private func apply(_ response: JSON) {
        people = J.items(J.list(response, ["participants"]), idKeys: ["id", "email", "name"])
    }

    private func load() async {
        let params: JSON = ["room": room]
        state.loading = true
        defer { state.loading = false }
        do {
            apply(try await session.run("webinars.listParticipants", params) { try await $0.webinars.listParticipants(params) })
            notDeployed = false
        } catch let error as MeetHourAPIError where error.isNotFound {
            notDeployed = true
        } catch {
            state.problem = Problem(error)
        }
    }

    private func add() {
        var params: JSON = ["room": room, "name": name, "role": role, "initial_destination": destination, "notify": notify]
        if !email.isEmpty { params["email"] = email }
        Task {
            await state.act("Added.") { apply(try await session.run("webinars.addParticipant", params) { try await $0.webinars.addParticipant(params) }) }
            if state.problem == nil { name = ""; email = "" }
        }
    }

    private func update(_ person: Item, _ change: JSON) {
        var params: JSON = ["room": room, "participant_id": person["id"] ?? person.id]
        change.forEach { params[$0.key] = $0.value }
        Task { await state.act("Saved.") { apply(try await session.run("webinars.updateParticipant", params) { try await $0.webinars.updateParticipant(params) }) } }
    }

    private func remove(_ person: Item) {
        confirm = Confirmation(title: "Remove \(J.text(person["name"]))?", message: "Their link stops working and they get a cancellation e-mail.", action: "Remove") {
            let params: JSON = ["room": room, "participant_id": person["id"] ?? person.id]
            await state.act("Removed.") { apply(try await session.run("webinars.removeParticipant", params) { try await $0.webinars.removeParticipant(params) }) }
        }
    }
}
