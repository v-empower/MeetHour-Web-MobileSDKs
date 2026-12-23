//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import SwiftUI

/// You organize (or co-host) the meeting: the API marks it `is_editable: 1`. Organizers archive or delete;
/// `meetings.cancelMeeting` is the invitee's decline, which the API refuses (403) for the organizer.
func isOrganizer(_ meeting: JSON) -> Bool { J.int(meeting["is_editable"]) != 0 }

// MARK: - Home

struct HomeView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var next: JSON?
    @State private var stats: (upcoming: String, contacts: String, recordings: String)?

    var body: some View {
        Page(icon: "house", title: "Welcome",
             subtitle: "Connect your Meet Hour developer account, then schedule your first meeting.",
             methods: ["account.getDashboard", "meetings.upcomingMeetings"], refresh: load) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                nextMeetingCard
                quickActions
                if let stats {
                    HStack(spacing: 10) {
                        StatTile(label: "Upcoming", value: stats.upcoming)
                        StatTile(label: "Contacts", value: stats.contacts)
                        StatTile(label: "Recordings", value: stats.recordings)
                    }
                }
            }
        }
        .task(id: session.isConnected) { await load() }
    }

    private var nextMeetingCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Next meeting").font(.caption.weight(.semibold)).foregroundColor(.white.opacity(0.8))
            if let next {
                Text(J.text(next["topic"], "Untitled meeting")).font(.title3.bold()).foregroundColor(.white)
                Text("\(Dates.when(J.first(next, ["meeting_at", "start_time"]))) · \(Dates.duration(next["duration"]))")
                    .font(.subheadline).foregroundColor(.white.opacity(0.9))
                HStack {
                    Button("Join now") { session.requestJoin(JoinRequest(meetingId: J.text(next["meeting_id"], ""))) }
                        .buttonStyle(PrimaryButtonStyle(tint: Brand.deep))
                    Button("All meetings") { session.selectedTab = .meetings }
                        .buttonStyle(SecondaryButtonStyle(tint: Brand.primary))
                }
            } else if state.loading {
                ProgressView().tint(.white)
            } else {
                Text("No upcoming meetings.").foregroundColor(.white)
                Button("Next: schedule a meeting") { session.selectedTab = .schedule }
                    .buttonStyle(SecondaryButtonStyle(tint: Brand.primary))
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.primary)
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var quickActions: some View {
        Card(title: "Quick actions") {
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 10) {
                quick("Schedule", "plus.circle") { session.selectedTab = .schedule }
                quick("Join", "video") { session.selectedTab = .join }
                NavigationLink { ContactsView() } label: { quickLabel("Contacts", "person.2") }
                NavigationLink { WebinarsView() } label: { quickLabel("Webinars", "person.3.sequence") }
            }
        }
    }

    private func quick(_ title: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { quickLabel(title, icon) }
    }

    private func quickLabel(_ title: String, _ icon: String) -> some View {
        HStack {
            Image(systemName: icon)
            Text(title).fontWeight(.semibold)
            Spacer()
        }
        .foregroundColor(Brand.primary)
        .padding(12)
        .background(Brand.primarySoft)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    private func load() async {
        guard session.isConnected else { return }
        await state.load {
            let upcoming = try await session.run("meetings.upcomingMeetings", ["limit": 1, "page": 1]) {
                try await $0.meetings.upcomingMeetings(["limit": 1, "page": 1])
            }
            next = J.list(upcoming, ["meetings"]).first
            // The dashboard summary needs a plan with analytics; without it the counts stay hidden.
            if let dashboard = try? await session.run("account.getDashboard", [:], { try await $0.account.getDashboard() }) {
                let report = J.object(J.objectFrom(dashboard, ["data"])["summary_report"])
                stats = (J.text(report["total_upcoming_meeting"], "0"), J.text(report["total_user_contacts"], "0"),
                         J.text(report["total_user_recordings"], "0"))
            }
        }
    }
}

