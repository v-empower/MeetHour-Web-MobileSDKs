//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import SwiftUI
import UIKit

/// The Meet Hour dashboard palette (Mobile/Flutter/MeetHourSDKTest/lib/theme/app_theme.dart).
enum Brand {
    static let primary = Color(hex: 0x4B6790)
    static let primaryDark = Color(hex: 0x3D5577)
    static let primarySoft = Color(hex: 0xE6EDF7)
    static let accent = Color(hex: 0x395EC1)
    static let background = Color(hex: 0xF1F5F9)
    static let card = Color.white
    static let border = Color(hex: 0xD8DEE8)
    static let divider = Color(hex: 0xE8EDF4)
    static let text = Color(hex: 0x1E293B)
    static let muted = Color(hex: 0x5B6678)
    static let placeholder = Color(hex: 0x8391A5)
    static let codeBackground = Color(hex: 0x1F2A3D)

    enum Tone {
        case success, warning, danger, violet, info, muted

        var background: Color {
            switch self {
            case .success: return Color(hex: 0xEEF7D9)
            case .warning: return Color(hex: 0xFFEFD9)
            case .danger: return Color(hex: 0xFFE3E3)
            case .violet: return Color(hex: 0xEFEAFB)
            case .info: return Brand.primarySoft
            case .muted: return Brand.divider
            }
        }

        var foreground: Color {
            switch self {
            case .success: return Color(hex: 0x3F5C04)
            case .warning: return Color(hex: 0x8A4600)
            case .danger: return Color(hex: 0xA61B1B)
            case .violet: return Color(hex: 0x5B3DB0)
            case .info: return Brand.primaryDark
            case .muted: return Brand.muted
            }
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

// MARK: - Page

/// A standard page: header card, content, and the "API calls on this page" panel at the bottom.
struct Page<Content: View>: View {
    let icon: String
    let title: String
    let subtitle: String
    var methods: [String] = []
    var refresh: (() async -> Void)?
    @ViewBuilder let content: () -> Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HeaderCard(icon: icon, title: title, subtitle: subtitle)
                content()
                if !methods.isEmpty { ApiCallsPanel(methods: methods) }
            }
            .padding(16)
        }
        .background(Brand.background.ignoresSafeArea())
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") {
                    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                }
            }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .modifier(Refreshable(action: refresh))
    }
}

private struct Refreshable: ViewModifier {
    let action: (() async -> Void)?

    func body(content: Content) -> some View {
        if let action { content.refreshable { await action() } } else { content }
    }
}

/// White card: 48 pt icon chip, title and one-line subtitle.
struct HeaderCard: View {
    let icon: String
    let title: String
    let subtitle: String

    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: icon)
                .font(.system(size: 22, weight: .semibold))
                .foregroundColor(.white)
                .frame(width: 48, height: 48)
                .background(Brand.primary)
                .clipShape(RoundedRectangle(cornerRadius: 12))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.system(size: 22, weight: .bold)).foregroundColor(Brand.text)
                    .accessibilityAddTraits(.isHeader)
                Text(subtitle).font(.subheadline).foregroundColor(Brand.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(16)
        .cardStyle()
    }
}

struct Card<Content: View>: View {
    var title: String?
    var trailing: AnyView?
    var padding: CGFloat = 16
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let title {
                HStack {
                    Text(title).font(.system(size: 17, weight: .bold)).foregroundColor(Brand.text)
                    Spacer()
                    trailing
                }
                .padding(.horizontal, padding == 0 ? 16 : 0)
                .padding(.top, padding == 0 ? 16 : 0)
            }
            content()
        }
        .padding(padding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardStyle()
    }
}

extension View {
    func cardStyle() -> some View {
        background(Brand.card)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Brand.border, lineWidth: 1))
    }
}

// MARK: - Alerts and badges

struct AlertBanner: View {
    let message: String
    var tone: Brand.Tone = .danger
    var link: (title: String, url: URL)?

    init(_ message: String, tone: Brand.Tone = .danger, link: (title: String, url: URL)? = nil) {
        self.message = message
        self.tone = tone
        self.link = link
    }

    init(_ problem: Problem) {
        self.message = problem.message
        switch problem.kind {
        case .danger: tone = .danger
        case .info: tone = .info
        case .warning:
            tone = .warning
            link = ("Upgrade your plan", URL(string: "https://portal.meethour.io")!)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top, spacing: 8) {
                Image(systemName: icon).accessibilityHidden(true)
                Text(message).fixedSize(horizontal: false, vertical: true)
            }
            if let link {
                Link(link.title, destination: link.url).font(.subheadline.weight(.semibold))
            }
        }
        .font(.subheadline)
        .foregroundColor(tone.foreground)
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(tone.background)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    private var icon: String {
        switch tone {
        case .success: return "checkmark.circle"
        case .warning: return "exclamationmark.triangle"
        case .danger: return "xmark.octagon"
        default: return "info.circle"
        }
    }
}

