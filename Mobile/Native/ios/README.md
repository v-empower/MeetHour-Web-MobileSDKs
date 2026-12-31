# Meet Hour iOS examples (Swift, Objective-C)

Two apps, [swift](swift/MeetHourSDKTest) (SwiftUI) and [objc](objc/MeetHourSDKTest) (UIKit), with the same pages as the
web examples, in the Meet Hour design. They call the REST API with the Meet Hour Swift SDK (`MeetHourAPI`) and join
meetings with the iOS conference SDK (`MeetHourSDK` 5.0.32 from CocoaPods). Each has a screen-sharing broadcast
extension whose code is the Swift SDK's `MeetHourBroadcastExtension` product (see "Screen sharing on iOS" below).

## Requirements

| | Oldest supported | Newest tested |
|---|---|---|
| iOS | 15.1 | 26.5 simulator |
| Xcode / CocoaPods | Xcode 16, CocoaPods 1.16 | Xcode 27.3 |

## Setup

The apps use the [Swift SDK](https://github.com/v-empower/MeetHour-Swift-SDK) as a local Swift package, cloned next to
this repository (a sibling of `MeetHour-Web-MobileSDKs`):

```bash
git clone https://github.com/v-empower/MeetHour-Swift-SDK.git meethour-swift-sdk
cd MeetHour-Web-MobileSDKs/Mobile/Native/ios/swift/MeetHourSDKTest   # or objc/MeetHourSDKTest
pod install
open MeetHourSDKTest.xcworkspace
```

The Xcode projects reference the package at `../../../../../../meethour-swift-sdk` (the folder next to the repository).
If you keep it elsewhere, remove the `MeetHourAPI` package in Xcode and add it again from your folder
(File > Add Package Dependencies > Add Local…), or add it by its GitHub URL instead.

Set your team in Signing & Capabilities for both targets to run on a device.

## Config (`Info.plist`, editable in Settings)

| Key | Default | Use |
|---|---|---|
| `MeetHourBackendURL` | `http://localhost:3000/api` | Token backend |
| `MeetHourApiURL` | `https://api.meethour.io` | Meet Hour API server (a local API works too) |
| `MeetHourServerURL` | `https://meethour.io` | Conference server |

App Transport Security allows plain HTTP only on the local network (`NSAllowsLocalNetworking`).

## Token backend

The apps never hold your client secret or password. They ask your backend (the Node.js example's `/api`, or any
backend with the same routes, see [Web/_shared/PAGES.md](../../../Web/_shared/PAGES.md#token-backend-spa-and-mobile-examples)):

- `POST {backend}/token` → `{"access_token": "..."}`: the access token for `MeetHourClient(accessToken:)`, kept in memory;
- `POST {backend}/jwt` with `{"meeting_id": "..."}` → `{"jwt", "pcode"}`: joining as moderator;
- `GET {backend}/webhooks/events` → `{"events": [...]}`: the Webhooks page.

To try without a backend, join as a guest.

## Pages

Tabs **Home**, **Meetings**, **Schedule**, **Join**, **More**; each page starts with the header card and ends with
"API calls on this page" (the SDK methods and the last request and response).

| Page | What it does (SDK calls) |
|---|---|
| Home | Next meeting with Join now, quick actions, stats (`meetings.upcomingMeetings`, `account.getDashboard`) |
| Meetings | Upcoming / Past / Missed / Archived with paging; Organizer / Invited / Recurring badges; Join; Archive and Delete for organizers, Decline for invitees |
| Meeting details | Details, meeting tools, invitees, occurrences (edit / delete one), Edit, Archive, Delete, Decline (`viewMeeting`, `updateOccurrence`, `deleteOccurrence` …) |
| Schedule | 1 Basics, 2 When (time zone, recurrence), 3 People (participants, moderators from contacts), 4 Meeting tools; also edits a meeting (`scheduleMeeting`, `editMeeting`, `getTimezones`, `listContacts`) |
| Join | Meeting ID or link, Moderator (JWT from the backend) / Guest, conference options; other pages hand it a meeting or a webinar role token |
| Contacts | Contacts (search, add, edit, delete, add selected to a group) and Groups (add, rename, members, remove, CSV import, delete) |
| Hosts | Hosts, add from contacts, remove, permissions checklist |
| Recordings | List with storage badge, play, download, delete, default storage |
| Transcriptions | Quota tiles, list, transcript |
| Analytics | Date range, usage tiles, per-meeting analytics (v1.2 and v1.3), feedback |
| Webinars | List, schedule (audience, registration none / page / external, capacity, notify) |
| Webinar details | Overview (role links, join as a role), Registration (mode, fields, questions, highlights, price, reminders, banner and media upload), Registrants (add, import, export CSV, resend, delete), Payments, People (add, change role or destination, remove; an info notice if the server answers 404) |
| Subscription | Plan, features, licences, pause / resume / cancel / switch, each behind a confirm |
| Notifications | Inbox with unread badges, mark read, settings |
| Webhooks | The receiver URL to paste in the portal and the events your backend received, with the signature check |
| API Explorer | Any of the 114 endpoints by name, JSON body prefilled with the required fields, raw response |
| Settings | Token backend and API server URLs, connect, disconnect |

Plan limits (for example webinars without the Webinar plan) show the API's message as a warning with an upgrade
link; other API errors show the API's message.

## Screenshots

The Swift app on the iPhone 17 simulator (iOS 26.5), connected to an account with sample data:

| Home | Meetings |
|---|---|
| ![Home](screenshots/home.png) | ![Meetings](screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](screenshots/schedule.png) | ![Join](screenshots/join.png) |

---

# SDK reference

## Using the SDK via Swift Package Manager (SPM)

In Xcode use File → Add Package Dependencies with https://github.com/v-empower/meethour-ios-sdk-releases, choose the exact version, and pick one product:
1. `MeetHourSDK` (for Objective-C, Swift and Flutter apps)
2. `MeetHourSDK-ReactNative` (for React Native apps)
3. `MeetHourBroadcastExtension` (optional, link it to a Broadcast Upload Extension target for screen sharing)

The minimum deployment target is iOS 15.1. These examples use CocoaPods with exactly MeetHourSDK 5.0.32 (below); with
SPM, pick exactly 5.0.32 too. Versions 5.0.28 to 5.0.31 have no SPM downloads, so skip them.

## Using the SDK via Cocoapods

## For iOS - Pod Update

Always run below command if you want to get latest MeetHourSDK Pod file.

```
pod update MeetHourSDK
pod update MeetHourSDK or pod install --repo-update
```

```
For Apple M1 Silicon Chip
arch -x86_64 pod update MeetHourSDK or arch -x86_64 pod install --repo-update
```

## Latest Version - 5.0.32

This repository contains the binaries for the **[Meet Hour]() iOS SDK**. Each
release is tagged in this repository and is composed of 2 frameworks:

- MeetHourSDK.xcframework
- WebRTC.xcframework

It is **strongly advised** to use the provided WebRTC framework and not
replace it with any other build, since the provided one is known to work
with the SDK.

## Screenshot
![](screenshot.jpeg)

## Using the SDK

The recommended way for using the SDK is by using [CocoaPods](https://cocoapods.org/pods/MeetHourSDK). In order to
do so, add the `MeetHourSDK` dependency to your existing `Podfile` or create
a new one following this example:

```
platform :ios, '15.1'

target 'MeetHourSDKTest' do
    pod 'MeetHourSDK', '5.0.32'

    post_install do |installer|
        installer.pods_project.targets.each do |target|
            target.build_configurations.each do |config|
                config.build_settings['ENABLE_BITCODE'] = 'NO'
            end
        end
    end
end
```

Replace `MeetHourSDKTest` with your project and target names.

Bitcode is not supported, so turn it off for your project.

The SDK uses Swift code, so make sure you select `Always Embed Swift Standard Libraries`
in your project.

Since the SDK requests camera and microphone access, make sure to include the
required entries for `NSCameraUsageDescription` and `NSMicrophoneUsageDescription`
in your `Info.plist` file.

No Google Mobile Ads entries are needed. Up to 5.0.31 the SDK linked Google Mobile Ads
and stopped the app at launch without a `GADApplicationIdentifier` in `Info.plist`;
from 5.0.32 it doesn't, so remove `GADApplicationIdentifier` and `SKAdNetworkItems`
unless your app shows AdMob ads itself.

In order for app to properly work in the background, select the "audio" and "voip"
background modes.

Last, since the SDK shows and hides the status bar based on the conference state,
you may want to set `UIViewControllerBasedStatusBarAppearance` to `NO` in your
`Info.plist` file.


## Screen sharing on iOS (with "Share your device's audio")

Apple only allows screen sharing through a **Broadcast Upload Extension** inside
your app. The Meet Hour SDK ships that extension's code, so you don't write any.
Users can share their screen and, when they tick **Share your device's audio**,
also the sound other apps are playing (for example a YouTube video).

### Already have a broadcast extension?

Two changes, after updating to MeetHourSDK 5.0.27 or later:

1. **Podfile** - add the SDK's extension code to your extension target, then run `pod install`:
   ```ruby
   target 'YourBroadcastExtension' do
     pod 'MeetHourSDK/BroadcastExtension', '5.0.32'
   end
   ```
   Use the same version as your `MeetHourSDK` pod. Or, without the pod: link the
   `MeetHourBroadcastExtension` product of the [Meet Hour Swift SDK](https://github.com/v-empower/MeetHour-Swift-SDK)
   (Swift Package Manager) to the extension target, as the example apps here do; then the
   extension's Podfile target needs no pods. Use one or the other, not both.
2. **Your extension's `Info.plist`**:
   - under `NSExtension`, set `NSExtensionPrincipalClass` to `MHBroadcastSampleHandler`
   - add `RTCAppGroupIdentifier` = your app group (the same value as in your app's `Info.plist`)

Your old extension files (`SampleHandler`, `SampleUploader`, `SocketConnection`,
`DarwinNotificationCenter`) are no longer used; you can delete them. Keep at
least one source file in the extension target (an empty `.m` file is enough),
otherwise Xcode builds the extension without its executable and the app won't install.

If you don't make these changes, screen sharing keeps working as before, just
without the device-audio option.

### Setting up screen sharing for the first time

1. In Xcode, add a **Broadcast Upload Extension** target (File > New > Target)
   and delete the `SampleHandler` file Xcode creates in it. Then add one empty
   `.m` file to the extension target (File > New > File > Objective-C File):
   Xcode only builds the extension when it has at least one source file.
2. Create an **App Group** and enable it for both the app and the extension
   (Signing & Capabilities).
3. Do steps 1 and 2 from the section above.
4. In your **app's** `Info.plist`, add:
   - `RTCAppGroupIdentifier` = your app group
   - `RTCScreenSharingExtension` = the extension's bundle identifier
   - `UIBackgroundModes` with `audio` and `voip`, so your voice and the shared
     device audio keep reaching the meeting while you are in another app

All future screen-sharing updates arrive with SDK updates; the extension never
needs changing again.

# POD INSTALL
```
pod install
```

## API

The API is documented [here](API.md).

## Issues

Please report all issues related to this SDK to the [Meet Hour]() repository.

[CocoaPods]: https://cocoapods.org/pods/MeetHourSDK
[DownloadSDK]: https://github.com/v-empower/meethour-ios-sdk-releases