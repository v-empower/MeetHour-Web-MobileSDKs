//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.

import Combine
import UIKit
import MeetHourSDK

/// The Meet Hour dashboard's palette (the same as Mobile/Flutter/MeetHourSDKTest/lib/theme/app_theme.dart).
enum MHColors {
    static let primary = UIColor(red: 0x4B / 255, green: 0x67 / 255, blue: 0x90 / 255, alpha: 1)
    static let primarySoft = UIColor(red: 0xE6 / 255, green: 0xED / 255, blue: 0xF7 / 255, alpha: 1)
    static let background = UIColor(red: 0xF1 / 255, green: 0xF5 / 255, blue: 0xF9 / 255, alpha: 1)
    static let card = UIColor.white
    static let border = UIColor(red: 0xD8 / 255, green: 0xDE / 255, blue: 0xE8 / 255, alpha: 1)
    static let text = UIColor(red: 0x1E / 255, green: 0x29 / 255, blue: 0x3B / 255, alpha: 1)
    static let muted = UIColor(red: 0x5B / 255, green: 0x66 / 255, blue: 0x78 / 255, alpha: 1)
    static let danger = UIColor(red: 0xA6 / 255, green: 0x1B / 255, blue: 0x1B / 255, alpha: 1)
    static let dangerSoft = UIColor(red: 0xFF / 255, green: 0xE3 / 255, blue: 0xE3 / 255, alpha: 1)
}

/// Reads a meeting ID from an ID or a link such as https://meethour.io/MHR123456?pcode=…
func meetingId(from input: String) -> String {
    let value = input.trimmingCharacters(in: .whitespacesAndNewlines)
    if value.hasPrefix("http"), let url = URL(string: value), let last = url.pathComponents.last(where: { $0 != "/" }) {
        return last
    }
    return value
}

/// Gets a meeting JWT from your token backend: POST {baseURL}/jwt with {"meeting_id": "..."} answers
/// {"jwt": "...", "pcode": "..."}. The backend holds the Meet Hour credentials; this app never sees them.
struct TokenBackend {
    let baseURL: String

    struct MeetingToken {
        let jwt: String
        let pcode: String
    }

    struct Failure: LocalizedError {
        let errorDescription: String?
    }

    func fetchMeetingJWT(meetingId: String, completion: @escaping (Result<MeetingToken, Error>) -> Void) {
        let base = baseURL.hasSuffix("/") ? String(baseURL.dropLast()) : baseURL
        guard let url = URL(string: base + "/jwt") else {
            return completion(.failure(Failure(errorDescription: "The token backend URL is not valid.")))
        }
        var request = URLRequest(url: url, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["meeting_id": meetingId])
        URLSession.shared.dataTask(with: request) { data, response, error in
            if let error = error {
                return completion(.failure(Failure(errorDescription: "Could not reach the token backend (\(error.localizedDescription)).")))
            }
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let json = (data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]) ?? [:]
            if status >= 400 || (json["success"] as? Bool) == false {
                let message = json["message"] as? String ?? json["error"] as? String ?? "HTTP \(status)"
                return completion(.failure(Failure(errorDescription: "Token backend: \(message)")))
            }
            guard let jwt = json["jwt"] as? String, !jwt.isEmpty else {
                return completion(.failure(Failure(errorDescription: "The token backend answered without a jwt.")))
            }
            completion(.success(MeetingToken(jwt: jwt, pcode: json["pcode"] as? String ?? "")))
        }.resume()
    }
}

/// Join screen: a meeting ID, a JWT from your token backend (or none, as a guest) and the conference options.
/// Other screens hand it a meeting (or a webinar role token) through `AppSession.requestJoin`.
class ViewController: UIViewController {

    // Outlets of the original storyboard scene, kept so the storyboard still loads. The screen is built in code.
    @IBOutlet weak var txtServerURL: UITextField?
    @IBOutlet weak var txtRoomName: UITextField?
    @IBOutlet weak var txtSubject: UITextField?
    @IBOutlet weak var txtDisplayName: UITextField?
    @IBOutlet weak var txtEmail: UITextField?
    @IBOutlet weak var videoButton: UIButton?
    @IBOutlet weak var imgAvatar: UIImageView?

    private let defaults = UserDefaults.standard
    private let meetingField = ViewController.field("Meeting ID or meeting link", keyboard: .URL)
    private let nameField = ViewController.field("Your name (optional)")
    private let backendField = ViewController.field("Token backend URL", keyboard: .URL)
    private let joinAs = UISegmentedControl(items: ["Moderator", "Guest"])
    private let audioMuted = UISwitch()
    private let videoMuted = UISwitch()
    private let audioOnly = UISwitch()
    private let prejoin = UISwitch()
    private let hideInvite = UISwitch()
    private let statusLabel = UILabel()
    private let joinButton = UIButton(type: .system)
    private let spinner = UIActivityIndicatorView(style: .medium)

