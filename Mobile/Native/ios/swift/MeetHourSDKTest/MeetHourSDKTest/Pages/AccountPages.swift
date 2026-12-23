//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import MeetHourAPI
import SwiftUI

// MARK: - Subscription

struct SubscriptionView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var subscription: JSON = [:]
    @State private var features: JSON = [:]
    @State private var subscriptions: [Item] = []
    @State private var refund: JSON?
    @State private var licences = 1
    @State private var pauseMonths = 1
    @State private var switchTo = ""
    @State private var confirm: Confirmation?

    var body: some View {
        Page(icon: "creditcard", title: "Subscription", subtitle: "Your plan, licences and billing.",
             methods: ["subscriptions.mySubscription", "account.getCurrentSubscriptionFeatures", "subscriptions.listUserSubscriptions",
                       "subscriptions.refundPreview", "subscriptions.updateLicenceQuantity", "subscriptions.pauseSubscription",
                       "subscriptions.resumeSubscription", "subscriptions.cancelSubscription", "subscriptions.cancelScheduledChange",
                       "subscriptions.switchSubscription"], refresh: load) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                plan
                actions
                if subscriptions.count > 1 { switcher }
                if let refund { Card(title: "Refund preview") { CodeBlock(text: J.pretty(refund)) } }
            }
        }
        .confirmation($confirm)
        .task(id: session.isConnected) { await load() }
    }

    private var plan: some View {
        let s = subscription
        return Card(title: J.text(J.first(s, ["plan_name", "name", "plan"]), "Plan"),
                    trailing: AnyView(Badge(J.text(J.first(s, ["status", "subscription_status"]), "—"), tone: .success))) {
            KeyValueRow("Subscription ID", J.text(J.first(s, ["subscription_id", "id"])), mono: true)
            KeyValueRow("Licences", J.text(J.first(s, ["quantity", "licence_quantity", "licenses", "total_licenses"])))
            KeyValueRow("Renews", J.text(J.first(s, ["next_billing_date", "renews_at", "end_date", "expiry_date"])))
            KeyValueRow("Price", J.text(J.first(s, ["price", "amount"])))
            if !features.isEmpty {
                Text("Features").font(.subheadline.weight(.semibold)).padding(.top, 4)
                ForEach(features.keys.sorted(), id: \.self) { key in
                    KeyValueRow(key.replacingOccurrences(of: "_", with: " "), J.text(features[key]))
                }
            }
        }
    }

    private var actions: some View {
        Card(title: "Change the subscription") {
            AlertBanner("These change your real billing. Each asks first and says what happens.", tone: .warning)
            Stepper("Licences: \(licences)", value: $licences, in: 1...500)
            Button("Update licence quantity") {
                ask("Change licences to \(licences)?", "Billing changes from the next invoice (prorated by Stripe).", "Update") {
                    let params: JSON = ["qty": licences]
                    try await session.run("subscriptions.updateLicenceQuantity", params) { try await $0.subscriptions.updateLicenceQuantity(params) }
                }
            }
            .buttonStyle(.secondary)
            Stepper("Pause for \(pauseMonths) month(s)", value: $pauseMonths, in: 1...3)
            HStack {
                Button("Pause") {
                    ask("Pause for \(pauseMonths) month(s)?", "No charges while paused; meetings need an active plan.", "Pause") {
                        let params: JSON = ["months": pauseMonths]
                        try await session.run("subscriptions.pauseSubscription", params) { try await $0.subscriptions.pauseSubscription(params) }
                    }
                }
                .buttonStyle(.secondary)
                Button("Resume") {
                    ask("Resume the subscription?", "Billing starts again today.", "Resume", destructive: false) {
                        try await session.run("subscriptions.resumeSubscription") { try await $0.subscriptions.resumeSubscription() }
                    }
                }
                .buttonStyle(.secondary)
            }
            Button("Cancel scheduled change") {
                ask("Cancel the scheduled change?", "The plan stays as it is now.", "Cancel change", destructive: false) {
                    try await session.run("subscriptions.cancelScheduledChange") { try await $0.subscriptions.cancelScheduledChange() }
                }
            }
            .buttonStyle(.secondary)
            Button("Cancel subscription") {
                ask("Cancel the subscription?", "It ends at the end of the current term. You keep access until then.", "Cancel subscription") {
                    let params: JSON = ["cancel_type": "end_of_term"]
                    try await session.run("subscriptions.cancelSubscription", params) { try await $0.subscriptions.cancelSubscription(params) }
                }
            }
            .buttonStyle(SecondaryButtonStyle(tint: Brand.Tone.danger.foreground))
        }
    }

    private var switcher: some View {
        Card(title: "Switch subscription") {
            Picker("Subscription", selection: $switchTo) {
                ForEach(subscriptions) { sub in
                    Text("\(J.text(J.first(sub.json, ["plan_name", "name"]))) (\(J.text(sub["status"], "")))").tag(sub.id)
                }
            }
            .pickerStyle(.menu)
            .menuRow("Subscription")
            Button("Switch") {
                ask("Switch the active subscription?", "Pages then show the other subscription's data.", "Switch", destructive: false) {
                    let params: JSON = ["subscription_id": Int(switchTo) ?? switchTo]
                    try await session.run("subscriptions.switchSubscription", params) { try await $0.subscriptions.switchSubscription(params) }
                }
            }
            .buttonStyle(.secondary)
        }
    }

    private func ask(_ title: String, _ message: String, _ action: String, destructive: Bool = true, _ work: @escaping () async throws -> Void) {
        confirm = Confirmation(title: title, message: message, action: action, destructive: destructive) {
            await state.act("Done.") { try await work() }
            await load()
        }
    }

    private func load() async {
        guard session.isConnected else { return }
        let notice = state.notice
        await state.load {
            let mine = try await session.run("subscriptions.mySubscription") { try await $0.subscriptions.mySubscription() }
            subscription = J.objectFrom(mine, ["subscription", "data"])
            licences = J.int(J.first(subscription, ["quantity", "licence_quantity", "licenses", "total_licenses"])) ?? licences
            if let response = try? await session.run("account.getCurrentSubscriptionFeatures", [:], { try await $0.account.getCurrentSubscriptionFeatures() }) {
                features = J.objectFrom(response, ["features", "data"]).filter { !($0.value is [Any]) && !($0.value is JSON) }
            }
            if let response = try? await session.run("subscriptions.listUserSubscriptions", [:], { try await $0.subscriptions.listUserSubscriptions() }) {
                subscriptions = J.items(J.list(response, ["subscriptions", "user_subscriptions"]), idKeys: ["subscription_id", "id"])
                if switchTo.isEmpty { switchTo = subscriptions.first?.id ?? "" }
            }
            refund = try? await session.run("subscriptions.refundPreview") { try await $0.subscriptions.refundPreview() }
        }
        state.notice = notice
    }
}

