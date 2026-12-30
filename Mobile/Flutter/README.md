# Meet Hour Flutter example (Android, iOS)

The Flutter example for the [meet_hour](https://pub.dev/packages/meet_hour) SDK: the REST API through
`MeetHourClient` (every public v1.2 endpoint) and the conference through the plugin. Same screens, titles and flows
as the web examples ([Web/_shared/PAGES.md](../../Web/_shared/PAGES.md)), in the Meet Hour dashboard's look
(`lib/theme/app_theme.dart`: primary #4B6790, Roboto, the Meet Hour logo as a vector in `assets/meethour_logo.svg`).
Phones get a bottom bar; from 900 px wide (tablets, web) a blue sidebar with the content in a rounded panel.
The [Flutter web example](../../Web/Flutter) runs this same app.

## Requirements

| | Oldest supported | Newest tested |
|---|---|---|
| Flutter / Dart | 3.22 / 3.4 | 3.50.4 stable |
| Android | 7.0 (API 24) | API 36 |
| iOS | 15.1 | Xcode 27 |

`meet_hour` 5.1.0 adds `MeetHourClient`. Until it is on pub.dev, `pubspec.yaml` takes it from the SDK's pull
request branch (`feat/v1.2-full-coverage`); then replace that block with `meet_hour: ^5.1.0`.

## Setup

```bash
cd Mobile/Flutter/MeetHourSDKTest
flutter pub get
flutter run --dart-define=MEETHOUR_BACKEND_URL=http://10.0.2.2:3000/api
flutter test
```

## Config (`--dart-define`)

| Name | Default | Use |
|---|---|---|
| `MEETHOUR_BACKEND_URL` | empty (set it on the Settings screen) | Your token backend |
| `MEETHOUR_BASE_URL` | `https://api.meethour.io` | Meet Hour API |
| `MEETHOUR_SERVER_URL` | `https://meethour.io` | Conference server |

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

| Screen | Title / subtitle | SDK calls |
|---|---|---|
| Home | Welcome / Connect your Meet Hour developer account, then schedule your first meeting. | `account.getUserDetails`, `account.getDashboard` |
| Settings | Token backend URL, Save & connect, Disconnect | `account.getUserDetails` |
| Meetings | Upcoming, past, missed and archived meetings (tabs, paging, Join, Archive, Delete) | `meetings.upcomingMeetings`, `completedMeetings`, `missedMeetings`, `archivedMeetings`, `archiveMeeting`, `deleteMeeting` |
| Meeting details | Details, meeting tools, invitees, occurrences (cancel / delete one; Flutter also edits one), Cancel, Delete, Join | `meetings.viewMeeting`, `cancelMeeting`, `deleteMeeting`, `deleteOccurrence`, `updateOccurrence` |
| Schedule | Create a meeting now, or schedule one for later. Meeting tools: Whiteboard, LivePad, Presentation mode, Share audio, Share video (on by default) | `utility.getTimezones`, `contacts.listContacts`, `meetings.scheduleMeeting` |
| Join | Choose a meeting and how you want to join (organizer, moderators, participants, guest) | `meetings.viewMeeting`, `meetings.generateJwt` |
| Contacts | People you can invite to meetings (search, add, edit, delete; groups) | `contacts.listContacts`, `searchContacts`, `addContact`, `editContact`, `deleteContact`, `listGroups`, `addGroup`, `listGroupContacts` |
| Recordings | Cloud recordings (play, delete, default storage) | `recordings.listRecordings`, `getRecording`, `deleteRecording`, `storage.saveDefaultStorage` |
| Webinars | List and schedule (registration none / landing page / own page, capacity, "Notify people"). A webinar opens in tabs: **Overview** (details, role links, join with a role token), **Registration** (mode, capacity, closing time, form fields, questions, landing page, media, price, reminders, banner), **Registrants** (view with join link, resend, delete one or many, add, import from CSV / pasted lines / a contact group, export CSV), **Payments** and **People** (roles, main stage or backstage, invitations; an info notice where the server has no participants API yet). Needs the Webinar plan; otherwise an upgrade notice | `webinars.listWebinars`, `scheduleWebinar`, `viewWebinar`, `deleteWebinar`, `webinarToken`, `viewRegistration`, `updateRegistration`, `uploadRegistrationMedia`, `createRegistrant`, `listRegistrants`, `viewRegistrant`, `resendRegistrantEmail`, `deleteRegistrants`, `importRegistrants`, `exportRegistrants`, `listWebinarPayments`, `listParticipants`, `addParticipant`, `updateParticipant`, `removeParticipant` |
| Hosts | Licensed hosts on your subscription and what they may do (add from contacts, permissions, remove) | `hosts.listHosts`, `addHost`, `deleteHost`, `getHostPermissions`, `saveHostPermissions`, `contacts.listContacts`, `subscriptions.mySubscription` |
| Transcriptions | Quota, list, transcript viewer | `recordings.getTranscriptionQuota`, `listTranscriptions`, `viewTranscription` |
| Analytics | Usage for a date range, per-meeting analytics (v1.2 and v1.3), feedback | `analytics.usageAnalytics`, `listAnalytics`, `meetingAnalytics`, `meetingAnalyticsV13`, `meetingFeedback` |
| Subscription | Plan, features, licences; pause, resume, cancel, switch, each behind a confirm (billing is real) | `subscriptions.mySubscription`, `listUserSubscriptions`, `refundPreview`, `updateLicenceQuantity`, `pauseSubscription`, `resumeSubscription`, `cancelSubscription`, `cancelScheduledChange`, `switchSubscription`, `account.getCurrentSubscriptionFeatures` |
| Notifications | Inbox with unread badges, mark read, settings | `notifications.notificationCentre`, `markNotificationsRead`, `saveNotificationSettings` |
| Webhooks | The receiver URL (`{backend origin}/webhooks/meethour`) and the events the token backend received | `GET {backend}/webhooks/events` |
| API Explorer | Any of the SDK's endpoints by name, JSON body prefilled with the required fields, raw response | `client.call(name, body)` with `meetHourEndpoints` |

Every screen ends with **API calls on this screen**: the SDK methods it uses and the last raw request and response.

API docs: <https://docs.v-empower.com/docs/MeetHour-API/>. Screenshots are linked from the pull request, not committed.

---

# SDK reference

## Table of Contents
  - [API End Points Supported](#api)
  - [Configuration](#configuration)
    - [WEB](#web)
    - [IOS](#ios)
      - [Podfile](#podfile)
      - [Info.plist](#infoplist)
    - [Android](#android)
      - [Gradle](#gradle)
      - [AndroidManifest.xml](#androidmanifestxml)
      - [Minimum SDK Version 24](#minimum-sdk-version-24)
      - [Proguard](#proguard)
  - [Join A Meeting](#join-a-meeting)
    - [MeetHourMeetingOptions](#meetHourMeetingoptions)
    - [FeatureFlag](#featureflag)
    - [MeetHourMeetingResponse](#meetHourMeetingresponse)
  - [Listening to Meeting Events](#listening-to-meeting-events)
    - [Per Meeting Events](#per-meeting-events)
    - [Global Meeting Events](#global-meeting-events)
  - [Closing a Meeting Programmatically](#closing-a-meeting-programmatically)


<a name="api"></a>

### API End Points Supported

1. To Get Access Token Endpoint : => https://docs.v-empower.com/docs/MeetHour-API/a44a7d7669f91-user-login-get-access-token

   ```
      LoginType LoginObject = LoginType(
        client_id: '',
        client_secret: '',
        grant_type: 'password',
        password: '',
        username: ''
        );

       Map<String, dynamic> response - await ApiServices.login(LoginObject);
   ```

   => You have to pass respective values in the argument section. Hence, to get desired response.

2. To schedule a meeting: => https://docs.v-empower.com/docs/MeetHour-API/2de4b757a6312-meeting-schedule-meeting

   ```
    ScheduleMeetingType ScheduleObject = ScheduleMeetingType(
      meetingName : 'Test',
      agenda: '',
      passcode: '',
      meetingDate: '',
      meetingTime: '',
      meetingMeridiem: '',
      durationhr: '',
      durationmin: '',
      timezone: '',
      isrecurring: '',
      recurringtype: '',
      repeat_interval: '',
      endBy: '',
      enddatetime: '',
      instructions: '',
      is_show_portal: '',
      enablepreregistration: '',
      meetingtopic: '',
      meetingagenda: '',
      options: '',
      attend: '',
      groups: '',
      hostusers: ''
    );

    Map<String, dynamic> response = await ApiServices.scheduleMeeting(token, ScheduleObject);

   ```

3. To Generate JWT Token Endpoint => https://docs.v-empower.com/docs/MeetHour-API/b7e3d0ab3906f-generate-jwt

   ```
      GenerateJwtType JWTObject = GenerateJwtType(
        config: '',
        contactid,
        meetingid,
        uiconfig

      Map<String, dynamic> response =  await ApiServices.generateJwt(token, JWTObject);

      );
   ```

4. To fetch User Details: => https://docs.v-empower.com/docs/MeetHour-API/ff9d0e37d9191-user-details

   ```
       Map<String, dynamic> response =  await ApiServices.userDetails(token);
   ```

5. To fetch access Token using Refresh Token: => https://docs.v-empower.com/docs/MeetHour-API/d851be1af9804-get-access-token-using-refresh-token

   ```
      RefreshTokenType RefreshTokenObject = RefreshTokenType(
               client_id: '';
               client_secret: '';
               grant_type: '';
               refresh_token: '';
      )
      Map<String, dynamic> response =  await ApiServices.getRefreshToken(token, RefreshTokenObject);
   ```

6. To add a contact in Meet Hour database: => https://docs.v-empower.com/docs/MeetHour-API/bd1e416413e8c-add-contact

   ```
       AddContactType AddContactObject = AddContactType(
            countrycode: '',
            email: '',
            firstname: '',
            image: '',
            is_show_portal: '',
            lastname: '',
            phone: ''
       );
      Map<String, dynamic> response =  await ApiServices.addContact(token AddContactObject);
   ```

7. To get Timezones of various countries: => https://docs.v-empower.com/docs/MeetHour-API/c688c29bce9b9-timezone-list

   ```
       Map<String, dynamic> response =  await ApiServices.timezone(token)

   ```

8. To get list of all the contacts in your Meet Hour account: => https://api.meethour.io/api/{version}/customer/contacts

   ```

      ContactsType AddContactObject = ContactsType(
        exclude_hosts: 1100,
        limit: 10,
        page: 1
      );
      
      Map<String, dynamic> response =  await ApiServices.contactsList(token, AddContactObject);

   ```

9. To make changes in the existing contact details: => https://docs.v-empower.com/docs/MeetHour-API/28cae9187d215-edit-contact

   ```

    EditContactType EditContactObject =  EditContactType(
      contactid: 1150;
      countrycode: '',
      email: '',
      firstname: '',
      image: '',
      is_show_portal: '',
      lastname: '',
      phone: ''
    );

  Map<String, dynamic> response = ApiServices.editContact(token, EditContactObject);

   ```

10. To get Upcoming Meetings: => https://docs.v-empower.com/docs/MeetHour-API/31df88388416d-upcoming-meetings

   ```
    UpcomingMeetingType UpcomingMeetingObject =  UpcomingMeetingType(
      page: 10,
      limit: 10,
      show_all: 1
    );
    
     Map<String, dynamic> response = ApiServices.upcomingMeetings(token, UpcomingMeetingObject

  ```

11. To archive a meeting: => https://docs.v-empower.com/docs/MeetHour-API/1dd64523cc6bf-archive-meeting

    ```
    ArchiveMeetingType ArchiveMeetingObject =  ArchiveMeetingType(
      id: 10
    );
    
     Map<String, dynamic> response = ApiServices.archiveMeeting(token, ArchiveMeetingObject);

    ```

12. To get the details of a missed meeting: => https://docs.v-empower.com/docs/MeetHour-API/92998e2dda102-missed-meetings

    ```
    MissedMeetingType MissedMeetingObject =  MissedMeetingType(
      limit: 10,
      page: number,
      show_all: 1
    );
    
     Map<String, dynamic> response = ApiServices.missedMeetings(token, MissedMeetingObject);
    ```

13. To get completed meetings: => https://docs.v-empower.com/docs/MeetHour-API/aa9ef6a678250-completed-meetings

    ```
    CompletedMeetingType CompletedMeetingObject =  CompletedMeetingType(
      limit: 10,
      page: number,
      show_all: 1
    );
    
     Map<String, dynamic> response = ApiServices.completedMeetings(token, CompletedMeetingObject);
    ```

14. To edit an existing meeting: => https://docs.v-empower.com/docs/MeetHour-API/5dedde36380b4-meeting-edit-meeting

    ```

    EditMeetingType EdiMeetingObject = EditMeetingType(
      meeting_id: ''
      meetingName : 'Test',
      agenda: '',
      passcode: '',
      meetingDate: '',
      meetingTime: '',
      meetingMeridiem: '',
      durationhr: '',
      durationmin: '',
      timezone: '',
      isrecurring: '',
      recurringtype: '',
      repeat_interval: '',
      endBy: '',
      enddatetime: '',
      instructions: '',
      is_show_portal: '',
      enablepreregistration: '',
      meetingtopic: '',
      meetingagenda: '',
      old_attend: []
      options: '',
      attend: '',
      groups: '',
      hostusers: ''
    );
    Map<String, dynamic> response = await ApiServices.editMeeting(token, EdiMeetingObject);


    ```

15. To view a meeting: => https://docs.v-empower.com/docs/MeetHour-API/7e9a0a1e0da7f-meeting-view-meeting

    ```

    ViewMeetingType ViewMeetingObject =  ViewMeetingType(
      meeting_id: ''
    );
    
     Map<String, dynamic> response = ApiServices.viewMeeting(token, ViewMeetingObject);
    ```

16. To get all the recordings list: => https://docs.v-empower.com/docs/MeetHour-API/ce7c4fd8cae7e-recording-list

    ```
    RecordingsListType RecordingMeetingObject =  RecordingsListType(
      filter_by: '';
      limit: '';
      page: '';
    );
    
     Map<String, dynamic> response = ApiServices.recordingsList(token, RecordingMeetingObject);
  ````


### Configuration for Web
<a name="configuration-web"></a>
### Web

The plugin allows you to insert Meet Hour meeting in a flutter web project. 
* Set the meeting view as a child for a flutter component allowing sizing the meeting section with `onload` callback
* Set listeners to meeting events
* Send commands to meetting

To implement you need to include Meet Hour External API by passing API Keys available on this link - https://portal.meethour.io/customer/developers 
```javascript
<script src="https://api.meethour.io/libs/v2.4.6/external_api.min.js?apiKey=${API_KEY}" type="application/javascript"></script>
```

Example:
```html
<body>
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/flutter_service_worker.js');
      });
    }
  </script>
  <script src="https://api.meethour.io/libs/v2.4.6/external_api.min.js?apiKey=${API_KEY}" type="application/javascript"></script>
  <script src="main.dart.js" type="application/javascript"></script>
</body>
</html>
```


### Configuration for Android & iOS

<a name="configuration"></a>
## Configuration

<a name="ios"></a>
### IOS
* Note: Example compilable with XCode 12.2 & Flutter 1.22.4.

#### Podfile
Ensure in your Podfile you have an entry like below declaring platform of 11.0 or above and disable BITCODE.
```
platform :ios, '15.1'

...

post_install do |installer|
  installer.pods_project.targets.each do |target|
  flutter_additional_ios_build_settings(target)
      target.build_configurations.each do |config|
        config.build_settings['ENABLE_BITCODE'] = 'NO'
         end
     end
   end
```

#### Info.plist
Add NSCameraUsageDescription and NSMicrophoneUsageDescription to your
Info.plist.

```text
<key>NSCameraUsageDescription</key>
<string>$(PRODUCT_NAME) MyApp needs access to your camera for meetings.</string>
<key>NSMicrophoneUsageDescription</key>
<string>$(PRODUCT_NAME) MyApp needs access to your microphone for meetings.</string>
```

###### Screen sharing on iOS (with "Share your device's audio")

Apple only allows screen sharing through a **Broadcast Upload Extension** inside
your app. The Meet Hour SDK ships that extension's code, so you don't write any.
Users can share their screen and, when they tick **Share your device's audio**,
also the sound other apps are playing (for example a YouTube video).

##### Already have a broadcast extension?

Two changes, after updating to MeetHourSDK 5.0.27 or later:

1. **Podfile** - add the SDK's extension code to your extension target, then run `pod install`:
   ```ruby
   target 'YourBroadcastExtension' do
     use_frameworks! :linkage => :static
     pod 'MeetHourSDK/BroadcastExtension', '5.0.31'
   end
   ```
   Use exactly the `MeetHourSDK` version the `meet_hour` plugin uses (5.0.31 for
   meet_hour 5.1.0, 5.0.27 for meet_hour 5.0.43; see `MeetHourSDK` in your `ios/Podfile.lock`). A different
   version installs the SDK twice and breaks the build.
2. **Your extension's `Info.plist`**:
   - under `NSExtension`, set `NSExtensionPrincipalClass` to `MHBroadcastSampleHandler`
   - add `RTCAppGroupIdentifier` = your app group (the same value as in your app's `Info.plist`)

Your old extension files (`SampleHandler`, `SampleUploader`, `SocketConnection`,
`DarwinNotificationCenter`) are no longer used; you can delete them. Keep at
least one source file in the extension target (an empty `.m` file is enough),
otherwise Xcode builds the extension without its executable and the app won't install.

If you don't make these changes, screen sharing keeps working as before, just
without the device-audio option.

##### Setting up screen sharing for the first time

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

<a name="android"></a>
### Android

#### Gradle
Set dependencies of build tools gradle to minimum 3.6.3:
```gradle
dependencies {
    classpath 'com.android.tools.build:gradle:7.1.0' <!-- Upgrade this -->
    classpath "org.jetbrains.kotlin:kotlin-gradle-plugin:$kotlin_version"
}
```

Set distribution gradle wrapper to minimum 5.6.4.
```gradle
distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
distributionUrl=https\://services.gradle.org/distributions/gradle-7.2-bin.zip <!-- Upgrade this -->
```

#### AndroidManifest.xml
Meet Hour's SDK AndroidManifest.xml will conflict with your project, namely 
the application:label field. To counter that, go into 
`android/app/src/main/AndroidManifest.xml` and add the tools library
and `tools:replace="android:label"` to the application tag.

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="yourpackage.com"
    xmlns:tools="http://schemas.android.com/tools"> <!-- Add this -->
    <application 
        tools:replace="android:label"  
        android:name="your.application.name"
        android:label="My Application"
        android:icon="@mipmap/ic_launcher">
        ...
    </application>
...
</manifest>
```

#### Minimum SDK Version 24
Update your minimum sdk version to 23 in android/app/build.gradle
```groovy
defaultConfig {
    applicationId "go.meethour.io.flutter.sdk_example"
    minSdkVersion 24 //Required for MeetHour
    targetSdkVersion 33
    versionCode flutterVersionCode.toInteger()
    versionName flutterVersionName
}
```

#### Proguard

MeetHour's SDK enables proguard, but without a proguard-rules.pro file, your release 
apk build will be missing the Flutter Wrapper as well as react-native code. 
In your Flutter project's android/app/build.gradle file, add proguard support

```groovy
buildTypes {
    release {
        // TODO: Add your own signing config for the release build.
        // Signing with the debug keys for now, so `flutter run --release` works.
        signingConfig signingConfigs.debug
        
        // Add below 2 lines for proguard
        minifyEnabled true
        proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
    }
}
```

Then add a file in the same directory called proguard-rules.pro. See the example 
app's [proguard-rules.pro](MeetHourSDKTest/android/app/proguard-rules.pro) file to know what to paste in.

*Note*  
If you do not create the proguard-rules.pro file, then your app will 
crash when you try to join a meeting or the meeting screen tries to open
but closes immediately. You will see one of the below errors in logcat.


<a name="join-a-meeting"></a>

#### Screen sharing on Android
On some phones, screen sharing can fail to start with Meet Hour Android SDK 5.0.27 and earlier.
This is fixed in the next SDK release. Update the `meet_hour` package once it is out and publish a
new build of your app. No code change is needed: the plugin already passes the answer to Android's
screen capture dialog on to the SDK.

## Join A Meeting

```dart
_joinMeeting() async {
    try {
	  FeatureFlag featureFlag = FeatureFlag();
	  featureFlag.welcomePageEnabled = false;
	  featureFlag.resolution = FeatureFlagVideoResolution.MD_RESOLUTION; // Limit video resolution to 360p
	  
      var options = MeetHourMeetingOptions(
        room: "MEETINGID")
        ..serverURL = "https://meethour.io" 
        ..subject = "Meeting with John"
        ..userDisplayName = "John Delise" // Required to display name when jwt token passed in the options.
        ..token = "" // JWT Token for User authentication as Moderator.
        ..pcode = "" // To Pass meeting password dynamically.
        ..userEmail = "john@gmail.com" // Required to display email when jwt token passed in the options.
        ..userAvatarURL = "https://someimageurl.com/image.jpg" // or .png
        ..audioOnly = true
        ..audioMuted = true
        ..videoMuted = true
        ..prejoinPageEnabled = true // Make it false to Skip PrejoinPage
        ..disableInviteFunctions = true // To disable invite functions in Mobile SDK.
        ..featureFlag = featureFlag;
      }

      await MeetHour.joinMeeting(options);
    } catch (error) {
      debugPrint("error: $error");
    }
  }
```

<a name="meetHourMeetingoptions"></a>

### MeetHourMeetingOptions

| Field             | Required  | Default           | Description |
 ------------------ | --------- | ----------------- | ----------- |
| room              | Yes       | N/A               | Unique room name that will be appended to serverURL. Valid characters: alphanumeric, dashes, and underscores. |
| subject           | No        | $room             | Meeting name displayed at the top of the meeting.  If null, defaults to room name where dashes and underscores are replaced with spaces and first characters are capitalized. |
| userDisplayName   | No        | "Guest"  | User's display name. |
| userEmail         | No        | none              | User's email address. |
| audioOnly         | No        | false             | Start meeting without video. Can be turned on in meeting. |
| audioMuted        | No        | false             | Start meeting with audio muted. Can be turned on in meeting. |
| videoMuted        | No        | false             | Start meeting with video muted. Can be turned on in meeting. |
| serverURL         | No        | meethour.io     | Specify your own hosted server. Must be a valid absolute URL of the format `<scheme>://<host>[/path]`, i.e. https://someHost.com. Defaults to Meet Hour's servers. |
| userAvatarURL     | N/A       | none              | User's avatar URL. |
| token             | N/A       | none              | JWT token used for authentication. |
| pcode             | N/A       | none              | pcode used for passing meeting password dynamically. |
| prejoinPageEnabled             | N/A       | false              | Make it false to Skip PrejoinPage. |
| disableInviteFunctions             | N/A       | false              | To disable invite functions in Mobile SDK. |
| featureFlag      | No        | see below         | Object of FeatureFlag class used to enable/disable features and set video resolution of Meet Hour SDK. |
| webOptions       | N/A        - Follow the instructions from Generic Javascript object from this URL - https://github.com/v-empower/MeetHour-Web-MobileSDKs/tree/master/Web/Javascript/Generic-Javascript


<a name="meetHourMeetingresponse"></a>

### FeatureFlag

Feature flag allows you to limit video resolution and enable/disable few features of Meet Hour SDK mentioned in the list below.  
If you don't provide any flag to MeetHourMeetingOptions, default values will be used.  

| Flag | Default (Android) | Default (iOS) | Description |
| ------------------------------ | ----- | ----- | ----------- |
| `addPeopleEnabled`          | true  | true  | Enable the blue button "Add people", show up when you are alone in a call. Required for flag `inviteEnabled` to work. |
| `calendarEnabled`            | true  | auto  | Enable calendar integration. |
| `callIntegrationEnabled`    | true  | true  | Enable call integration (CallKit on iOS, ConnectionService on Android). **SEE REMARK BELOW** |
| `closeCaptionsEnabled`      | true  | true  | Enable close captions (subtitles) option in menu. |
| `conferenceTimerEnabled`                | true  | true  | Enable conference timer. |
| `chatEnabled`                | true  | true  | Enable chat (button and feature). |
| `inviteEnabled`              | true  | true  | Enable invite option in menu. |
| `iOSRecordingEnabled`       | N/A   | false | Enable recording in iOS. |
| `kickOutEnabled`       | true   | true | Enable kick-out option in video thumb of participants. |
| `liveStreamingEnabled`      | auto  | auto  | Enable live-streaming option in menu. |
| `meetingNameEnabled`        | true  | true  | Display meeting name. |
| `meetingPasswordEnabled`    | true  | true  | Display meeting password option in menu (if a meeting has a password set, the dialog will still show up). |
| `pipEnabled`                 | auto  | auto  | Enable Picture-in-Picture mode. |
| `raiseHandEnabled`          | true  | true  | Enable raise hand option in menu. |
| `recordingEnabled`           | auto  | N/A   | Enable recording option in menu. |
| `resoulution`           | N/A  | N/A  | Set local and (maximum) remote video resolution. Overrides server configuration. Accepted values are: LD_RESOLUTION for 180p, MD_RESOLUTION for 360p, SD_RESOLUTION for 480p(SD), HD_RESOLUTION for 720p(HD) . |
| `serverURLChangeEnabled`           | true  | true  | Enable server URL change. |
| `tileViewEnabled`           | true  | true  | Enable tile view option in menu. |
| `toolboxAlwaysVisible`      | true  | true  | Toolbox (buttons and menus) always visible during call (if not, a single tap displays it). |
| `videoShareButtonEnabled`      | true  | true  | Enable video share button. |
| `welcomePageEnabled`        | false | false | Enable welcome page. "The welcome page lists recent meetings and calendar appointments and it's meant to be used by standalone applications." |

### MeetHourMeetingResponse

| Field           | Type    | Description |
| --------------- | ------- | ----------- |
| isSuccess       | bool    | Success indicator. |
| message         | String  | Success message or error as a String. |
| error           | dynamic | Optional, only exists if isSuccess is false. The error object. |

<a name="listening-to-meeting-events"></a>

## Listening to Meeting Events

Events supported

| Name                   | Description  |
| :--------------------- | :----------- |
| onConferenceWillJoin   | Meeting is loading. |
| onConferenceJoined     | User has joined meeting. |
| onConferenceTerminated | User has exited the conference. |
| onPictureInPictureWillEnter | User entered PIP mode. |
| onPictureInPictureTerminated | User exited PIP mode. |
| onError                | Error has occurred with listening to meeting events. |

### Per Meeting Events
To listen to meeting events per meeting, pass in a MeetHourMeetingListener
in joinMeeting. The listener will automatically be removed when an  
onConferenceTerminated event is fired.

```
await MeetHour.joinMeeting(options,
  listener: MeetHourMeetingListener(onConferenceWillJoin: ({message}) {
    debugPrint("${options.room} will join with message: $message");
  }, onConferenceJoined: ({message}) {
    debugPrint("${options.room} joined with message: $message");
  }, onConferenceTerminated: ({message}) {
    debugPrint("${options.room} terminated with message: $message");
  }, onPictureInPictureWillEnter: ({message}) {
	debugPrint("${options.room} entered PIP mode with message: $message");
  }, onPictureInPictureTerminated: ({message}) {
	debugPrint("${options.room} exited PIP mode with message: $message");
  }));
```

### Global Meeting Events
To listen to global meeting events, simply add a MeetHourListener with  
`MeetHour.addListener(myListener)`. You can remove listeners using  
`MeetHour.removeListener(listener)` or `MeetHour.removeAllListeners()`.

```dart
@override
void initState() {
  super.initState();
  MeetHour.addListener(MeetHourMeetingListener(
    onConferenceWillJoin: _onConferenceWillJoin,
    onConferenceJoined: _onConferenceJoined,
    onConferenceTerminated: _onConferenceTerminated,
    onPictureInPictureWillEnter: _onPictureInPictureWillEnter,
    onPictureInPictureTerminated: _onPictureInPictureTerminated,
    onError: _onError));
}

@override
void dispose() {
  super.dispose();
  MeetHour.removeAllListeners();
}

_onConferenceWillJoin({message}) {
  debugPrint("_onConferenceWillJoin broadcasted");
}

_onConferenceJoined({message}) {
  debugPrint("_onConferenceJoined broadcasted");
}

_onConferenceTerminated({message}) {
  debugPrint("_onConferenceTerminated broadcasted");
}

_onPictureInPictureWillEnter({message}) {
debugPrint("_onPictureInPictureWillEnter broadcasted with message: $message");
}

_onPictureInPictureTerminated({message}) {
debugPrint("_onPictureInPictureTerminated broadcasted with message: $message");
}

_onError(error) {
  debugPrint("_onError broadcasted");
}
```

## Closing a Meeting Programmatically
```dart
MeetHour.closeMeeting();
```

