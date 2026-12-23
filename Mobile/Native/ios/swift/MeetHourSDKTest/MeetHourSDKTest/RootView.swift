//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import SwiftUI
import UIKit

/// Tabs: Home, Meetings, Schedule, Join, More. Each tab has the blue Meet Hour bar with the logo.
struct RootView: View {
    @ObservedObject var session = AppSession.shared

    var body: some View {
        TabView(selection: $session.selectedTab) {
            tab(HomeView(), "Home", "house", .home)
            tab(MeetingsView(), "Meetings", "calendar", .meetings)
            tab(ScheduleView(), "Schedule", "plus.circle", .schedule)
            JoinTab()
                .ignoresSafeArea(.container, edges: .top)
                .tabItem { Label("Join", systemImage: "video") }
                .tag(AppTab.join)
            tab(MoreView(), "More", "ellipsis.circle", .more)
        }
        .accentColor(Brand.primary)
        .environmentObject(session)
        .task { await session.restore() }
    }

    private func tab<V: View>(_ root: V, _ title: String, _ icon: String, _ tag: AppTab) -> some View {
        NavigationView { root.brandToolbar() }
            .navigationViewStyle(.stack)
            .tabItem { Label(title, systemImage: icon) }
            .tag(tag)
    }

    /// Opaque primary navigation bar with white text, as in the dashboard's header.
    static func styleNavigationBar() {
        let appearance = UINavigationBarAppearance()
        appearance.configureWithOpaqueBackground()
        appearance.backgroundColor = UIColor(red: 0x4B / 255, green: 0x67 / 255, blue: 0x90 / 255, alpha: 1)
        appearance.titleTextAttributes = [.foregroundColor: UIColor.white]
        appearance.largeTitleTextAttributes = [.foregroundColor: UIColor.white]
        appearance.shadowColor = .clear
        let bar = UINavigationBar.appearance()
        bar.standardAppearance = appearance
        bar.scrollEdgeAppearance = appearance
        bar.compactAppearance = appearance
        bar.tintColor = .white
        let tabs = UITabBarAppearance()
        tabs.configureWithOpaqueBackground()
        UITabBar.appearance().standardAppearance = tabs
        UITabBar.appearance().scrollEdgeAppearance = tabs
    }
}

extension View {
    /// The logo in the bar and the connection badge, on each tab's first screen.
    func brandToolbar() -> some View {
        toolbar {
            ToolbarItem(placement: .principal) {
                Image("MeetHour_logo_white")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 134, height: 24)
                    .accessibilityLabel("Meet Hour")
            }
            ToolbarItem(placement: .navigationBarTrailing) { ConnectionBadge() }
        }
    }
}

/// "Connected" / "Not connected"; opens Settings.
struct ConnectionBadge: View {
    @EnvironmentObject var session: AppSession

    var body: some View {
        NavigationLink { SettingsView() } label: {
            HStack(spacing: 5) {
                Circle().fill(session.isConnected ? Color(hex: 0x9BD15B) : Color(hex: 0xFFB4B4)).frame(width: 7, height: 7)
                Text(session.connecting ? "Connecting…" : session.isConnected ? "Connected" : "Not connected")
                    .font(.caption.weight(.semibold))
            }
            .foregroundColor(.white)
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(Color.white.opacity(0.18))
            .clipShape(Capsule())
        }
        .accessibilityLabel(session.isConnected ? "Connected. Open settings" : "Not connected. Open settings")
    }
}

/// The UIKit Join screen (conference SDK) as a tab.
struct JoinTab: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> ViewController { ViewController() }
    func updateUIViewController(_ controller: ViewController, context: Context) {}
}

/// More: everything that isn't a tab, grouped like the web examples' sidebar.
struct MoreView: View {
    var body: some View {
        List {
            Section("People") {
                link("Contacts", "person.2", ContactsView())
                link("Hosts", "person.badge.key", HostsView())
            }
            Section("Content") {
                link("Recordings", "film", RecordingsView())
                link("Transcriptions", "text.quote", TranscriptionsView())
            }
            Section("Insights") { link("Analytics", "chart.bar", AnalyticsView()) }
            Section("Webinars") { link("Webinars", "person.3.sequence", WebinarsView()) }
            Section("Account") {
                link("Subscription", "creditcard", SubscriptionView())
                link("Notifications", "bell", NotificationsView())
            }
            Section("Developer") {
                link("Webhooks", "point.3.connected.trianglepath.dotted", WebhooksView())
                link("API Explorer", "curlybraces", ApiExplorerView())
            }
            Section("App") { link("Settings", "gearshape", SettingsView()) }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("More")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func link<V: View>(_ title: String, _ icon: String, _ destination: V) -> some View {
        NavigationLink { destination } label: {
            Label {
                Text(title).foregroundColor(Brand.text)
            } icon: {
                Image(systemName: icon).foregroundColor(Brand.primary)
            }
        }
    }
}

/// Settings: the token backend this app gets its access token from.
struct SettingsView: View {
    @EnvironmentObject var session: AppSession
    @State private var backend = ""
    @State private var api = ""

    var body: some View {
        Page(icon: "gearshape", title: "Settings",
             subtitle: "Your Meet Hour developer credentials. They stay on your token backend.",
             methods: ["POST {backend}/token", "account.getUserDetails"]) {
            Card(title: "Token backend") {
                Text("The app asks POST <backend>/token for an access token and POST <backend>/jwt for meeting JWTs. The backend keeps your client ID, client secret and password; none are in this app. On the simulator, localhost is your computer.")
                    .font(.subheadline).foregroundColor(Brand.muted)
                LabeledField(label: "Token backend URL", text: $backend, placeholder: "http://localhost:3000/api", keyboard: .URL)
                LabeledField(label: "Meet Hour API server", text: $api, placeholder: "https://api.meethour.io", keyboard: .URL)
                Button(session.connecting ? "Connecting…" : "Save & connect") {
                    session.save(backendURL: backend, apiURL: api)
                    Task { await session.connect() }
                }
                .buttonStyle(.primary)
                .disabled(session.connecting || backend.trimmingCharacters(in: .whitespaces).isEmpty)
                if session.isConnected {
                    Button("Disconnect") { session.disconnect() }.buttonStyle(.secondary)
                }
            }
            Card(title: "Status") {
                if session.isConnected {
                    AlertBanner("Connected" + (session.userEmail.map { $0.isEmpty ? "" : " as \($0)" } ?? "") + ".", tone: .success)
                    if let problem = session.userDetailsError {
                        AlertBanner("Connected, but user details could not be read: \(problem)", tone: .info)
                    }
                } else if let error = session.connectError {
                    AlertBanner(error)
                } else {
                    AlertBanner("Not connected.", tone: .info)
                }
            }
        }
        .onAppear {
            backend = session.backendURL
            api = session.apiURL
        }
    }
}