// MARK: - Notifications

struct NotificationsView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var rows: [Item] = []
    @State private var email = true
    @State private var push = true
    @State private var sms = false
    @State private var participantEmail = true

    var body: some View {
        let unread = rows.filter { !isRead($0.json) }.count
        Page(icon: "bell", title: "Notifications", subtitle: "What Meet Hour has told you.",
             methods: ["notifications.notificationCentre", "notifications.markNotificationsRead", "notifications.saveNotificationSettings"],
             refresh: load) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                StatusArea(state: state)
                Card(title: "Inbox", trailing: AnyView(HStack {
                    if unread > 0 { Badge("\(unread) unread", tone: .warning) }
                    Button("Mark all read") { markRead(ids: []) }.buttonStyle(.small).disabled(unread == 0)
                })) {
                    if rows.isEmpty && !state.loading { EmptyState(text: "Nothing new. Meet Hour tells you here about meetings, recordings and billing.", icon: "bell.slash") }
                    ForEach(rows) { row in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(J.text(J.first(row.json, ["title", "subject", "type"]))).font(.subheadline.weight(.semibold))
                                Spacer()
                                if !isRead(row.json) { Badge("Unread", tone: .warning) }
                            }
                            if let body = J.first(row.json, ["message", "body", "description"]) { Text(J.text(body)).font(.subheadline).foregroundColor(Brand.text) }
                            HStack {
                                Text(Dates.when(J.first(row.json, ["created_at", "date"]))).font(.caption).foregroundColor(Brand.muted)
                                Spacer()
                                if !isRead(row.json), let id = J.int(row["id"]) {
                                    Button("Mark read") { markRead(ids: [id]) }.buttonStyle(.small)
                                }
                            }
                        }
                        Divider()
                    }
                }
                Card(title: "Settings") {
                    Toggle("E-mail notifications", isOn: $email)
                    Toggle("Push notifications", isOn: $push)
                    Toggle("SMS notifications", isOn: $sms)
                    Toggle("E-mail me when participants join", isOn: $participantEmail)
                    Button("Save settings") { saveSettings() }.buttonStyle(.primary)
                }
                .tint(Brand.primary)
            }
        }
        .task(id: session.isConnected) { await load() }
    }

    private func isRead(_ row: JSON) -> Bool { J.bool(J.first(row, ["is_read", "read"])) || row["read_at"].map { !($0 is NSNull) } == true }

    private func load() async {
        guard session.isConnected else { return }
        let params: JSON = ["limit": 50, "page": 1]
        await state.load {
            let response = try await session.run("notifications.notificationCentre", params) { try await $0.notifications.notificationCentre(params) }
            rows = J.items(J.list(response, ["notifications"]))
        }
    }

    private func markRead(ids: [Int]) {
        let params: JSON = ["ids": ids, "all": ids.isEmpty ? 1 : 0]
        Task {
            await state.act("Marked as read.") {
                try await session.run("notifications.markNotificationsRead", params) { try await $0.notifications.markNotificationsRead(params) }
            }
            await load()
        }
    }

    private func saveSettings() {
        let params: JSON = ["email_notification": email ? 1 : 0, "push_notification": push ? 1 : 0, "sms_notification": sms ? 1 : 0,
                            "participant_notify_email": participantEmail ? 1 : 0]
        Task {
            await state.act("Notification settings saved.") {
                try await session.run("notifications.saveNotificationSettings", params) { try await $0.notifications.saveNotificationSettings(params) }
            }
        }
    }
}