extension Brand {
    static let deep = Color(hex: 0x15329A)
}

// MARK: - Meetings

struct MeetingsView: View {
    enum MeetingList: String, CaseIterable {
        case upcoming = "Upcoming", completed = "Past", missed = "Missed", archived = "Archived"

        var method: String {
            switch self {
            case .upcoming: return "meetings.upcomingMeetings"
            case .completed: return "meetings.completedMeetings"
            case .missed: return "meetings.missedMeetings"
            case .archived: return "meetings.archivedMeetings"
            }
        }
    }

    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var list: MeetingList = .upcoming
    @State private var meetings: [Item] = []
    @State private var page = 1
    @State private var totalPages = 1
    @State private var confirm: Confirmation?

    var body: some View {
        Page(icon: "calendar", title: "Meetings", subtitle: "Upcoming, past, missed and archived meetings.",
             methods: ["meetings.upcomingMeetings", "meetings.completedMeetings", "meetings.missedMeetings",
                       "meetings.archivedMeetings", "meetings.archiveMeeting", "meetings.deleteMeeting", "meetings.cancelMeeting"],
             refresh: { await load(reset: true) }) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                Picker("List", selection: $list) {
                    ForEach(MeetingList.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                StatusArea(state: state)
                Card(padding: 0) {
                    VStack(spacing: 0) {
                        if meetings.isEmpty && state.loading { LoadingRow() }
                        if meetings.isEmpty && !state.loading && state.problem == nil {
                            EmptyState(text: "No \(list.rawValue.lowercased()) meetings.", icon: "calendar.badge.exclamationmark")
                        }
                        ForEach(meetings) { item in
                            MeetingRow(meeting: item.json, archived: list == .archived,
                                       onArchive: { archive(item.json) }, onDelete: { delete(item.json) }, onDecline: { decline(item.json) })
                            Divider()
                        }
                        if page < totalPages {
                            Button(state.loading ? "Loading…" : "Load more (page \(page + 1) of \(totalPages))") {
                                page += 1
                                Task { await load() }
                            }
                            .buttonStyle(.secondary)
                            .padding(12)
                        }
                    }
                }
            }
        }
        .toolbar {
            ToolbarItem(placement: .navigationBarLeading) {
                Button { session.selectedTab = .schedule } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Schedule a meeting")
            }
        }
        .confirmation($confirm)
        .task(id: "\(session.isConnected)-\(list.rawValue)") { await load(reset: true) }
    }

    private func load(reset: Bool = false) async {
        guard session.isConnected else { return }
        if reset { page = 1; meetings = [] }
        let params: JSON = ["limit": 10, "page": page]
        let list = self.list
        await state.load {
            let response = try await session.run(list.method, params) { client in
                switch list {
                case .upcoming: return try await client.meetings.upcomingMeetings(params)
                case .completed: return try await client.meetings.completedMeetings(params)
                case .missed: return try await client.meetings.missedMeetings(params)
                case .archived: return try await client.meetings.archivedMeetings(params)
                }
            }
            meetings += J.items(J.list(response, ["meetings", "archived_meetings"]), idKeys: ["id", "meeting_id"])
            totalPages = J.int(response["total_pages"]) ?? 1
        }
    }

    private func archive(_ meeting: JSON) {
        confirm = Confirmation(title: "Archive this meeting?", message: "It moves to the Archived tab.", action: "Archive", destructive: false) {
            let params: JSON = ["id": meeting["id"] ?? "", "meeting_id": meeting["meeting_id"] ?? ""]
            await state.act("Meeting archived.") { try await session.run("meetings.archiveMeeting", params) { try await $0.meetings.archiveMeeting(params) } }
            await load(reset: true)
        }
    }

