//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import AVKit
import SwiftUI

// MARK: - Recordings

struct RecordingsView: View {
    static let storages = [("Local", "Meet Hour cloud"), ("Dropbox", "Dropbox"), ("OneDrive", "OneDrive"), ("Custom", "Custom storage")]

    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var rows: [Item] = []
    @State private var page = 1
    @State private var totalPages = 1
    @State private var storage = "Local"
    @State private var playing: URL?
    @State private var confirm: Confirmation?

    var body: some View {
        Page(icon: "film", title: "Recordings", subtitle: "Cloud recordings of your meetings.",
             methods: ["recordings.listRecordings", "recordings.getRecording", "recordings.deleteRecording", "storage.saveDefaultStorage"],
             refresh: { await load(reset: true) }) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                Card(title: "Default storage") {
                    Text("Where new recordings are saved.").font(.caption).foregroundColor(Brand.muted)
                    Picker("Default storage", selection: $storage) {
                        ForEach(Self.storages, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    .pickerStyle(.segmented)
                    Button("Save") { saveStorage() }.buttonStyle(.secondary)
                }
                Card(padding: 0) {
                    if rows.isEmpty && state.loading { LoadingRow() }
                    if rows.isEmpty && !state.loading { EmptyState(text: "No recordings yet. Record a meeting to see it here.", icon: "film") }
                    ForEach(rows) { row in
                        recordingRow(row)
                        Divider()
                    }
                    if page < totalPages {
                        Button("Load more (page \(page + 1) of \(totalPages))") { page += 1; Task { await load() } }
                            .buttonStyle(.secondary).padding(16)
                    }
                }
            }
        }
        .confirmation($confirm)
        .sheet(item: Binding(get: { playing.map { Item(id: $0.absoluteString, json: [:]) } }, set: { playing = $0.flatMap { URL(string: $0.id) } })) { item in
            VideoPlayer(player: AVPlayer(url: URL(string: item.id)!)).ignoresSafeArea()
        }
        .task(id: session.isConnected) { await load(reset: true) }
    }

    private func recordingRow(_ row: Item) -> some View {
        let url = J.text(J.first(row.json, ["recording_path", "video_share_url", "download_url"]), "")
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(J.text(J.first(row.json, ["recording_name", "topic", "meeting_name"]))).font(.subheadline.weight(.semibold))
                Spacer()
                Badge(J.text(J.first(row.json, ["recording_type", "storage", "_storage"]), "Meet Hour"), tone: .muted)
            }
            Text([Dates.when(J.first(row.json, ["recording_date", "created_at"])), J.text(J.first(row.json, ["recording_size", "size"]), ""),
                  Dates.duration(J.first(row.json, ["duration", "recording_duration"]))].filter { !$0.isEmpty && $0 != "—" }.joined(separator: " · "))
                .font(.caption).foregroundColor(Brand.muted)
            HStack {
                Button("Play") { play(row) }.buttonStyle(.small)
                if let link = URL(string: url), !url.isEmpty {
                    Link("Download", destination: link).font(.caption.weight(.semibold))
                }
                Spacer()
                Button("Delete") { delete(row) }.buttonStyle(.smallDanger)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
    }

    private func load(reset: Bool = false) async {
        guard session.isConnected else { return }
        if reset { page = 1; rows = [] }
        let params: JSON = ["limit": 20, "page": page, "filter_by": "Local"]
        await state.load {
            let response = try await session.run("recordings.listRecordings", params) { try await $0.recordings.listRecordings(params) }
            var seen = Set(rows.map(\.id))
            for key in ["meethour_recordings", "dropbox_recordings", "onedrive_recordings", "custom_recordings", "recordings"] {
                for item in J.items(J.list(response, [key]), idKeys: ["recording_id", "id"]) where seen.insert(item.id).inserted {
                    var json = item.json
                    if json["recording_type"] == nil { json["_storage"] = key.replacingOccurrences(of: "_recordings", with: "") }
                    rows.append(Item(id: item.id, json: json))
                }
            }
            totalPages = J.int(response["total_pages"]) ?? 1
        }
    }

    private func play(_ row: Item) {
        let params: JSON = ["recording_id": Int(row.id) ?? row.id]
        Task {
            await state.load {
                let response = try await session.run("recordings.getRecording", params) { try await $0.recordings.getRecording(params) }
                let recording = J.objectFrom(response, ["recording"])
                let link = J.text(J.first(recording, ["recording_path", "video_share_url", "download_url", "url"]) ?? J.first(row.json, ["recording_path", "video_share_url"]), "")
                guard let url = URL(string: link), !link.isEmpty else { throw TokenBackendClient.Failure(errorDescription: "This recording has no playable link.") }
                playing = url
            }
        }
    }

