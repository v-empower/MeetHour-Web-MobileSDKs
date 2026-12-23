//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import SwiftUI

/// Schedule: create a meeting now or later, or edit one (Meeting details > Edit).
struct ScheduleView: View {
    enum Repeat: String, CaseIterable {
        case none = "Does not repeat", daily = "Daily", weekly = "Weekly", monthly = "Monthly"
    }

    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()

    @State private var editId: String?
    @State private var name = ""
    @State private var passcode = String(Int.random(in: 100_000...999_999))
    @State private var agenda = ""
    @State private var start = Calendar.current.date(byAdding: .hour, value: 1, to: Date())!
    @State private var minutes = 60
    @State private var timezone = TimeZone.current.identifier
    @State private var timezones: [String] = []
    @State private var repeatKind: Repeat = .none
    @State private var interval = 1
    @State private var weekdays: Set<Int> = []
    @State private var endByCount = false
    @State private var endDate = Calendar.current.date(byAdding: .month, value: 1, to: Date())!
    @State private var endTimes = 5
    @State private var contacts: [Item] = []
    @State private var participants: Set<String> = []
    @State private var moderators: Set<String> = []
    @State private var options: Set<String> = ["ALLOW_GUEST", "JOIN_ANYTIME", "WHITE_BOARD", "LIVEPAD"]
    @State private var presentationMode = true
    @State private var shareAudio = true
    @State private var shareVideo = true
    @State private var sendInvite = true
    @State private var saving = false
    @State private var created: JSON?
    @State private var picking: PickerTarget?

    enum PickerTarget: String, Identifiable {
        case participants, moderators
        var id: String { rawValue }
    }