    private func delete(_ meeting: JSON) {
        let id = J.text(meeting["meeting_id"], "")
        confirm = Confirmation(title: "Delete meeting?", message: "Deletes \"\(J.text(meeting["topic"]))\" (\(id)) and its occurrences. This cannot be undone.", action: "Delete") {
            let params: JSON = ["meeting_id": id]
            await state.act("Meeting deleted.") { try await session.run("meetings.deleteMeeting", params) { try await $0.meetings.deleteMeeting(params) } }
            await load(reset: true)
        }
    }

    private func decline(_ meeting: JSON) {
        confirm = Confirmation(title: "Decline this meeting?", message: "Tells the organizer you won't attend \"\(J.text(meeting["topic"]))\".", action: "Decline") {
            let params: JSON = ["meeting_id": meeting["meeting_id"] ?? ""]
            await state.act("Meeting declined.") { try await session.run("meetings.cancelMeeting", params) { try await $0.meetings.cancelMeeting(params) } }
            await load(reset: true)
        }
    }
}

/// Day/time column, title, length, badges, Join, and Archive / Delete (organizer) or Decline (invitee).
struct MeetingRow: View {
    let meeting: JSON
    var archived = false
    let onArchive: () -> Void
    let onDelete: () -> Void
    let onDecline: () -> Void
    @EnvironmentObject var session: AppSession

    var body: some View {
        let start = Dates.parse(J.first(meeting, ["meeting_at", "start_time"]))
        let organizer = isOrganizer(meeting)
        let meetingId = J.text(meeting["meeting_id"], "")
        VStack(alignment: .leading, spacing: 10) {
            NavigationLink { MeetingDetailsView(meetingId: meetingId) } label: {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(start.map(Dates.day) ?? J.text(meeting["meeting_at"])).font(.footnote.weight(.semibold)).foregroundColor(Brand.text)
                        if let start { Text(Dates.time(start)).font(.footnote).foregroundColor(Brand.muted) }
                    }
                    .frame(width: 92, alignment: .leading)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(J.text(meeting["topic"], "Untitled meeting")).font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
                            .multilineTextAlignment(.leading)
                        Text("\(Dates.duration(meeting["duration"])) · \(meetingId)").font(.caption).foregroundColor(Brand.muted)
                        HStack(spacing: 6) {
                            Badge(organizer ? "Organizer" : "Invited", tone: organizer ? .success : .violet)
                            if J.bool(meeting["is_recurring"]) { Badge("Recurring", tone: .info) }
                        }
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").font(.caption).foregroundColor(Brand.placeholder)
                }
            }
            .buttonStyle(.plain)
            HStack(spacing: 8) {
                Button("Join") { session.requestJoin(JoinRequest(meetingId: meetingId)) }
                    .buttonStyle(SecondaryButtonStyle(tint: Brand.primary, compact: true))
                Spacer()
                if organizer {
                    if !archived { Button("Archive", action: onArchive).buttonStyle(.small) }
                    Button("Delete", action: onDelete).buttonStyle(.smallDanger)
                } else {
                    Button("Decline", action: onDecline).buttonStyle(.smallDanger)
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
    }
}

// MARK: - Meeting details

struct MeetingDetailsView: View {
    let meetingId: String
    @EnvironmentObject var session: AppSession
    @Environment(\.dismiss) private var dismiss
    @StateObject private var state = PageState()
    @State private var response: JSON = [:]
    @State private var confirm: Confirmation?
    @State private var editing: JSON?

    private var meeting: JSON { J.objectFrom(response, ["meeting"]) }

