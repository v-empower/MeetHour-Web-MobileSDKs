# Meet Hour React Native example

The React Native example for [react-native-meet-hour-sdk](https://www.npmjs.com/package/react-native-meet-hour-sdk):
the REST API through `MeetHourClient` (every public v1.2 endpoint) and the conference through `MeetHourView` /
`launchMeetHourView`. Same screens, titles and flows as the Flutter and web examples, in the Meet Hour dashboard's
look (`src/styles/styles.js`: primary #4B6790; the Meet Hour logo in white on a blue header).

## Requirements

| | Oldest supported | Newest tested |
|---|---|---|
| Node.js | 22 | 26 |
| React Native | 0.84.1 (the version the native Meet Hour SDK 5.0.x is built with) | 0.84.1 |
| Android | 7.0 (API 24) | API 36 |
| iOS | 15.1 | Xcode 27 |

The conference view needs the React Native version the native SDK bundles (Android `meet-hour-sdk` 5.0.27 uses
`react-android` 0.84.1), so the example stays on 0.84 until a native SDK release moves. SDK 3.1.0 adds
`MeetHourClient`; until it is on npm, `package.json` takes it from the SDK's `master` branch.

## Setup

```bash
cd Mobile/ReactNative/MeetHourSDKTest
npm install
cd ios && pod install && cd ..
npm run android   # or: npm run ios
npm test && npm run typecheck
```

End-to-end against a real API (your token backend and the API it points at; nothing secret is read by the test):

```bash
MEETHOUR_E2E_BACKEND=http://127.0.0.1:3000/api MEETHOUR_E2E_API=https://api.meethour.io npx jest e2e
```

It creates a meeting, a contact and a webinar meeting, and deletes the meeting and the contact again.

## Config (`src/config.ts`)

| Name | Default | Use |
|---|---|---|
| `BACKEND_URL` | empty (set it on the Settings screen) | Your token backend |
| `API_BASE_URL` | `https://api.meethour.io` | Meet Hour API |
| `SERVER_URL` | `https://meethour.io` | Conference server |

## Token backend (no secrets in the app)

The app never holds your Meet Hour client secret or account password. It calls a small backend that holds them
(in its `.env`) and signs in for it. The Node.js example's `/api` is that backend; any backend with the same routes
works (contract in [Web/_shared/PAGES.md](../../Web/_shared/PAGES.md#token-backend-spa-and-mobile-examples)):

| Route | Answer |
|---|---|
| `POST {backend}/token` | `{"access_token": "..."}` |
| `POST {backend}/jwt` with `{"meeting_id": "..."}` | `{"jwt": "...", "pcode": "..."}` |

The access token can do anything your account can. That's fine on your own machine; in production put your own
user sign-in in front of the backend. On the Android emulator your computer is `10.0.2.2`; on the iOS simulator it
is `localhost`.

## Screens

The tab bar has Home, Meetings, Schedule, Join and More. More lists the other screens in the web examples' sidebar
sections: Start (Settings), People (Contacts, Hosts), Content (Recordings, Transcriptions), Insights (Analytics),
Webinars, Account (Subscription, Notifications) and Developer (Webhooks, API Explorer). Every screen starts with a
header card (icon chip, title, subtitle).

| Screen | Title / subtitle | SDK calls |
|---|---|---|
| Home | Welcome / Connect your Meet Hour developer account, then schedule your first meeting. | `account.getUserDetails`, `account.getDashboard` |
| Settings | Token backend URL, Save & connect, Disconnect | `account.getUserDetails` |
| Meetings | Upcoming, past, missed and archived meetings (tabs, paging, Join, Archive, Delete) | `meetings.upcomingMeetings`, `completedMeetings`, `missedMeetings`, `archivedMeetings`, `archiveMeeting`, `deleteMeeting` |
| Meeting details | Details, meeting tools, invitees, occurrences (cancel / delete one; Flutter also edits one), Cancel, Delete, Join | `meetings.viewMeeting`, `cancelMeeting`, `deleteMeeting`, `deleteOccurrence`, `updateOccurrence` |
| Schedule | Create a meeting now, or schedule one for later. Meeting tools: Whiteboard, LivePad, Presentation mode, Share audio, Share video (on by default) | `utility.getTimezones`, `contacts.listContacts`, `meetings.scheduleMeeting` |
| Join | Choose a meeting and how you want to join (organizer, moderators, participants, guest) | `meetings.viewMeeting`, `meetings.generateJwt` |
| Contacts | People you can invite to meetings (search, add, edit, delete; groups) | `contacts.listContacts`, `searchContacts`, `addContact`, `editContact`, `deleteContact`, `listGroups`, `addGroup`, `listGroupContacts` |
| Hosts | Licensed hosts on your subscription and what they may do (add from contacts, permission switches per host, remove) | `hosts.listHosts`, `addHost`, `deleteHost`, `getHostPermissions`, `saveHostPermissions`, `contacts.listContacts`, `subscriptions.mySubscription` |
| Recordings | Cloud recordings (play, delete, default storage) | `recordings.listRecordings`, `getRecording`, `deleteRecording`, `storage.saveDefaultStorage` |
| Transcriptions | Meeting transcripts and your transcription quota (quota tiles, list, transcript viewer) | `recordings.getTranscriptionQuota`, `listTranscriptions`, `viewTranscription` |
| Analytics | How your meetings are used (date range, tiles, per-meeting v1.2 and v1.3, feedback; plan limits as a warning) | `analytics.usageAnalytics`, `listAnalytics`, `meetingAnalytics`, `meetingAnalyticsV13`, `meetingFeedback` |
| Webinars | Webinars with registration, panelists and an audience: list and a schedule form (start, duration, time zone, audience mode, registration none / landing page / own page with capacity, Notify people). Needs the Webinar plan; otherwise an upgrade notice | `webinars.listWebinars`, `scheduleWebinar` |
| Webinar details | Tabs **Overview** (details, role links with Share and Join as, Remove webinar), **Registration** (mode, open, external URL, capacity, closes at, form fields, custom questions, landing page, banner upload or remove, media upload, price, reminders), **Registrants** (view join link, resend, delete one or many, add, import from paste / CSV file / contact group, export CSV), **Payments** (amounts in minor units with the currency, status badges), **People** (add with role, destination and notify; change role or destination; remove; an info notice where the server has no participants API yet) | `webinars.viewWebinar`, `webinarToken`, `deleteWebinar`, `viewRegistration`, `updateRegistration`, `uploadRegistrationMedia`, `listRegistrants`, `createRegistrant`, `viewRegistrant`, `resendRegistrantEmail`, `deleteRegistrants`, `importRegistrants`, `exportRegistrants`, `listWebinarPayments`, `listParticipants`, `addParticipant`, `updateParticipant`, `removeParticipant`, `contacts.listGroups` |
| Subscription | Your plan, licences and billing (plan card, features, refund preview; licences, pause, resume, cancel scheduled change, cancel, switch, each behind a confirm that says what happens) | `subscriptions.mySubscription`, `listUserSubscriptions`, `refundPreview`, `updateLicenceQuantity`, `pauseSubscription`, `resumeSubscription`, `cancelSubscription`, `cancelScheduledChange`, `switchSubscription`, `account.getCurrentSubscriptionFeatures` |
| Notifications | What Meet Hour has told you (unread badges, mark read / all read, settings switches) | `notifications.notificationCentre`, `markNotificationsRead`, `saveNotificationSettings` |
| Webhooks | Events Meet Hour sends to this example. A phone can't receive webhooks: the screen shows your backend's receiver URL to paste in the portal (for the Node.js example `http://host:3000/webhooks/meethour`) and the last events it stored, with the signature check result | token backend `GET {backend}/webhooks/events` (optional route) |
| API Explorer | Call any endpoint and see the raw request and response: all 114 endpoints from the SDK's `ENDPOINTS` table (search or pick a module), JSON body prefilled with the required fields, Send, status, request and response. `login`, `refreshToken` and `forgotPassword` stay on the backend | `client.call(name, body)` |

Uploads (webinar banner and media, registrant CSV) use
[@react-native-documents/picker](https://github.com/react-native-documents/document-picker): one maintained picker
for iOS and Android, New Architecture support, React Native 0.79 or later, no storage permission. The picked
`{uri, name, type}` goes to the SDK as it is, which sends the request as multipart/form-data.

Every screen ends with **API calls on this screen**: the SDK methods it uses and the last raw request and response.

## Screenshots

On an Android 15 emulator, connected to an account with sample data:

| Home | Meetings |
|---|---|
| ![Home](screenshots/home.png) | ![Meetings](screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](screenshots/schedule.png) | ![Join](screenshots/join.png) |

---

# SDK reference

## Usage

In this SDK, you can make APIs calls and allow join the conference in Native View or React Native View.

```jsx
import MeetHour, {MeetHourView, ApiServices} from 'react-native-meet-hour-sdk';
import React, {useState, useEffect} from 'react';
import {
  StyleSheet,
  View,
  Pressable,
  Text,
  Platform,
  Alert
} from 'react-native';

const loginBody = {
  client_id: '',
  client_secret: '',
  username: '',
  password: '',
};

const ScheduleBody = {
  meeting_name: 'Quick Meeting',
  agenda: '',
  passcode: '123456',
  meeting_date: '23-02-2025', // Make sure you give a future date for this parameter
  meeting_time: '11:30',
  meeting_meridiem: 'AM',
  timezone: 'Asia/Kolkata',
  instructions: 'Team call',
  is_show_portal: 0,
  options: ['ALLOW_GUEST', 'JOIN_ANYTIME'],
  // attend: [] // Pass the values as per documentation.
  // hostusers: []
};

let getJWTBody = {
  meeting_id: '',
};

const conferenceOptions = {
  room: '',
  token: '', // JWT Token
  pcode: '', //Dynamic Password of Conference. Will get from Schedule API & ViewMeeting APIs
  audioMuted: false,
  videoMuted: false,
  prejoinPageEnabled: true, // Make it false to Skip PrejoinPage
  disableInviteFunctions: true, // To disable invite functions in Mobile SDK.
};

function App() {
  const [showMeetHourView, setShowMeetHourView] = useState(false);

  useEffect(() => {
    if (conferenceOptions.room !== '') {
      if (Platform.OS === 'android') {
        startMeetHourAsNativeController(); // Recommeneded to use for Android if you require Screen Sharing functionality.
      } else {
        setShowMeetHourView(true);
      }
    }
  }, [conferenceOptions.token]);

  const Apicalls = async () => {
    try {
      let loginResponse = await ApiServices.login(loginBody);
      let scheduleResponse = await ApiServices.scheduleMeeting(
        loginResponse.access_token,
        ScheduleBody,
      );

      conferenceOptions.room = scheduleResponse.data?.meeting_id;

      getJWTBody.meeting_id = scheduleResponse.data?.meeting_id;

      conferenceOptions.pcode = scheduleResponse.data?.pcode;

      let generateJWTResponse = await ApiServices.generateJwt(
        loginResponse.access_token,
        getJWTBody,
      );

      conferenceOptions.token = generateJWTResponse.jwt;
    } catch (error) {
      console.log(error);
      Alert.alert("Credentials Error", "API calls failing. Please add Client ID and Client Secret"+error);
    }
  };

  Apicalls();

  const startMeetHourAsNativeController = async () => {
    /* 
      Mode 1 - Use this mode for Android when you require screen sharing functionality.
    */

    await MeetHour.launchMeetHourView(conferenceOptions);

    /*
      Note:
        MeetHour.launchMeetHourView will return a promise, which is resolved once the conference is terminated and the MeetHourView is dismissed.
    */
  };

  /*
    The localParticipant leaves the current conference.
  */
  const hangUp = () => {
    MeetHour.hangUp();
  };

  if (showMeetHourView) {
    /* Mode 2 - Starts MeetHour as a React Native View */

    return (
      <MeetHourView
        style={styles.mHView}
        options={conferenceOptions}
        onConferenceTerminated={(_) => setShowMeetHourView(false)}
        onConferenceJoined={(e) => console.log(e.nativeEvent)}
        onConferenceWillJoin={(e) => console.log(e.nativeEvent)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <Pressable
        onPress={startMeetHourAsNativeController}
        style={({pressed}) => [styles.pressable, {opacity: pressed ? 0.5 : 1}]}>
        <Text style={styles.pressableText}>
          Start MeetHour on top of RN Application
        </Text>
      </Pressable>
      <Pressable
        onPress={() => setShowMeetHourView(true)}
        style={({pressed}) => [styles.pressable, {opacity: pressed ? 0.5 : 1}]}>
        <Text style={styles.pressableText}>Start MeetHour as a React Native View</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressable: {
    width: '80%',
    borderRadius: 15,
    height: 50,
    marginVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#4f6790',
  },
  pressableText: {
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'center',
    color: '#fff',
  },
  mHView: {
    flex: 1,
  },
});

export default App;
```

See [Options](#options) for further information.

## iOS install

1.) This library uses Swift code, so make sure that you have created the `Objective-C bridging header file`.

If not, open your project in Xcode and create an empty Swift file.

Xcode will ask if you wish to create the bridging header file, please choose yes.

For more information check [Create Objective-C bridging header file](https://developer.apple.com/documentation/swift/imported_c_and_objective-c_apis/importing_objective-c_into_swift).

2.) Replace the following code in AppDelegate.m (ONLY required for mode 1. If you're using mode 2, skip this step):

```objective-c
UIViewController *rootViewController = [UIViewController new];
rootViewController.view = rootView;
self.window.rootViewController = rootViewController;
```

with this one

```objective-c
UIViewController *rootViewController = [UIViewController new];
UINavigationController *navigationController = [[UINavigationController alloc]initWithRootViewController:rootViewController];
navigationController.navigationBarHidden = YES;
rootViewController.view = rootView;
self.window.rootViewController = navigationController;
```

This will create a navigation controller to be able to navigate between the MeetHour component and your react native screens.

3.) Add the following lines to your `Info.plist`

```xml
<key>NSCameraUsageDescription</key>
<string>Camera Permission</string>
<key>NSMicrophoneUsageDescription</key>
<string>Microphone Permission</string>
<key>NSCalendarUsageDescription</key>
<string>Calendar Permission</string>
```

4.) Modify your platform version in Podfile and Xcode to have platform version `12.0` or above.

5.) In Xcode, under `Build settings` set `Enable Bitcode` to `No` and `Always Embed Swift Standard Libraries` to `Yes`.

6.) In Xcode, under `Signing & Capabilities` add the capability `Background Modes` and check `Voice over IP`. Otherwise, it won't work well in background.

7.) Clean your project and run `npx pod-install`.

## iOS screen sharing on iOS (with "Share your device's audio")

Apple only allows screen sharing through a **Broadcast Upload Extension** inside
your app. The Meet Hour SDK ships that extension's code, so you don't write any.
Users can share their screen and, when they tick **Share your device's audio**,
also the sound other apps are playing (for example a YouTube video).

#### Already have a broadcast extension?

Two changes, after updating to react-native-meet-hour-sdk 3.0.47 or later (3.1.0 uses MeetHourSDK 5.0.31):

1. **Podfile** - add the SDK's extension code to your extension target, then run `pod install`:
   ```ruby
   target 'YourBroadcastExtension' do
     use_frameworks! :linkage => :static
     pod 'MeetHourSDK/BroadcastExtension', '5.0.31'
   end
   ```
   Use exactly the `MeetHourSDK` version your `react-native-meet-hour-sdk` uses
   (5.0.31 for react-native-meet-hour-sdk 3.1.0, 5.0.27 for 3.0.47; see `MeetHourSDK` in your
   `ios/Podfile.lock`).
   A different version installs the SDK twice and breaks the build.
2. **Your extension's `Info.plist`**:
   - under `NSExtension`, set `NSExtensionPrincipalClass` to `MHBroadcastSampleHandler`
   - add `RTCAppGroupIdentifier` = your app group (the same value as in your app's `Info.plist`)

Your old extension files (`SampleHandler`, `SampleUploader`, `SocketConnection`,
`DarwinNotificationCenter`) are no longer used; you can delete them. Keep at
least one source file in the extension target (an empty `.m` file is enough),
otherwise Xcode builds the extension without its executable and the app won't install.

If you don't make these changes, screen sharing keeps working as before, just
without the device-audio option.

#### Setting up screen sharing for the first time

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

## Android install

1.) Add the Meet Hour Maven repository. On current React Native (Gradle 8, `settings.gradle` with `dependencyResolutionManagement`), add it there; on older projects add it to `allprojects.repositories` in `android/build.gradle`. `jcenter()` is shut down: use `google()` and `mavenCentral()`.

```groovy
// android/settings.gradle (or allprojects { repositories { ... } } in android/build.gradle)
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven { url "https://www.jitpack.io" }
        maven { url "https://repo.meethour.io/maven/releases/" } // <---- Add this line
    }
}
```

No `bundleAssetName` / `getBundleAssetName` changes are needed: keep React Native's defaults.

2.) In the `<application>` section of `android/app/src/main/AndroidManifest.xml`, add (ONLY required for mode 1. If you're using mode 2, skip this step)

```xml
<activity
    android:configChanges="keyboard|keyboardHidden|orientation|screenLayout|screenSize|smallestScreenSize"
    android:launchMode="singleTask"
    android:resizeableActivity="true"
    android:supportsPictureInPicture="true"
    android:windowSoftInputMode="adjustResize"
    android:name="go.meethour.io.react.sdk.MeetHourActivityExtended">
</activity>
```

3.) And set your minSdkVersion to be at least 24.

