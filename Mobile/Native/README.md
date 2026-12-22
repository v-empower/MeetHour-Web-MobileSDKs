# Meet Hour native SDK examples

Join-screen apps for the native Meet Hour SDKs, in the shared examples design. The native SDKs have no REST client,
so each app gets a meeting JWT from your token backend (`POST {backend}/jwt`) and joins; no Meet Hour secret is in
any app. For scheduling and the other API screens see the Flutter and React Native examples.

| Folder | Language | SDK | Minimum |
|---|---|---|---|
| [android/java](android/java/MeetHourSDKTest) | Java 17 | meet-hour-sdk 5.0.27 | Android 7.0 (API 24) |
| [android/kotlin](android/kotlin/MeetHourSDKTest) | Kotlin (AGP 9 built-in) | meet-hour-sdk 5.0.27 | Android 7.0 (API 24) |
| [ios/swift](ios/swift/MeetHourSDKTest) | Swift 5 | MeetHourSDK 5.0.31 | iOS 15.1 |
| [ios/objc](ios/objc/MeetHourSDKTest) | Objective-C | MeetHourSDK 5.0.31 | iOS 15.1 |

Setup and config: [android/README.md](android/README.md), [ios/README.md](ios/README.md). Both iOS apps include a
screen-sharing broadcast extension that uses the SDK's `MHBroadcastSampleHandler`
([details](ios/README.md#screen-sharing-on-ios-with-share-your-devices-audio)).