    var body: some View {
        Page(icon: "plus.circle", title: editId == nil ? "Schedule" : "Edit meeting",
             subtitle: editId == nil ? "Create a meeting now, or schedule one for later." : "Change the meeting \(editId ?? "").",
             methods: ["utility.getTimezones", "contacts.listContacts", "meetings.scheduleMeeting", "meetings.editMeeting", "meetings.viewMeeting"]) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                basics
                when
                people
                tools
                Button(saving ? "Saving…" : editId == nil ? "Schedule meeting" : "Save changes") { Task { await save() } }
                    .buttonStyle(.primary)
                    .disabled(saving || name.trimmingCharacters(in: .whitespaces).isEmpty)
                if editId != nil {
                    Button("Cancel editing") { reset() }.buttonStyle(.secondary)
                }
            }
        }
        .sheet(item: $picking) { target in
            ContactPicker(title: target == .participants ? "Participants" : "Moderators", contacts: contacts,
                          selection: target == .participants ? $participants : $moderators)
        }
        .sheet(item: Binding(get: { created.map { Item(id: "created", json: $0) } }, set: { created = $0?.json })) { item in
            CreatedSheet(data: item.json) { created = nil }
        }
        .task(id: session.isConnected) { await loadLists() }
        .onChange(of: session.editMeetingId) { id in
            if let id { Task { await loadForEdit(id) } }
        }
        .onAppear {
            if let id = session.editMeetingId, id != editId { Task { await loadForEdit(id) } }
        }
    }

    // MARK: Sections

    private func section(_ number: Int, _ title: String) -> some View {
        HStack(spacing: 8) {
            Text("\(number)").font(.caption.bold()).foregroundColor(.white).frame(width: 22, height: 22).background(Brand.primary).clipShape(Circle())
            Text(title).font(.system(size: 17, weight: .bold)).foregroundColor(Brand.text)
        }
    }

    private var basics: some View {
        Card {
            section(1, "Basics")
            LabeledField(label: "Meeting name", text: $name, placeholder: "Weekly sync")
            LabeledField(label: "Passcode", text: $passcode, keyboard: .numberPad)
            LabeledField(label: "Agenda (optional)", text: $agenda)
        }
    }

    private var when: some View {
        Card {
            section(2, "When")
            DatePicker("Starts", selection: $start)
            Stepper("Duration: \(Dates.duration(minutes))", value: $minutes, in: 15...720, step: 15)
            Picker("Time zone", selection: $timezone) {
                ForEach(timezones.isEmpty ? [timezone] : timezones, id: \.self) { Text($0).tag($0) }
            }
            .pickerStyle(.menu)
            .menuRow("Time zone")
            Picker("Repeats", selection: $repeatKind) {
                ForEach(Repeat.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.menu)
            .menuRow("Repeats")
            if repeatKind != .none {
                Stepper("Every \(interval) \(repeatKind == .daily ? "day" : repeatKind == .weekly ? "week" : "month")(s)", value: $interval, in: 1...30)
                if repeatKind == .weekly { weekdayChips }
                Picker("Ends", selection: $endByCount) {
                    Text("On a date").tag(false)
                    Text("After a number of times").tag(true)
                }
                .pickerStyle(.segmented)
                if endByCount {
                    Stepper("After \(endTimes) times", value: $endTimes, in: 1...60)
                } else {
                    DatePicker("End date", selection: $endDate, displayedComponents: .date)
                }
            }
        }
    }

    /// 1 = Sunday … 7 = Saturday, as the API reads weeklyWeekDays.
    private var weekdayChips: some View {
        let names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        return HStack(spacing: 6) {
            ForEach(1...7, id: \.self) { day in
                let on = weekdays.contains(day)
                Button(names[day - 1]) { if on { weekdays.remove(day) } else { weekdays.insert(day) } }
                    .font(.caption.weight(.semibold))
                    .foregroundColor(on ? .white : Brand.primary)
                    .frame(maxWidth: .infinity, minHeight: 30)
                    .background(on ? Brand.primary : Brand.primarySoft)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                    .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }

    private var people: some View {
        Card {
            section(3, "People")
            pickerRow("Participants", participants) { picking = .participants }
            pickerRow("Moderators", moderators) { picking = .moderators }
            if contacts.isEmpty {
                Text("Add contacts on the Contacts page to invite them.").font(.caption).foregroundColor(Brand.muted)
            }
        }
    }

    private func pickerRow(_ title: String, _ ids: Set<String>, _ open: @escaping () -> Void) -> some View {
        Button(action: open) {
            HStack {
                Text(title).foregroundColor(Brand.text)
                Spacer()
                Text(ids.isEmpty ? "None" : "\(ids.count) selected").foregroundColor(Brand.muted)
                Image(systemName: "chevron.right").font(.caption).foregroundColor(Brand.placeholder)
            }
        }
        .disabled(contacts.isEmpty)
    }

    private var tools: some View {
        Card {
            section(4, "Meeting tools")
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 130), spacing: 8)], alignment: .leading, spacing: 8) {
                chip("Guest join", option: "ALLOW_GUEST", tone: .info)
                chip("Lobby", option: "ENABLE_LOBBY", tone: .warning)
                chip("Join anytime", option: "JOIN_ANYTIME", tone: .info)
                chip("Whiteboard", option: "WHITE_BOARD", tone: .success)
                chip("LivePad", option: "LIVEPAD", tone: .success)
                toggleChip("Presentation mode", $presentationMode)
                toggleChip("Share audio", $shareAudio)
                toggleChip("Share video", $shareVideo)
            }
            Toggle("Send calendar invite", isOn: $sendInvite).tint(Brand.primary)
            Text("Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video.")
                .font(.caption).foregroundColor(Brand.muted)
        }
    }

    private func chip(_ title: String, option: String, tone: Brand.Tone) -> some View {
        let on = options.contains(option)
        return chipLabel(title, on: on, tone: tone) { if on { options.remove(option) } else { options.insert(option) } }
    }

    private func toggleChip(_ title: String, _ value: Binding<Bool>) -> some View {
        chipLabel(title, on: value.wrappedValue, tone: .violet) { value.wrappedValue.toggle() }
    }

    private func chipLabel(_ title: String, on: Bool, tone: Brand.Tone, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Image(systemName: on ? "checkmark" : "plus").font(.caption2.bold())
                Text(title).font(.caption.weight(.semibold)).lineLimit(1)
            }
            .foregroundColor(on ? tone.foreground : Brand.muted)
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, minHeight: 28)
            .background(on ? tone.background : Color.white)
            .clipShape(Capsule())
            .overlay(Capsule().stroke(on ? Color.clear : Brand.border))
        }
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: Data

    private func loadLists() async {
        guard session.isConnected else { return }
        if let zones = try? await session.run("utility.getTimezones", [:], { try await $0.utility.getTimezones() }) {
            let values = Set(J.list(zones, ["timezones"]).map { J.text($0["value"], "") }.filter { !$0.isEmpty })
            timezones = values.sorted { $0.lowercased() < $1.lowercased() }
            if !timezones.contains(timezone), let utc = timezones.first(where: { $0 == "UTC" }) ?? timezones.first { timezone = utc }
        }
        let params: JSON = ["exclude_hosts": 0, "limit": 100, "page": 1]
        if let list = try? await session.run("contacts.listContacts", params, { try await $0.contacts.listContacts(params) }) {
            contacts = J.items(J.list(list, ["contacts"]))
        }
    }

    private func loadForEdit(_ id: String) async {
        session.editMeetingId = nil
        let params: JSON = ["meeting_id": id]
        await state.load {
            let response = try await session.run("meetings.viewMeeting", params) { try await $0.meetings.viewMeeting(params) }
            let m = J.objectFrom(response, ["meeting"])
            editId = id
            name = J.text(J.first(m, ["topic", "meeting_name"]), "")
            passcode = J.text(m["passcode"], "")
            agenda = J.text(m["agenda"], "")
            timezone = J.text(m["timezone"], timezone)
            start = Dates.parse(m["start_time"]) ?? start
            let parts = J.text(m["duration"], "1:00").split(separator: ":")
            minutes = (Int(parts.first ?? "1") ?? 1) * 60 + (parts.count > 1 ? Int(parts[1]) ?? 0 : 0)
            let settings = J.object(m["settings"])
            options = Set(["ALLOW_GUEST", "ENABLE_LOBBY", "JOIN_ANYTIME", "WHITE_BOARD", "LIVEPAD"].filter { J.bool(settings[$0] ?? m[$0.lowercased()]) })
            func on(_ key: String) -> Bool { settings[key] == nil || settings[key] is NSNull || J.bool(settings[key]) }
            presentationMode = on("PRESENTATION_MODE")
            shareAudio = on("SHARE_AUDIO")
            shareVideo = on("SHARE_VIDEO")
            let people = J.list(response, ["meeting_attendees"])
            participants = Set(people.filter { !J.bool($0["is_host"]) }.compactMap { J.first($0, ["contact_id", "id"]).map { J.text($0) } })
            moderators = Set(people.filter { J.bool($0["is_host"]) }.compactMap { J.first($0, ["contact_id", "id"]).map { J.text($0) } })
            // Lists return recurrence_type as 1/2/3, view as "Daily"/"Weekly"/"Monthly".
            let kind = J.text(J.first(m, ["recurrence_type", "recurring_type"]), "").lowercased()
            repeatKind = !J.bool(m["is_recurring"]) ? .none : ["1", "daily"].contains(kind) ? .daily : ["2", "weekly"].contains(kind) ? .weekly : ["3", "monthly"].contains(kind) ? .monthly : .none
            interval = J.int(m["repeat_interval"]) ?? 1
            weekdays = Set(J.text(m["weekly_days"], "").split(separator: ",").compactMap { Int($0) })
        }
    }

    private func requestBody(for id: String?) -> JSON {
        var body: JSON = [
            "meeting_name": name.trimmingCharacters(in: .whitespaces),
            "passcode": passcode.trimmingCharacters(in: .whitespaces),
            "agenda": agenda,
            "meeting_date": Dates.format(start, "dd-MM-yyyy"),
            "meeting_time": Dates.format(start, "hh:mm"),
            "meeting_meridiem": Dates.format(start, "a"),
            "duration_hr": minutes / 60,
            "duration_min": minutes % 60,
            "timezone": timezone,
            "attend": participants.compactMap { Int($0) },
            "hostusers": moderators.compactMap { Int($0) },
            "options": Array(options).sorted(),
            "presentation_mode": presentationMode ? 1 : 0,
            "share_audio": shareAudio ? 1 : 0,
            "share_video": shareVideo ? 1 : 0,
            "send_calendar_invite": sendInvite ? 1 : 0,
            "is_show_portal": 1,
        ]
        if let id { body["meeting_id"] = id }
        // The API treats the presence of is_recurring as "recurring", so it is only sent for a series.
        if repeatKind != .none {
            body["is_recurring"] = 1
            body["recurring_type"] = repeatKind.rawValue.lowercased()
            body["repeat_interval"] = interval
            if repeatKind == .weekly { body["weeklyWeekDays"] = weekdays.sorted() }
            if repeatKind == .monthly {
                body["monthlyBy"] = "BYMONTHDAY"
                body["monthlyByDay"] = Calendar.current.component(.day, from: start)
            }
            if endByCount {
                body["endBy"] = "END_TIMES"
                body["end_times"] = endTimes
            } else {
                body["endBy"] = "END_DATETIME"
                body["end_date_time"] = Dates.format(endDate, "yyyy-MM-dd")
            }
        }
        return body
    }

    private func save() async {
        saving = true
        defer { saving = false }
        let params = requestBody(for: editId)
        state.problem = nil
        state.notice = nil
        do {
            if editId != nil {
                try await session.run("meetings.editMeeting", params) { try await $0.meetings.editMeeting(params) }
                state.notice = "Meeting saved."
                reset(keepNotice: true)
            } else {
                let response = try await session.run("meetings.scheduleMeeting", params) { try await $0.meetings.scheduleMeeting(params) }
                created = J.objectFrom(response, ["data"])
                reset()
            }
        } catch {
            state.problem = Problem(error)
        }
    }

    private func reset(keepNotice: Bool = false) {
        editId = nil
        name = ""
        agenda = ""
        passcode = String(Int.random(in: 100_000...999_999))
        participants = []
        moderators = []
        repeatKind = .none
        if !keepNotice { state.notice = nil }
    }
}