```groovy
buildscript {
    ext {
        buildToolsVersion = "33.0.1"
        minSdkVersion = 24 // <-- this line
        compileSdkVersion = 33
        targetSdkVersion = 33
        ndkVersion = "20.1.5948944"
    }
    ...
}
```

4.) Remove allow back up from Androidmanifest.xml

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
  package="com.sdktest">

    <uses-permission android:name="android.permission.INTERNET" />

    <application
      android:name=".MainApplication"
      android:label="@string/app_name"
      android:icon="@mipmap/ic_launcher"
      android:roundIcon="@mipmap/ic_launcher_round"
      android:allowBackup="false" <-- this line
      android:theme="@style/AppTheme">
      <activity
        android:name=".MainActivity"
        android:label="@string/app_name"
        android:configChanges="keyboard|keyboardHidden|orientation|screenSize|uiMode"
        android:launchMode="singleTask"
        android:windowSoftInputMode="adjustResize">
        <intent-filter>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent-filter>
      </activity>
    </application>
</manifest>
```

## Options

| key           | Data type | Default             | Description                                                                                                     |
| ------------ | --------- | ------------------- | --------------------------------------------------------------------------------------------------------------- |
| room         | string    | required            | Room name for Meet Hour                                                                                        |
| serverUrl    | string    | https://meethour.io | Valid server URL                                                                                                |
| token        | string    | ""                  | JWT token  
| pcode        | string    | ""                  | Password of meeting to be passed dynamically                                                                    |
| subject      | string    | ""                  | Conference subject (will change the global subject for all participants)                                        |
| audioOnly    | boolean   | false               | Controls whether the participant will join the conference in audio-only mode (no video is sent or recieved)     |
| audioMuted   | boolean   | false               | Controls whether the participant will join the conference with the microphone muted                             |
| videoMuted   | boolean   | false               | Controls whether the participant will join the conference with the camera muted                                 |
| prejoinPageEnabled   | boolean   | true        |  Make it true to Skip PrejoinPage  
| disableInviteFunctions | boolean   | true      |  To disable invite functions in Mobile SDK 
| userInfo     | object    | {}                  | Object that contains information about the participant starting the meeting. See [UserInfo](#userinfo)          |
| featureFlags | object    | {}                  | Object that contains information about which feature flags should be set. See below for more info.              |

## Troubleshooting

### Android: screen sharing does not start

- With `react-native-meet-hour-sdk` 3.0.47 and earlier, use mode 1, `MeetHour.launchMeetHourView(...)`. The `<MeetHourView>` component (mode 2) does not receive the answer to Android's screen capture dialog there, so screen sharing cannot start. This is fixed in the next release.
- On some phones, screen sharing can also fail to start in mode 1 with Meet Hour Android SDK 5.0.27 and earlier. This is fixed in the next SDK release. Update `react-native-meet-hour-sdk` once it is out and publish a new build of your app.

### Duplicate classes

If your having problems with `duplicate_classes` errors, try exclude them from the react-native-meet-hour-sdk project implementation with the following code:

```groovy
implementation(project(':react-native-meet-hour-sdk')) {
  
      // Un-comment below if using hermes
//    exclude group: 'com.facebook',module:'hermes'

      // Un-comment any packages below that you have added to your project to prevent `duplicate_classes` errors
//     exclude group: 'com.facebook.react',module:'react-native-locale-detector'
//     exclude group: 'com.facebook.react',module:'react-native-vector-icons'
//     exclude group: 'com.facebook.react',module:'react-native-async-storage'
//     exclude group: 'com.facebook.react',module:'react-native-community_netinfo'
//     exclude group: 'com.facebook.react',module:'react-native-svg'
//     exclude group: 'com.facebook.react', module:'react-native-gesture-handler'
//     exclude group: 'com.facebook.react',module:'react-native-fetch-blob'
//     exclude group: 'com.facebook.react',module:'react-native-webview'
//     exclude group: 'com.facebook.react',module:'react-native-linear-gradient'
//     exclude group: 'com.facebook.react',module:'react-native-sound'
//     exclude group: 'com.facebook.react',module:'react-native-add-calendar-event'
}
```


If you are having problems -> Suggestion: add 'tools:replace="android:exported"' to <provider> element at AndroidManifest.xml to override.

Please add the below code in manifest.xml

```
    <provider
        android:name="com.reactnativecommunity.webview.RNCWebViewFileProvider"
        android:authorities="${applicationId}.fileprovider"
        android:enabled="false"
        android:exported="true"
        tools:replace="android:authorities,android:exported">
    </provider>
```