    private func delete(_ row: Item) {
        confirm = Confirmation(title: "Delete recording?", message: "Deletes \(J.text(row["recording_name"], "this recording")) from storage. This cannot be undone.", action: "Delete") {
            let params: JSON = ["recording_id": Int(row.id) ?? row.id]
            await state.act("Recording deleted.") { try await session.run("recordings.deleteRecording", params) { try await $0.recordings.deleteRecording(params) } }
            await load(reset: true)
        }
    }

    private func saveStorage() {
        let params: JSON = ["default_recording_storage": storage]
        Task {
            await state.act("New recordings go to \(storage).") {
                try await session.run("storage.saveDefaultStorage", params) { try await $0.storage.saveDefaultStorage(params) }
            }
        }
    }
}

// MARK: - Transcriptions

struct TranscriptionsView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var quota: JSON = [:]
    @State private var rows: [Item] = []

    var body: some View {
        Page(icon: "text.quote", title: "Transcriptions", subtitle: "Meeting transcripts and your transcription quota.",
             methods: ["recordings.getTranscriptionQuota", "recordings.listTranscriptions", "recordings.viewTranscription"], refresh: load) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                HStack(spacing: 10) {
                    StatTile(label: "Used (min)", value: J.text(J.first(quota, ["used_min", "used_minutes", "used"]), "0"))
                    StatTile(label: "Quota (min)", value: J.text(J.first(quota, ["max_transcription_min", "total_minutes", "total"])))
                    StatTile(label: "Left (min)", value: J.text(J.first(quota, ["remaining_min", "remaining_minutes", "remaining"])))
                }
                Card(padding: 0) {
                    if rows.isEmpty && !state.loading { EmptyState(text: "No transcripts yet. Turn on transcription in a meeting to get one.", icon: "text.quote") }
                    ForEach(rows) { row in
                        NavigationLink { TranscriptView(id: row.id) } label: {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(J.text(J.first(row.json, ["topic", "meeting_name", "meeting_id"]))).font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
                                    Text("\(Dates.when(J.first(row.json, ["created_at", "date"]))) · \(J.text(row["language"], ""))").font(.caption).foregroundColor(Brand.muted)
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
        .task(id: session.isConnected) { await load() }
    }

    private func load() async {
        guard session.isConnected else { return }
        await state.load {
            let q = try await session.run("recordings.getTranscriptionQuota") { try await $0.recordings.getTranscriptionQuota() }
            quota = J.objectFrom(q, ["quota", "data"])
            let params: JSON = ["limit": 20, "page": 1]
            let list = try await session.run("recordings.listTranscriptions", params) { try await $0.recordings.listTranscriptions(params) }
            rows = J.items(J.list(list, ["transcriptions"]), idKeys: ["transcription_id", "id"])
        }
    }
}

struct TranscriptView: View {
    let id: String
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var transcript: JSON = [:]

    var body: some View {
        let lines = J.list(transcript, ["transcript", "segments", "lines"])
        Page(icon: "text.quote", title: "Transcript #\(id)", subtitle: "Who said what, and when.", methods: ["recordings.viewTranscription"]) {
            StatusArea(state: state)
            Card {
                if lines.isEmpty {
                    CodeBlock(text: J.pretty(transcript))
                }
                ForEach(J.items(lines)) { line in
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(J.text(J.first(line.json, ["speaker", "name", "participant"]), "")) \(J.text(J.first(line.json, ["time", "start", "timestamp"]), ""))")
                            .font(.caption.weight(.semibold)).foregroundColor(Brand.muted)
                        Text(J.text(J.first(line.json, ["text", "content"]), "")).font(.subheadline)
                    }
                }
            }
        }
        .task {
            let params: JSON = ["transcription_id": Int(id) ?? id]
            await state.load {
                let response = try await session.run("recordings.viewTranscription", params) { try await $0.recordings.viewTranscription(params) }
                transcript = J.objectFrom(response, ["transcription"])
            }
        }
    }
}

// MARK: - Analytics

struct AnalyticsView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var from = Calendar.current.date(byAdding: .day, value: -30, to: Date())!
    @State private var to = Date()
    @State private var usage: JSON = [:]
    @State private var usageProblem: Problem?
    @State private var rows: [Item] = []
    @State private var feedback: [Item] = []
    @State private var feedbackProblem: Problem?

    var body: some View {
        Page(icon: "chart.bar", title: "Analytics", subtitle: "How your meetings are used.",
             methods: ["analytics.usageAnalytics", "analytics.listAnalytics", "analytics.meetingAnalytics",
                       "analytics.meetingAnalyticsV13", "analytics.meetingFeedback"], refresh: load) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                Card(title: "Date range") {
                    DatePicker("From", selection: $from, displayedComponents: .date)
                    DatePicker("To", selection: $to, displayedComponents: .date)
                    Button("Show") { Task { await load() } }.buttonStyle(.secondary)
                }
                StatusArea(state: state)
                if let usageProblem { AlertBanner(usageProblem) }
                HStack(spacing: 10) {
                    StatTile(label: "Meetings", value: J.text(J.first(usage, ["total_meetings", "meetings", "meetings_count"]), "0"))
                    StatTile(label: "Minutes", value: J.text(J.first(usage, ["total_minutes", "minutes", "meeting_minutes"]), "0"))
                    StatTile(label: "Participants", value: J.text(J.first(usage, ["total_participants", "participants", "participants_count"]), "0"))
                }
                Card(title: "Meetings", padding: 0) {
                    if rows.isEmpty && !state.loading { EmptyState(text: "No meeting analytics yet.", icon: "chart.bar") }
                    ForEach(rows) { row in
                        NavigationLink { MeetingAnalyticsView(meetingId: J.text(row["meeting_id"], "")) } label: {
                            HStack {
                                VStack(alignment: .leading) {
                                    Text(J.text(J.first(row.json, ["topic", "meeting_name", "meeting_id"]))).font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
                                    Text("\(Dates.when(J.first(row.json, ["meeting_date", "start_time", "meeting_at", "date"]))) · \(J.text(J.first(row.json, ["participants", "participants_count", "total_participants"]), "0")) participants")
                                        .font(.caption).foregroundColor(Brand.muted)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").font(.caption).foregroundColor(Brand.placeholder)
                            }
                            .padding(.horizontal, 16).padding(.vertical, 10)
                        }
                        Divider()
                    }
                }
                Card(title: "Feedback", padding: 0) {
                    if let feedbackProblem { AlertBanner(feedbackProblem).padding(16) }
                    if feedback.isEmpty && feedbackProblem == nil { EmptyState(text: "No ratings in this range.", icon: "star") }
                    ForEach(feedback) { row in
                        HStack {
                            Text(J.text(J.first(row.json, ["topic", "meeting_name", "meeting_id"]))).font(.subheadline)
                            Spacer()
                            Badge("★ \(J.text(J.first(row.json, ["rating", "ratings", "star"]), "—"))", tone: .warning)
                        }
                        .padding(.horizontal, 16).padding(.vertical, 8)
                        Divider()
                    }
                }
            }
        }
        .task(id: session.isConnected) { await load() }
    }

    private func load() async {
        guard session.isConnected else { return }
        let range: JSON = ["from_date": Dates.format(from, "yyyy-MM-dd"), "to_date": Dates.format(to, "yyyy-MM-dd")]
        usageProblem = nil
        feedbackProblem = nil
        await state.load {
            // Usage analytics and feedback need a higher plan: their messages are shown next to them, not as page errors.
            do {
                let response = try await session.run("analytics.usageAnalytics", range) { try await $0.analytics.usageAnalytics(range) }
                usage = J.objectFrom(response, ["usage", "data"])
            } catch { usageProblem = Problem(error) }
            let params: JSON = ["limit": 20, "page": 1]
            let list = try await session.run("analytics.listAnalytics", params) { try await $0.analytics.listAnalytics(params) }
            rows = J.items(J.list(list, ["meeting_analytics", "analytics", "meetings"]), idKeys: ["meeting_id", "id"])
            var feedbackParams = range
            feedbackParams["limit"] = 20
            feedbackParams["page"] = 1
            do {
                let response = try await session.run("analytics.meetingFeedback", feedbackParams) { try await $0.analytics.meetingFeedback(feedbackParams) }
                feedback = J.items(J.list(response, ["feedback", "ratings", "meeting_feedback", "feedbacks"]))
            } catch { feedbackProblem = Problem(error) }
        }
    }
}

/// Per-meeting analytics from v1.2 and v1.3, as returned.
struct MeetingAnalyticsView: View {
    let meetingId: String
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var v12: JSON?
    @State private var v13: JSON?

    var body: some View {
        Page(icon: "chart.xyaxis.line", title: meetingId, subtitle: "Analytics of one meeting.",
             methods: ["analytics.meetingAnalytics", "analytics.meetingAnalyticsV13"]) {
            StatusArea(state: state)
            Card(title: "meetingAnalytics (v1.2)") { CodeBlock(text: v12.map { J.pretty($0) } ?? "…") }
            Card(title: "meetingAnalyticsV13 (v1.3)") { CodeBlock(text: v13.map { J.pretty($0) } ?? "…") }
        }
        .task {
            let params: JSON = ["meeting_id": meetingId]
            await state.load {
                v12 = try await session.run("analytics.meetingAnalytics", params) { try await $0.analytics.meetingAnalytics(params) }
                v13 = try await session.run("analytics.meetingAnalyticsV13", params) { try await $0.analytics.meetingAnalyticsV13(params) }
            }
        }
    }
}