/// Multi-select of contacts.
struct ContactPicker: View {
    let title: String
    let contacts: [Item]
    @Binding var selection: Set<String>
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationView {
            List(contacts) { contact in
                let on = selection.contains(contact.id)
                Button {
                    if on { selection.remove(contact.id) } else { selection.insert(contact.id) }
                } label: {
                    HStack {
                        VStack(alignment: .leading) {
                            Text(J.personName(contact.json)).foregroundColor(Brand.text)
                            Text(J.text(contact["email"], "")).font(.caption).foregroundColor(Brand.muted)
                        }
                        Spacer()
                        if on { Image(systemName: "checkmark").foregroundColor(Brand.primary) }
                    }
                }
            }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}

/// "Meeting created": name, ID, passcode, join link, and Join now.
struct CreatedSheet: View {
    let data: JSON
    let close: () -> Void
    @EnvironmentObject var session: AppSession

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Spacer()
                Image(systemName: "checkmark.circle.fill").font(.system(size: 44)).foregroundColor(Brand.Tone.success.foreground)
                Spacer()
            }
            Text("Meeting created").font(.title2.bold()).frame(maxWidth: .infinity)
            KeyValueRow("Meeting name", J.text(data["topic"]))
            KeyValueRow("Meeting ID", J.text(data["meeting_id"]), mono: true)
            KeyValueRow("Passcode", J.text(J.first(data, ["passcode", "pcode"])), mono: true)
            KeyValueRow("Join link", J.text(data["joinURL"]))
            HStack {
                CopyButton(value: J.text(data["joinURL"], ""), label: "Copy link")
                Spacer()
            }
            Button("Join now") {
                let id = J.text(data["meeting_id"], "")
                close()
                session.requestJoin(JoinRequest(meetingId: id))
            }
            .buttonStyle(.primary)
            Button("Done", action: close).buttonStyle(.secondary)
            Spacer()
        }
        .padding(24)
    }
}
