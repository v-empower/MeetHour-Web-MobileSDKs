# Meet Hour iOS examples (Swift, Objective-C)

Two apps, [swift](swift/MeetHourSDKTest) and [objc](objc/MeetHourSDKTest), with the same join screen for the
Meet Hour iOS SDK (`MeetHourSDK` 5.0.31 from CocoaPods), each with a screen-sharing broadcast extension.

## Requirements

| | Oldest supported | Newest tested |
|---|---|---|
| iOS | 15.1 | 26.5 simulator |
| Xcode / CocoaPods | Xcode 16, CocoaPods 1.16 | Xcode 27.3 |

## Setup

```bash
cd Mobile/Native/ios/swift/MeetHourSDKTest   # or objc/MeetHourSDKTest
pod install
open MeetHourSDKTest.xcworkspace
```

Set your team in Signing & Capabilities for both targets to run on a device.

## Config (`Info.plist`)

| Key | Default | Use |
|---|---|---|
| `MeetHourBackendURL` | `http://localhost:3000/api` | Token backend (editable in the app) |
| `MeetHourServerURL` | `https://meethour.io` | Conference server |

App Transport Security allows plain HTTP only on the local network (`NSAllowsLocalNetworking`).

## Token backend

The native SDKs have no REST client, so these apps only join. They ask your backend for a meeting JWT:
`POST {backend}/jwt` with `{"meeting_id": "..."}` answers `{"jwt": "...", "pcode": "..."}`. The backend holds your
Meet Hour client ID, client secret and password; none are in the app. The Node.js example's `/api` implements it
(contract in [Web/_shared/PAGES.md](../../../Web/_shared/PAGES.md#token-backend-spa-and-mobile-examples)). To try
without a backend, join as a guest. Scheduling and the other API screens are in the Flutter and React Native examples.

## Screen

**Join** — "Choose a meeting and how you want to join.": meeting ID or link, your name, join as Moderator (JWT
from the backend) or Guest (no JWT), conference options (microphone off, camera off, audio only, pre-join page,
hide invite functions), token backend URL. Shared design colours.

---

# SDK reference

## Using the SDK via Swift Package Manager (SPM)

In Xcode use File → Add Package Dependencies with https://github.com/v-empower/meethour-ios-sdk-releases, choose the exact version, and pick one product:
1. `MeetHourSDK` (for Objective-C, Swift and Flutter apps)
2. `MeetHourSDK-ReactNative` (for React Native apps)
3. `MeetHourBroadcastExtension` (optional, link it to a Broadcast Upload Extension target for screen sharing)

The minimum deployment target is iOS 15.1. These examples use CocoaPods with exactly MeetHourSDK 5.0.31 (below). With
SPM, pick exactly 5.0.27 until the 5.0.28 to 5.0.31 downloads exist (those release tags point to missing binaries).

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

## Latest Version - 5.0.31 (CocoaPods; 5.0.27 with SPM)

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
    pod 'MeetHourSDK', '5.0.31'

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
     pod 'MeetHourSDK/BroadcastExtension', '5.0.31'
   end
   ```
   Use the same version as your `MeetHourSDK` pod. With Swift Package Manager,
   add the `MeetHourBroadcastExtension` product to the extension target instead.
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