    var body: some View {
        Page(icon: "calendar.badge.clock", title: J.text(meeting["topic"], "Meeting"),
             subtitle: "Meeting details, invitees and occurrences.",
             methods: ["meetings.viewMeeting", "meetings.archiveMeeting", "meetings.deleteMeeting",
                       "meetings.cancelMeeting", "meetings.updateOccurrence", "meetings.deleteOccurrence"],
             refresh: load) {
            StatusArea(state: state)
            if response.isEmpty && state.loading { LoadingRow() }
            if !response.isEmpty {
                details
                tools
                attendees
                occurrences
            }
        }
        .navigationTitle("Meeting")
        .confirmation($confirm)
        .sheet(item: Binding(get: { editing.map { Item(id: J.text($0["occurrence_id"]), json: $0) } }, set: { editing = $0?.json })) { item in
            OccurrenceEditor(meetingId: meetingId, occurrence: item.json, timezone: J.text(meeting["timezone"], "UTC")) {
                editing = nil
                Task { await load() }
            }
        }
        .task { await load() }
    }

    private var details: some View {
        let organizer = isOrganizer(meeting)
        return Card(title: "Details") {
            KeyValueRow("Meeting ID", meetingId, mono: true)
            KeyValueRow("Starts", Dates.when(J.first(meeting, ["meeting_at", "start_time"])))
            KeyValueRow("Duration", Dates.duration(meeting["duration"]))
            KeyValueRow("Time zone", J.text(meeting["timezone"]))
            KeyValueRow("Passcode", J.text(meeting["passcode"]), mono: true)
            KeyValueRow("Agenda", J.text(J.first(meeting, ["agenda", "meeting_agenda"])))
            KeyValueRow("Recurring", J.bool(meeting["is_recurring"]) ? J.text(J.first(meeting, ["recurrence_type", "recurring_type"]), "Yes") : "No")
            KeyValueRow("You are", organizer ? "Organizer" : "Invited")
            Button("Join") { session.requestJoin(JoinRequest(meetingId: meetingId)) }.buttonStyle(.primary)
            HStack {
                if organizer {
                    Button("Edit") {
                        session.editMeetingId = meetingId
                        session.selectedTab = .schedule
                    }
                    .buttonStyle(.secondary)
                    Button("Archive") { archive() }.buttonStyle(.secondary)
                    Button("Delete") { delete() }.buttonStyle(SecondaryButtonStyle(tint: Brand.Tone.danger.foreground))
                } else {
                    Button("Decline") { decline() }.buttonStyle(SecondaryButtonStyle(tint: Brand.Tone.danger.foreground))
                }
            }
        }
    }

    /// Meeting tools from meeting.settings; a missing key means on.
    private var tools: some View {
        let settings = J.object(meeting["settings"])
        let rows = [("Whiteboard", "WHITE_BOARD"), ("LivePad", "LIVEPAD"), ("Presentation mode", "PRESENTATION_MODE"),
                    ("Share audio", "SHARE_AUDIO"), ("Share video", "SHARE_VIDEO")]
        return Card(title: "Meeting tools") {
            ForEach(rows, id: \.1) { label, key in
                let value = settings[key]
                KeyValueRow(label, value == nil || value is NSNull || J.bool(value) ? "On" : "Off")
            }
        }
    }

    private var attendees: some View {
        let people = J.list(response, ["meeting_attendees"])
        return Card(title: "Invitees") {
            if people.isEmpty {
                Text("Nobody is invited yet.").font(.subheadline).foregroundColor(Brand.muted)
            }
            ForEach(J.items(people, idKeys: ["id", "email"])) { person in
                HStack {
                    VStack(alignment: .leading) {
                        Text(J.personName(person.json)).font(.subheadline.weight(.semibold))
                        Text(J.text(person["email"], "")).font(.caption).foregroundColor(Brand.muted)
                    }
                    Spacer()
                    Badge(J.bool(person["is_host"]) ? "Moderator" : "Participant", tone: J.bool(person["is_host"]) ? .success : .muted)
                }
            }
        }
    }