struct Badge: View {
    let text: String
    var tone: Brand.Tone = .info

    init(_ text: String, tone: Brand.Tone = .info) {
        self.text = text
        self.tone = tone
    }

    var body: some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .foregroundColor(tone.foreground)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(tone.background)
            .clipShape(Capsule())
    }
}

// MARK: - Buttons

struct PrimaryButtonStyle: ButtonStyle {
    var tint: Color = Brand.primary
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(enabled ? 1 : 0.6)
            .font(.system(size: 15, weight: .semibold))
            .foregroundColor(.white)
            .padding(.horizontal, 16)
            .frame(minHeight: 44)
            .frame(maxWidth: .infinity)
            .background(tint.opacity(!enabled ? 0.45 : configuration.isPressed ? 0.8 : 1))
            .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

struct SecondaryButtonStyle: ButtonStyle {
    var tint: Color = Brand.primary
    var compact = false
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(enabled ? 1 : 0.45)
            .font(.system(size: compact ? 13 : 15, weight: .semibold))
            .foregroundColor(tint)
            .padding(.horizontal, compact ? 10 : 16)
            .frame(minHeight: compact ? 32 : 44)
            .frame(maxWidth: compact ? nil : .infinity)
            .background(Color.white.opacity(configuration.isPressed ? 0.6 : 1))
            .clipShape(RoundedRectangle(cornerRadius: compact ? 8 : 10))
            .overlay(RoundedRectangle(cornerRadius: compact ? 8 : 10).stroke(tint.opacity(0.5), lineWidth: 1))
    }
}

extension ButtonStyle where Self == PrimaryButtonStyle {
    static var primary: PrimaryButtonStyle { PrimaryButtonStyle() }
}

extension ButtonStyle where Self == SecondaryButtonStyle {
    static var secondary: SecondaryButtonStyle { SecondaryButtonStyle() }
    static var small: SecondaryButtonStyle { SecondaryButtonStyle(compact: true) }
    static var smallDanger: SecondaryButtonStyle { SecondaryButtonStyle(tint: Brand.Tone.danger.foreground, compact: true) }
}

// MARK: - Rows

/// Label and value, as in the dashboard's details lists.
struct KeyValueRow: View {
    let key: String
    let value: String
    var mono = false

    init(_ key: String, _ value: String, mono: Bool = false) {
        self.key = key
        self.value = value
        self.mono = mono
    }

    var body: some View {
        HStack(alignment: .top) {
            Text(key).foregroundColor(Brand.muted).frame(width: 130, alignment: .leading)
            Text(value)
                .font(mono ? .system(.subheadline, design: .monospaced) : .subheadline)
                .foregroundColor(Brand.text)
                .textSelection(.enabled)
            Spacer(minLength: 0)
        }
        .font(.subheadline)
    }
}

struct StatTile: View {
    let label: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundColor(Brand.muted)
            Text(value).font(.system(size: 22, weight: .bold)).foregroundColor(Brand.text)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardStyle()
    }
}

struct EmptyState: View {
    let text: String
    var icon = "tray"

    var body: some View {
        VStack(spacing: 8) {
            Image(systemName: icon).font(.system(size: 28)).foregroundColor(Brand.placeholder)
            Text(text).font(.subheadline).foregroundColor(Brand.muted).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 24)
    }
}

struct LoadingRow: View {
    var body: some View {
        HStack { Spacer(); ProgressView(); Spacer() }.padding(.vertical, 20)
    }
}

/// Shown instead of a page's content until the app is connected.
struct ConnectFirstCard: View {
    @EnvironmentObject var session: AppSession

    var body: some View {
        Card(title: "Connect your account") {
            Text("The app gets an access token from your token backend. Set its URL in Settings.")
                .font(.subheadline).foregroundColor(Brand.muted)
            if let error = session.connectError { AlertBanner(error) }
            NavigationLink("Open Settings") { SettingsView() }.buttonStyle(.primary)
        }
    }
}

struct CopyButton: View {
    let value: String
    var label = "Copy"
    @State private var copied = false

    var body: some View {
        Button(copied ? "Copied" : label) {
            UIPasteboard.general.string = value
            copied = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { copied = false }
        }
        .buttonStyle(.small)
        .disabled(value.isEmpty)
    }
}

struct CodeBlock: View {
    let text: String

    var body: some View {
        ScrollView(.horizontal) {
            Text(text)
                .font(.system(size: 12, design: .monospaced))
                .foregroundColor(Color(hex: 0xE6EDF7))
                .textSelection(.enabled)
                .padding(12)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.codeBackground)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }
}