    private var joinRequests: AnyCancellable?
    fileprivate var pipViewCoordinator: PiPViewCoordinator?
    fileprivate var MHView: MeetHourView?

    /// Default backend URL: MeetHourBackendURL in Info.plist. On the simulator, localhost is your computer.
    private var defaultBackendURL: String {
        Bundle.main.object(forInfoDictionaryKey: "MeetHourBackendURL") as? String ?? ""
    }

    private var serverURL: URL? {
        URL(string: Bundle.main.object(forInfoDictionaryKey: "MeetHourServerURL") as? String ?? "https://meethour.io")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.subviews.forEach { $0.removeFromSuperview() }
        view.backgroundColor = MHColors.background
        buildScreen()

        meetingField.text = defaults.string(forKey: "meeting_id")
        nameField.text = defaults.string(forKey: "display_name")
        backendField.text = defaults.string(forKey: "backend_url") ?? defaultBackendURL

        let tap = UITapGestureRecognizer(target: self, action: #selector(dismissKeyboard))
        tap.cancelsTouchesInView = false
        view.addGestureRecognizer(tap)

        joinRequests = AppSession.shared.$pendingJoin
            .compactMap { $0 }
            .receive(on: DispatchQueue.main)
            .sink { [weak self] request in
                AppSession.shared.pendingJoin = nil
                self?.handle(request)
            }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        // Settings may have changed the backend.
        backendField.text = defaults.string(forKey: "backend_url") ?? defaultBackendURL
    }

    /// A meeting from another screen: fills the ID; with a token (a webinar role link) it joins at once.
    private func handle(_ request: JoinRequest) {
        meetingField.text = request.meetingId
        statusLabel.isHidden = true
        if let jwt = request.jwt, !jwt.isEmpty {
            join(room: request.meetingId, jwt: jwt, pcode: request.pcode)
        }
    }

    @objc func dismissKeyboard() {
        view.endEditing(true)
    }

    /// White status bar text over the blue header.
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        pipViewCoordinator?.resetBounds(bounds: CGRect(origin: .zero, size: size))
    }

    // MARK: - Layout