// MARK: - Webhooks

struct WebhooksView: View {
    @EnvironmentObject var session: AppSession
    @StateObject private var state = PageState()
    @State private var events: [Item] = []

    var body: some View {
        let backend = TokenBackendClient(baseURL: session.backendURL)
        Page(icon: "point.3.connected.trianglepath.dotted", title: "Webhooks", subtitle: "Events Meet Hour sends to this example.",
             methods: ["GET {backend}/webhooks/events (the backend checks X-Signature with the SDK's verifySignature and parseEvent)"],
             refresh: load) {
            Card(title: "Receiver") {
                Text("A phone can't receive webhooks, so your backend does and checks the X-Signature header. Paste its URL in the Meet Hour portal under Developers > Webhook Setup:")
                    .font(.subheadline).foregroundColor(Brand.muted)
                Text(backend.webhookReceiverURL).font(.system(.subheadline, design: .monospaced)).textSelection(.enabled)
                HStack {
                    CopyButton(value: backend.webhookReceiverURL)
                    Button("Refresh") { Task { await load() } }.buttonStyle(.small)
                }
            }
            StatusArea(state: state)
            Card(title: "Last \(events.count) events", padding: 0) {
                if events.isEmpty && !state.loading { EmptyState(text: "No events yet. Join or leave a meeting, or save a recording, to get one.", icon: "dot.radiowaves.left.and.right") }
                ForEach(events) { event in
                    DisclosureGroup {
                        CodeBlock(text: J.pretty(event["payload"]))
                    } label: {
                        VStack(alignment: .leading, spacing: 3) {
                            HStack {
                                Text(J.text(event["type"])).font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
                                Spacer()
                                Badge(J.text(event["signature"]), tone: J.bool(event["verified"]) ? .success : J.text(event["signature"]) == "invalid" ? .danger : .muted)
                            }
                            Text("\(J.text(event["id"], "")) · \(Dates.when(event["receivedAt"]))").font(.caption).foregroundColor(Brand.muted)
                        }
                    }
                    .padding(.horizontal, 16).padding(.vertical, 8)
                    Divider()
                }
            }
        }
        .task { await load() }
    }