    @ViewBuilder
    private var occurrences: some View {
        let list = J.list(response, ["occurrences"])
        if isOrganizer(meeting) && (J.bool(meeting["is_recurring"]) || list.count > 1) {
            Card(title: "Occurrences") {
                if list.isEmpty { Text("No occurrences left.").font(.subheadline).foregroundColor(Brand.muted) }
                ForEach(J.items(list, idKeys: ["occurrence_id", "id"])) { occurrence in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(Dates.when(J.first(occurrence.json, ["meeting_at", "start_time"]))).font(.subheadline.weight(.semibold))
                        HStack {
                            Button("Edit this occurrence") { editing = occurrence.json }.buttonStyle(.small)
                            Button("Delete this occurrence") { deleteOccurrence(occurrence.json) }.buttonStyle(.smallDanger)
                        }
                    }
                    Divider()
                }
            }
        }
    }

    private func load() async {
        let params: JSON = ["meeting_id": meetingId]
        await state.load {
            response = try await session.run("meetings.viewMeeting", params) { try await $0.meetings.viewMeeting(params) }
        }
    }

    private func archive() {
        confirm = Confirmation(title: "Archive this meeting?", message: "It moves to the Archived list.", action: "Archive", destructive: false) {
            let params: JSON = ["id": meeting["id"] ?? "", "meeting_id": meetingId]
            await state.act("Meeting archived.") { try await session.run("meetings.archiveMeeting", params) { try await $0.meetings.archiveMeeting(params) } }
        }
    }

    private func delete() {
        confirm = Confirmation(title: "Delete meeting?", message: "Deletes \(meetingId) and all its occurrences. This cannot be undone.", action: "Delete") {
            let params: JSON = ["meeting_id": meetingId]
            do {
                try await session.run("meetings.deleteMeeting", params) { try await $0.meetings.deleteMeeting(params) }
                dismiss()
            } catch {
                state.problem = Problem(error)
            }
        }
    }

    private func decline() {
        confirm = Confirmation(title: "Decline this meeting?", message: "Tells the organizer you won't attend.", action: "Decline") {
            let params: JSON = ["meeting_id": meetingId]
            await state.act("Meeting declined.") { try await session.run("meetings.cancelMeeting", params) { try await $0.meetings.cancelMeeting(params) } }
        }
    }

    private func deleteOccurrence(_ occurrence: JSON) {
        confirm = Confirmation(title: "Delete this occurrence?", message: "Removes this date from the series. The other occurrences stay.", action: "Delete") {
            let params: JSON = ["meeting_id": meetingId, "occurrence_id": J.first(occurrence, ["occurrence_id", "id"]) ?? ""]
            await state.act("Occurrence deleted.") { try await session.run("meetings.deleteOccurrence", params) { try await $0.meetings.deleteOccurrence(params) } }
            await load()
        }
    }
}

/// Moves one occurrence of a series (meetings.updateOccurrence).
struct OccurrenceEditor: View {
    let meetingId: String
    let occurrence: JSON
    let timezone: String
    let done: () -> Void
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var date = Date()

    var body: some View {
        NavigationView {
            Form {
                if let problem = state.problem { AlertBanner(problem) }
                DatePicker("Starts", selection: $date)
                Text("Time zone: \(timezone)").foregroundColor(Brand.muted)
            }
            .navigationTitle("Edit occurrence")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: done) }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        Task {
                            let params: JSON = [
                                "meeting_id": meetingId, "occurrence_id": J.first(occurrence, ["occurrence_id", "id"]) ?? "",
                                "meeting_date": Dates.format(date, "dd-MM-yyyy"), "meeting_time": Dates.format(date, "hh:mm"),
                                "meeting_meridiem": Dates.format(date, "a"), "timezone": timezone,
                            ]
                            await state.act("Occurrence updated.") {
                                try await session.run("meetings.updateOccurrence", params) { try await $0.meetings.updateOccurrence(params) }
                            }
                            if state.problem == nil { done() }
                        }
                    }
                }
            }
        }
        .onAppear { date = Dates.parse(J.first(occurrence, ["meeting_at", "start_time"])) ?? Date() }
    }
}