    private func buildScreen() {
        // Blue header from the top of the screen (under the status bar) with the logo and the stack name.
        let header = UIView()
        header.backgroundColor = MHColors.primary
        header.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(header)
        let logo = UIImageView(image: UIImage(named: "MeetHour_logo_white"))
        logo.contentMode = .scaleAspectFit
        logo.accessibilityLabel = "Meet Hour"
        logo.isAccessibilityElement = true
        let stackName = Self.label("SDK example · iOS Swift", size: 13, color: UIColor.white.withAlphaComponent(0.8))
        stackName.setContentHuggingPriority(.required, for: .horizontal)
        let headerRow = UIStackView(arrangedSubviews: [logo, UIView(), stackName])
        headerRow.alignment = .center
        headerRow.translatesAutoresizingMaskIntoConstraints = false
        header.addSubview(headerRow)

        // White bar with the Join button, pinned above the home indicator and the keyboard.
        let bottomBackground = UIView()
        bottomBackground.backgroundColor = MHColors.card
        bottomBackground.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bottomBackground)
        let hairline = UIView()
        hairline.backgroundColor = MHColors.border
        hairline.translatesAutoresizingMaskIntoConstraints = false
        bottomBackground.addSubview(hairline)
        let bottomBar = UIStackView()
        bottomBar.axis = .vertical
        bottomBar.spacing = 10
        bottomBar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bottomBar)

        let scroll = UIScrollView()
        scroll.keyboardDismissMode = .interactive
        scroll.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(scroll)

        NSLayoutConstraint.activate([
            header.topAnchor.constraint(equalTo: view.topAnchor),
            header.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            header.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            headerRow.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 12),
            headerRow.bottomAnchor.constraint(equalTo: header.bottomAnchor, constant: -14),
            headerRow.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16),
            headerRow.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16),
            logo.heightAnchor.constraint(equalToConstant: 24),
            logo.widthAnchor.constraint(equalToConstant: 134),

            bottomBar.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor, constant: -12),
            bottomBar.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16),
            bottomBar.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16),
            bottomBackground.topAnchor.constraint(equalTo: bottomBar.topAnchor, constant: -12),
            bottomBackground.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            bottomBackground.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bottomBackground.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            hairline.topAnchor.constraint(equalTo: bottomBackground.topAnchor),
            hairline.leadingAnchor.constraint(equalTo: bottomBackground.leadingAnchor),
            hairline.trailingAnchor.constraint(equalTo: bottomBackground.trailingAnchor),
            hairline.heightAnchor.constraint(equalToConstant: 1 / UIScreen.main.scale),
        ])

        let stack = UIStackView()
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(stack)

        NSLayoutConstraint.activate([
            scroll.topAnchor.constraint(equalTo: header.bottomAnchor),
            scroll.bottomAnchor.constraint(equalTo: bottomBackground.topAnchor),
            scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            stack.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor, constant: 16),
            stack.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor, constant: -32),
            stack.leadingAnchor.constraint(equalTo: scroll.frameLayoutGuide.leadingAnchor, constant: 16),
            stack.trailingAnchor.constraint(equalTo: scroll.frameLayoutGuide.trailingAnchor, constant: -16),
        ])

        // Page heading.
        let title = Self.label("Join", size: 24, weight: .bold)
        title.accessibilityTraits = .header
        let heading = UIStackView(arrangedSubviews: [
            title,
            Self.label("Choose a meeting and how you want to join.", size: 15, color: MHColors.muted),
        ])
        heading.axis = .vertical
        heading.spacing = 4
        stack.addArrangedSubview(heading)

        joinAs.selectedSegmentIndex = 0
        joinAs.selectedSegmentTintColor = MHColors.primary
        joinAs.setTitleTextAttributes([.foregroundColor: UIColor.white, .font: UIFont.systemFont(ofSize: 15, weight: .semibold)],
                                      for: .selected)
        joinAs.setTitleTextAttributes([.foregroundColor: MHColors.text, .font: UIFont.systemFont(ofSize: 15)], for: .normal)
        joinAs.heightAnchor.constraint(equalToConstant: 40).isActive = true
        stack.addArrangedSubview(card("Meeting", [
            meetingField,
            nameField,
            Self.label("Join as", size: 13, weight: .semibold, color: MHColors.muted),
            joinAs,
            Self.label("Moderator: a JWT from your token backend. Guest: no JWT, like opening the meeting link.",
                       size: 13, color: MHColors.muted),
        ]))

        audioMuted.isOn = true
        prejoin.isOn = true
        hideInvite.isOn = true
        stack.addArrangedSubview(card("Conference options", [
            switchRow("Start with the microphone off", audioMuted),
            switchRow("Start with the camera off", videoMuted),
            switchRow("Audio only", audioOnly),
            switchRow("Show the pre-join page", prejoin),
            switchRow("Hide invite functions", hideInvite),
        ]))

        stack.addArrangedSubview(card("Token backend", [
            Self.label("The app asks POST <backend>/jwt for a meeting JWT. The backend keeps your Meet Hour credentials; none are in this app. On the simulator, localhost is your computer.",
                       size: 14, color: MHColors.muted),
            backendField,
        ]))

        statusLabel.numberOfLines = 0
        statusLabel.font = .systemFont(ofSize: 14)
        statusLabel.textColor = MHColors.danger
        statusLabel.backgroundColor = MHColors.dangerSoft
        statusLabel.layer.cornerRadius = 10
        statusLabel.clipsToBounds = true
        statusLabel.isHidden = true
        bottomBar.addArrangedSubview(statusLabel)

        joinButton.setTitle("Join meeting", for: .normal)
        joinButton.titleLabel?.font = .systemFont(ofSize: 16, weight: .semibold)
        joinButton.backgroundColor = MHColors.primary
        joinButton.setTitleColor(.white, for: .normal)
        joinButton.layer.cornerRadius = 10
        joinButton.heightAnchor.constraint(equalToConstant: 50).isActive = true
        joinButton.addTarget(self, action: #selector(openMeetHour(sender:)), for: .touchUpInside)
        bottomBar.addArrangedSubview(joinButton)
        spinner.hidesWhenStopped = true
        spinner.color = MHColors.primary
        bottomBar.addArrangedSubview(spinner)
    }

    private func card(_ title: String, _ rows: [UIView]) -> UIView {
        let box = UIStackView(arrangedSubviews: [Self.label(title, size: 18, weight: .bold)] + rows)
        box.axis = .vertical
        box.spacing = 10
        box.isLayoutMarginsRelativeArrangement = true
        box.directionalLayoutMargins = NSDirectionalEdgeInsets(top: 16, leading: 16, bottom: 16, trailing: 16)
        box.backgroundColor = MHColors.card
        box.layer.cornerRadius = 16
        box.layer.borderWidth = 1
        box.layer.borderColor = MHColors.border.cgColor
        return box
    }

    private func switchRow(_ text: String, _ toggle: UISwitch) -> UIView {
        toggle.onTintColor = MHColors.primary
        toggle.accessibilityLabel = text
        let row = UIStackView(arrangedSubviews: [Self.label(text, size: 15), toggle])
        row.alignment = .center
        return row
    }

    private static func label(_ text: String, size: CGFloat, weight: UIFont.Weight = .regular,
                              color: UIColor = MHColors.text) -> UILabel {
        let label = UILabel()
        label.text = text
        label.numberOfLines = 0
        label.font = .systemFont(ofSize: size, weight: weight)
        label.textColor = color
        return label
    }

    private static func field(_ placeholder: String, keyboard: UIKeyboardType = .default) -> UITextField {
        let field = UITextField()
        field.placeholder = placeholder
        field.accessibilityLabel = placeholder
        field.keyboardType = keyboard
        field.autocapitalizationType = .none
        field.autocorrectionType = .no
        field.borderStyle = .none
        field.backgroundColor = .white
        field.layer.cornerRadius = 10
        field.layer.borderWidth = 1
        field.layer.borderColor = MHColors.border.cgColor
        field.leftView = UIView(frame: CGRect(x: 0, y: 0, width: 12, height: 1))
        field.leftViewMode = .always
        field.heightAnchor.constraint(equalToConstant: 48).isActive = true
        return field
    }

    // MARK: - Join

    @IBAction func openMeetHour(sender: Any?) {
        view.endEditing(true)
        let room = meetingId(from: meetingField.text ?? "")
        let backend = (backendField.text ?? "").trimmingCharacters(in: .whitespaces)
        let asModerator = joinAs.selectedSegmentIndex == 0
        guard !room.isEmpty else { return showError("Enter a meeting ID or link.") }
        guard !asModerator || !backend.isEmpty else {
            return showError("Enter the token backend URL, or join as a guest.")
        }
        defaults.set(room, forKey: "meeting_id")
        defaults.set(nameField.text, forKey: "display_name")
        defaults.set(backend, forKey: "backend_url")

        guard asModerator else { return join(room: room, jwt: nil, pcode: nil) }
        setBusy(true)
        TokenBackend(baseURL: backend).fetchMeetingJWT(meetingId: room) { [weak self] result in
            DispatchQueue.main.async {
                self?.setBusy(false)
                switch result {
                case .success(let token): self?.join(room: room, jwt: token.jwt, pcode: token.pcode)
                case .failure(let error): self?.showError(error.localizedDescription)
                }
            }
        }
    }

    private func join(room: String, jwt: String?, pcode: String?) {
        statusLabel.isHidden = true
        cleanUp()

        let info = MeetHourUserInfo()
        if let name = nameField.text, !name.isEmpty { info.displayName = name }

        let MHView = MeetHourView()
        MHView.delegate = self
        self.MHView = MHView
        let options = MeetHourConferenceOptions.fromBuilder { builder in
            builder.serverURL = self.serverURL
            builder.room = room
            builder.token = jwt
            if let pcode = pcode, !pcode.isEmpty { builder.pcode = pcode }
            builder.userInfo = info
            builder.welcomePageEnabled = false
            builder.prejoinPageEnabled = self.prejoin.isOn
            builder.disableInviteFunctions = self.hideInvite.isOn
            builder.audioMuted = self.audioMuted.isOn
            builder.videoMuted = self.videoMuted.isOn
            builder.audioOnly = self.audioOnly.isOn
            builder.setFeatureFlag("ios.recording.enabled", withBoolean: true)
        }
        MHView.join(options)

        // The coordinator shows the meeting on top of everything (the tab bar too) and handles Picture-in-Picture.
        pipViewCoordinator = PiPViewCoordinator(withView: MHView)
        pipViewCoordinator?.configureAsStickyView(withParentView: view.window ?? view)
        MHView.alpha = 0
        pipViewCoordinator?.show()
    }

    private func setBusy(_ busy: Bool) {
        joinButton.isEnabled = !busy
        joinButton.setTitle(busy ? "Getting a JWT from your backend…" : "Join meeting", for: .normal)
        if busy { spinner.startAnimating() } else { spinner.stopAnimating() }
    }

    private func showError(_ message: String) {
        statusLabel.text = "  \(message)  "
        statusLabel.isHidden = false
    }

    fileprivate func cleanUp() {
        MHView?.removeFromSuperview()
        MHView = nil
        pipViewCoordinator = nil
    }
}

extension ViewController: MeetHourViewDelegate {
    func conferenceTerminated(_ data: [AnyHashable: Any]!) {
        DispatchQueue.main.async {
            self.pipViewCoordinator?.hide { _ in self.cleanUp() }
        }
    }

    func enterPicture(inPicture data: [AnyHashable: Any]!) {
        DispatchQueue.main.async {
            self.pipViewCoordinator?.enterPictureInPicture()
        }
    }
}
