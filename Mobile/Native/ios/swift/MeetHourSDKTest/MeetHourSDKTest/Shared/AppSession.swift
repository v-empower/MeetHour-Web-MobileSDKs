//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import Foundation
import MeetHourAPI

/// One SDK call, kept for the "API calls on this page" panel.
struct ApiCall: Identifiable {
    let id = UUID()
    let method: String
    let request: JSON
    let response: String
    let failed: Bool
    let at = Date()
}

/// A join another screen asked for (a meeting in the list, a webinar role link). The Join tab reads and clears it.
struct JoinRequest: Equatable {
    let meetingId: String
    var jwt: String?
    var pcode: String?
    var label: String?
}

enum AppTab: Hashable {
    case home, meetings, schedule, join, more
}

/// App-wide state: the token backend, the Meet Hour client, the last SDK calls and cross-tab navigation.
///
/// The app never holds the client secret or the account password. It asks your backend for an access token
/// (`POST {backend}/token`) and keeps it in memory only.
@MainActor
final class AppSession: ObservableObject {
    static let shared = AppSession()

    @Published var backendURL: String
    @Published private(set) var client: MeetHourClient?
    @Published private(set) var userEmail: String?
    @Published private(set) var userName: String?
    @Published private(set) var connecting = false
    @Published private(set) var connectError: String?
    @Published private(set) var userDetailsError: String?
    @Published private(set) var calls: [ApiCall] = []
    @Published var selectedTab: AppTab = .home
    @Published var pendingJoin: JoinRequest?
    /// Set to open a meeting in the Schedule tab for editing.
    @Published var editMeetingId: String?

    /// The Meet Hour API server: MeetHourApiURL in Info.plist, or a local API set in Settings.
    @Published var apiURL: String

    var isConnected: Bool { client != nil }

    private init() {
        let info = Bundle.main.infoDictionary ?? [:]
        apiURL = UserDefaults.standard.string(forKey: "api_url") ?? info["MeetHourApiURL"] as? String ?? MeetHourClient.defaultBaseURL
        backendURL = UserDefaults.standard.string(forKey: "backend_url") ?? info["MeetHourBackendURL"] as? String ?? ""
    }

    /// Connects on launch when a backend URL is set.
    func restore() async {
        if !backendURL.isEmpty && client == nil { await connect() }
    }

    func save(backendURL backend: String, apiURL api: String) {
        backendURL = backend.trimmingCharacters(in: .whitespacesAndNewlines)
        UserDefaults.standard.set(backendURL, forKey: "backend_url")
        let server = api.trimmingCharacters(in: .whitespacesAndNewlines)
        apiURL = server.isEmpty ? MeetHourClient.defaultBaseURL : server
        UserDefaults.standard.set(apiURL, forKey: "api_url")
    }

    /// Gets an access token from the backend and reads who is signed in.
    @discardableResult
    func connect() async -> Bool {
        connecting = true
        connectError = nil
        defer { connecting = false }
        do {
            let token = try await TokenBackendClient(baseURL: backendURL).accessToken()
            let client = MeetHourClient(accessToken: token, baseURL: apiURL)
            self.client = client
            // Shows who is connected. A failure here doesn't undo the connection: the token works, and user details
            // also read billing data (on a local API without Stripe this call fails).
            do {
                let details = try await run("account.getUserDetails") { try await $0.account.getUserDetails() }
                let data = J.objectFrom(details, ["data", "user"])
                userEmail = J.text(data["email"], "")
                userName = J.text(data["name"], "")
                userDetailsError = nil
            } catch {
                userDetailsError = Problem(error).message
            }
            return true
        } catch {
            client = nil
            connectError = Problem(error).message
            return false
        }
    }

    func disconnect() {
        client = nil
        userEmail = nil
        userName = nil
        userDetailsError = nil
    }