    private func load() async {
        await state.load {
            events = J.items(try await TokenBackendClient(baseURL: session.backendURL).webhookEvents(), idKeys: ["id", "receivedAt"])
        }
    }
}

// MARK: - API Explorer

struct ApiExplorerView: View {
    @EnvironmentObject var session: AppSession
    @State private var name = "upcomingMeetings"
    @State private var bodyText = "{}"
    @State private var result: (ok: Bool, status: String, text: String)?
    @State private var sending = false

    private var endpoint: MeetHourEndpoint? { MeetHourClient.endpoints.first { $0.name == name } }

    var body: some View {
        Page(icon: "curlybraces", title: "API Explorer", subtitle: "Call any endpoint and see the raw request and response.",
             methods: ["client.call(name, params) for any of the \(MeetHourClient.endpoints.count) endpoints"]) {
            if !session.isConnected {
                ConnectFirstCard()
            } else {
                Card {
                    Picker("Endpoint", selection: $name) {
                        ForEach(MeetHourClient.endpointNamesByModule.keys.sorted(), id: \.self) { module in
                            Section(module) {
                                ForEach(MeetHourClient.endpointNamesByModule[module] ?? [], id: \.self) { Text("\(module).\($0)").tag($0) }
                            }
                        }
                    }
                    .pickerStyle(.menu)
            .menuRow("Endpoint")
                    if let endpoint {
                        Text("\(endpoint.http) /\(endpoint.versioned ? "api/v1.2/" : "")\(endpoint.path)").font(.system(.caption, design: .monospaced)).foregroundColor(Brand.muted)
                        Text(endpoint.optional.isEmpty ? "No optional fields." : "Optional: \(endpoint.optional.joined(separator: ", "))")
                            .font(.caption).foregroundColor(Brand.muted)
                        if let pending = endpoint.pending { Badge("Needs \(pending)", tone: .warning) }
                    }
                    Text("JSON body").font(.caption.weight(.semibold)).foregroundColor(Brand.muted)
                    TextEditor(text: $bodyText)
                        .font(.system(.footnote, design: .monospaced))
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .frame(minHeight: 140)
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Brand.border))
                        .accessibilityLabel("JSON body")
                    Button(sending ? "Sending…" : "Send") { Task { await send() } }.buttonStyle(.primary).disabled(sending)
                }
                if let result {
                    Card(title: "Response", trailing: AnyView(Badge(result.status, tone: result.ok ? .success : .danger))) {
                        CodeBlock(text: result.text)
                    }
                }
            }
        }
        .onChange(of: name) { _ in prefill() }
        .onAppear { prefill() }
    }

    private func prefill() {
        let sample = Dictionary(uniqueKeysWithValues: (endpoint?.required ?? []).map { ($0, "") })
        bodyText = J.pretty(sample)
        result = nil
    }

    private func send() async {
        guard let endpoint else { return }
        if endpoint.module == "auth" && endpoint.name != "forgotPassword" {
            result = (false, "refused", "\(endpoint.name) runs on your backend (POST {backend}/token): the app never holds the client secret.")
            return
        }
        let params: JSON
        do {
            let parsed = bodyText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? [:] : try JSONSerialization.jsonObject(with: Data(bodyText.utf8))
            guard let dict = parsed as? JSON else { throw TokenBackendClient.Failure(errorDescription: "The body must be a JSON object.") }
            params = dict
        } catch {
            result = (false, "invalid", "The body is not valid JSON: \(error.localizedDescription)")
            return
        }
        sending = true
        defer { sending = false }
        do {
            if endpoint.returnsText {
                let text = try await session.runText("\(endpoint.module).\(endpoint.name)", params) { try await $0.callText(endpoint.name, params) }
                result = (true, "200", text)
            } else {
                let json = try await session.run("\(endpoint.module).\(endpoint.name)", params) { try await $0.call(endpoint.name, params) }
                result = (true, "200", J.pretty(json))
            }
        } catch let error as MeetHourAPIError {
            result = (false, "\(error.status)", error.body.map { J.pretty($0) } ?? error.rawBody)
        } catch {
            result = (false, "error", Problem(error).message)
        }
    }
}