/// "API calls on this page": the SDK methods the page uses and the last request and response.
struct ApiCallsPanel: View {
    let methods: [String]
    @EnvironmentObject var session: AppSession
    @State private var open = false

    var body: some View {
        let last = session.calls.first { call in methods.contains { $0.hasPrefix(call.method) || call.method == $0 } }
        VStack(alignment: .leading, spacing: 10) {
            DisclosureGroup(isExpanded: $open) {
                VStack(alignment: .leading, spacing: 8) {
                    ForEach(methods, id: \.self) { method in
                        Text(method).font(.system(size: 13, design: .monospaced)).foregroundColor(Brand.text)
                    }
                    if let last {
                        Text("Last call: \(last.method)").font(.caption.weight(.semibold)).foregroundColor(Brand.muted).padding(.top, 6)
                        Text("Request").font(.caption).foregroundColor(Brand.muted)
                        CodeBlock(text: J.pretty(last.request))
                        Text(last.failed ? "Error" : "Response").font(.caption).foregroundColor(Brand.muted)
                        CodeBlock(text: String(last.response.prefix(4000)))
                    } else {
                        Text("No call yet.").font(.caption).foregroundColor(Brand.muted)
                    }
                }
                .padding(.top, 8)
            } label: {
                Text("API calls on this page").font(.subheadline.weight(.semibold)).foregroundColor(Brand.text)
            }
        }
        .padding(16)
        .cardStyle()
    }
}

/// Text field with a label above it.
struct LabeledField: View {
    let label: String
    @Binding var text: String
    var placeholder = ""
    var keyboard: UIKeyboardType = .default

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption.weight(.semibold)).foregroundColor(Brand.muted)
            TextField(placeholder.isEmpty ? label : placeholder, text: $text)
                .keyboardType(keyboard)
                .textInputAutocapitalization(keyboard == .default ? .sentences : .never)
                .autocorrectionDisabled(keyboard != .default)
                .padding(.horizontal, 12)
                .frame(minHeight: 44)
                .background(Color.white)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Brand.border, lineWidth: 1))
                .accessibilityLabel(label)
        }
    }
}

/// A confirm dialog that says what will happen.
struct Confirmation: Identifiable {
    let id = UUID()
    let title: String
    let message: String
    let action: String
    var destructive = true
    let perform: () async -> Void
}

extension View {
    func confirmation(_ item: Binding<Confirmation?>) -> some View {
        alert(item.wrappedValue?.title ?? "", isPresented: Binding(get: { item.wrappedValue != nil }, set: { if !$0 { item.wrappedValue = nil } }),
              presenting: item.wrappedValue) { confirmation in
            Button(confirmation.action, role: confirmation.destructive ? .destructive : nil) {
                Task { await confirmation.perform() }
            }
            Button("Cancel", role: .cancel) {}
        } message: { confirmation in
            Text(confirmation.message)
        }
    }
}

/// The share sheet (for the registrants CSV and links).
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// Page state every screen shares: loading, the last problem and a short notice after an action.
@MainActor
final class PageState: ObservableObject {
    @Published var loading = false
    @Published var problem: Problem?
    @Published var notice: String?

    /// Runs `work`, showing a spinner and the API's message on failure.
    func load(_ work: () async throws -> Void) async {
        loading = true
        problem = nil
        defer { loading = false }
        do { try await work() } catch { problem = Problem(error) }
    }

    /// Runs an action and shows `done` when it worked.
    func act(_ done: String, _ work: () async throws -> Void) async {
        problem = nil
        notice = nil
        do {
            try await work()
            notice = done
        } catch {
            problem = Problem(error)
        }
    }
}

/// The problem and notice of a page.
struct StatusArea: View {
    @ObservedObject var state: PageState

    var body: some View {
        if let problem = state.problem { AlertBanner(problem) }
        if let notice = state.notice { AlertBanner(notice, tone: .success) }
    }
}

extension View {
    /// A menu picker with its label on the left, as in a Form row (outside a Form a menu picker shows only its value).
    func menuRow(_ label: String) -> some View {
        HStack {
            Text(label).foregroundColor(Brand.text)
            Spacer()
            labelsHidden()
        }
    }
}

/// Tabs as a scrollable row of pills, for more tabs than fit a segmented control on a phone.
struct PillTabs<T: Hashable>: View {
    let tabs: [T]
    @Binding var selection: T
    let title: (T) -> String

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(tabs, id: \.self) { tab in
                    let on = tab == selection
                    Button(title(tab)) { selection = tab }
                        .font(.subheadline.weight(.semibold))
                        .foregroundColor(on ? .white : Brand.primary)
                        .padding(.horizontal, 14)
                        .frame(minHeight: 36)
                        .background(on ? Brand.primary : Brand.primarySoft)
                        .clipShape(Capsule())
                        .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
    }
}