    /// Runs one SDK call and records it. `method` is the SDK name, e.g. `meetings.viewMeeting`.
    @discardableResult
    func run(_ method: String, _ params: JSON = [:], _ call: (MeetHourClient) async throws -> JSON) async throws -> JSON {
        guard let client else { throw MeetHourUsageError("Not connected. Connect your account in Settings.") }
        do {
            let result = try await call(client)
            record(ApiCall(method: method, request: params, response: J.pretty(result), failed: false))
            return result
        } catch {
            let body = (error as? MeetHourAPIError)?.body
            record(ApiCall(method: method, request: params, response: body.map { J.pretty($0) } ?? Problem(error).message, failed: true))
            throw error
        }
    }

    /// As `run`, for the endpoint that answers with text (exportRegistrants).
    func runText(_ method: String, _ params: JSON, _ call: (MeetHourClient) async throws -> String) async throws -> String {
        guard let client else { throw MeetHourUsageError("Not connected. Connect your account in Settings.") }
        do {
            let text = try await call(client)
            record(ApiCall(method: method, request: params, response: String(text.prefix(2000)), failed: false))
            return text
        } catch {
            record(ApiCall(method: method, request: params, response: Problem(error).message, failed: true))
            throw error
        }
    }

    func requestJoin(_ request: JoinRequest) {
        pendingJoin = request
        selectedTab = .join
    }

    private func record(_ call: ApiCall) {
        calls.insert(call, at: 0)
        if calls.count > 50 { calls.removeLast(calls.count - 50) }
    }
}

/// An error as the page shows it: the API's message, and whether it is a plan limit (shown as a warning).
struct Problem: Identifiable {
    enum Kind { case danger, warning, info }

    let id = UUID()
    let message: String
    let kind: Kind
    let isNotFound: Bool

    init(_ error: Error) {
        message = MeetHourErrors.message(of: error)
        isNotFound = MeetHourErrors.isNotFound(error)
        let api = error as? MeetHourAPIError
        let plan = api?.code == "1181" || (api != nil && message.range(of: "plan|upgrade", options: [.regularExpression, .caseInsensitive]) != nil)
        kind = plan ? .warning : .danger
    }

    init(message: String, kind: Kind) {
        self.message = message
        self.kind = kind
        isNotFound = false
    }
}

/// The token backend: `POST {backend}/token` → `{"access_token": …}`, `POST {backend}/jwt` → `{"jwt", "pcode"}`,
/// `GET {backend}/webhooks/events` → `{"events": [...]}` (the Node.js example's `/api`).
struct TokenBackendClient {
    let baseURL: String

    struct Failure: LocalizedError {
        let errorDescription: String?
    }

    func accessToken() async throws -> String {
        let json = try await request("token", method: "POST", body: [:])
        guard let token = json["access_token"] as? String, !token.isEmpty else {
            throw Failure(errorDescription: "The token backend answered without an access_token.")
        }
        return token
    }

    func webhookEvents() async throws -> [JSON] {
        J.list(try await request("webhooks/events", method: "GET", body: nil), ["events"])
    }

    /// The webhook receiver of the Node.js example: the backend's origin + /webhooks/meethour.
    var webhookReceiverURL: String {
        var base = baseURL.trimmingCharacters(in: .whitespacesAndNewlines)
        while base.hasSuffix("/") { base.removeLast() }
        if base.hasSuffix("/api") { base.removeLast(4) }
        return base + "/webhooks/meethour"
    }

    private func request(_ path: String, method: String, body: JSON?) async throws -> JSON {
        var base = baseURL.trimmingCharacters(in: .whitespacesAndNewlines)
        while base.hasSuffix("/") { base.removeLast() }
        guard !base.isEmpty, let url = URL(string: "\(base)/\(path)") else {
            throw Failure(errorDescription: "Set the token backend URL in Settings.")
        }
        var request = URLRequest(url: url, timeoutInterval: 20)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            throw Failure(errorDescription: "Could not reach the token backend at \(base) (\(error.localizedDescription)).")
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let json = (try? JSONSerialization.jsonObject(with: data)) as? JSON ?? [:]
        if status >= 400 {
            throw Failure(errorDescription: "Token backend: \(J.text(J.first(json, ["message", "error"]), "HTTP \(status)"))")
        }
        return json
    }
}
