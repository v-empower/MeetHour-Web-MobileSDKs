# Meet Hour Android examples (Java, Kotlin)

Two apps, [java](java/MeetHourSDKTest) and [kotlin](kotlin/MeetHourSDKTest), with the same pages and layouts as the
web examples, in the Meet Hour design:

- the REST API (meetings, contacts, webinars, …) through the **Meet Hour Java SDK** (`go.meethour.io.javasdk:meethour_sdk`),
  with an access token from your token backend;
- joining through the **Meet Hour Android SDK** (`go.meethour.io.react:meet-hour-sdk:5.0.32` from
  `https://repo.meethour.io/maven/releases/`), with a meeting JWT from the same backend.

No client secret or password is in the apps.

## Requirements

| | Oldest supported | Newest tested |
|---|---|---|
| Android | 7.0 (API 24) | API 36 (compileSdk / targetSdk 36) |
| JDK | 17 | 19 |
| Build | AGP 9.5.3 (built-in Kotlin), Gradle 9.9.4 | |

## Setup

The Java SDK release with the Android transport (HttpURLConnection instead of `java.net.http`, which Android lacks) is
not published yet. Until it is, install it into your local Maven repository; `settings.gradle` reads only the
`go.meethour.io.javasdk` group from `mavenLocal()`. This step goes away once the release is on repo.meethour.io.

```bash
git clone -b feat/android-transport https://github.com/v-empower/MeetHour-Java-SDK.git
(cd MeetHour-Java-SDK && ./mvnw -B -ntp install -DskipTests)   # puts meethour_sdk 1.1.0 in ~/.m2
cd Mobile/Native/android/kotlin/MeetHourSDKTest                # or java/MeetHourSDKTest
./gradlew assembleDebug testDebugUnitTest
./gradlew installDebug -PMEETHOUR_BACKEND_URL=http://10.0.2.2:3000/api
```

## Config (`gradle.properties` or `-P`)

| Name | Default | Use |
|---|---|---|
| `MEETHOUR_BACKEND_URL` | `http://10.0.2.2:3000/api` | Token backend (editable in Settings) |
| `MEETHOUR_API_URL` | `https://api.meethour.io` | Meet Hour API base URL for the Java SDK (editable in Settings) |
| `MEETHOUR_SERVER_URL` | `https://meethour.io` | Conference server |
| `MEETHOUR_JAVA_SDK_VERSION` | `1.1.0` | Java SDK version to resolve |

Cleartext HTTP is allowed only for `10.0.2.2`, `localhost` and `127.0.0.1` (`res/xml/network_security_config.xml`).
Debug builds use your local debug key; sign release builds with your own key (none is in the repo).

## Token backend

Contract in [Web/_shared/PAGES.md](../../../Web/_shared/PAGES.md#token-backend-spa-and-mobile-examples); the Node.js
example's `/api` implements it:

- `POST {backend}/token` → `{"access_token": "..."}`: the apps call `MeetHourClient.builder().baseUrl(api).accessToken(token)`;
- `POST {backend}/jwt` with `{"meeting_id": "..."}` → `{"jwt": "...", "pcode": "..."}`: Join as Moderator;
- `GET {backend}/webhooks/events` → `{"events": [...]}`: the Webhooks page. The backend receives the webhooks at
  `{origin}/webhooks/meethour` (the backend URL without `/api`).

Without a backend you can still join as a guest.

## Pages

Bottom tabs **Home**, **Meetings**, **Schedule**, **Join**, **More**; every page starts with a header card and ends
with "API calls on this page" (SDK methods, last raw request and response).

| Page | What it shows | SDK calls |
|---|---|---|
| Home | Connection, next meeting (Join now, All meetings), quick actions, stats | `account.getUserDetails`, `getDashboard`, `meetings.upcomingMeetings` |
| Meetings | Upcoming / Past / Missed / Archived tabs; rows with day and time, length, Organizer / Invited and Recurring badges, Join; Edit, Archive, Delete for organizers, Decline for invitees; paging | `meetings.upcomingMeetings`, `completedMeetings`, `missedMeetings`, `archivedMeetings`, `archiveMeeting`, `deleteMeeting`, `cancelMeeting` |
| Meeting details | Details and meeting tools, invitees, occurrences (edit / delete one, or decline one) | `meetings.viewMeeting`, `updateOccurrence`, `deleteOccurrence`, … |
| Schedule | 1 Basics, 2 When (date, time, duration, time zone, repeat), 3 People (participants, moderators, options), 4 Meeting tools; success card; also edits a meeting | `utility.getTimezones`, `contacts.listContacts`, `meetings.scheduleMeeting`, `editMeeting` |
| Join | Meeting ID or link, name, Moderator / Guest, conference options; Join pinned at the bottom | conference SDK `MeetHourActivity.launch` |
| Contacts | Contacts / Groups tabs, search, add / edit, bulk add to a group, group members, CSV import | `contacts.*` |
| Hosts | Hosts, add from contacts, change contact, remove, permissions checklist | `hosts.*` |
| Recordings | List, play (VideoView) or download, delete, default storage | `recordings.listRecordings`, `getRecording`, `deleteRecording`, `storage.saveDefaultStorage` |
| Transcriptions | Quota, list, transcript viewer | `recordings.getTranscriptionQuota`, `listTranscriptions`, `viewTranscription` |
| Analytics | Date range, stats, per-meeting analytics with details, feedback | `analytics.*` |
| Webinars | List, schedule form (people, video, registration mode, capacity, audience, notify); plan limits as a warning | `webinars.listWebinars`, `scheduleWebinar`, `deleteWebinar` |
| Webinar | Overview (details, role links, join as a role), Registration (fields, questions, page, banner upload, price, reminders), Registrants (add, import paste / CSV / group, resend, delete, export CSV), Payments, People (404 → info notice) | `webinars.*` |
| Subscription | Plan, features, subscriptions, billing actions, each behind a confirm | `subscriptions.*`, `account.getCurrentSubscriptionFeatures` |
| Notifications | List with unread badges, mark all read, settings | `notifications.*` |
| Webhooks | Receiver URL, signature header, events received by the backend, payload | token backend |
| API Explorer | Any endpoint from the SDK's endpoint table, JSON body, raw response | `client.call` / `callText` |
| Settings | Token backend and API URLs, connect, new token, disconnect | `POST {backend}/token` |

API docs: https://docs.v-empower.com/docs/MeetHour-API/

## Screenshots

The Kotlin app on an Android 15 emulator, connected to an account with sample data (the Java app has the same pages):

| Home | Meetings |
|---|---|
| ![Home](screenshots/home.png) | ![Meetings](screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](screenshots/schedule.png) | ![Join](screenshots/join.png) |

---

# SDK reference

## Latest Version - 5.0.32

The Meet Hour Android SDK provides the same user experience as the Meet Hour app,
in a customizable way which you can embed in your apps.

## Build your own, or use a pre-build SDK artifacts/binaries

MeetHour conveniently provides a pre-build SDK artifacts/binaries in its Maven repository. When you do not require any
modification to the SDK itself or any of its dependencies, it's suggested to use the pre-build SDK. This avoids the
complexity of building and installing your own SDK artifacts/binaries.

### Use pre-build SDK artifacts/binaries

In your project, add the Maven repository
`https://repo.meethour.io/maven/releases` and the
dependency `go.meethour.io.react:meet-hour-sdk:5.0.32` into your `build.gradle` files. The SDK needs `minSdkVersion` 24.
This artifact is for Android (Java, Kotlin) and Flutter apps; React Native apps use `react-native-meet-hour-sdk`, which
brings `go.meethour.io.react:meet-hour-sdk-react-native` instead.

The repository typically goes into the `build.gradle` file in the root of your project:

```gradle
allprojects {
    repositories {
        google()
        mavenCentral()
        maven { url "https://www.jitpack.io" }
        maven { url "https://repo.meethour.io/maven/releases" }
    }
}
```

Dependency definitions belong in the individual module `build.gradle` files:

```gradle
dependencies {
    // (other dependencies)
    implementation ('go.meethour.io.react:meet-hour-sdk:5.0.32') { transitive = true }
}
```

React Native's `react-android` and `fbjni`, which the SDK brings in, both ship `libc++_shared.so` and `libfbjni.so`.
React Native apps get a rule for that from the React Native Gradle plugin; in a Java or Kotlin app, add it to the app
module's `android { }` block, as the examples here do:

```gradle
packaging {
    jniLibs {
        pickFirsts += ['**/libc++_shared.so', '**/libfbjni.so']
    }
}
```

5.0.32 brings its own matching `react-native-webrtc` build, so it needs no version pins: if you forced
`meet-hour-sdk:5.0.25` to work around 5.0.27's `NoSuchFieldError: WebRTCModuleOptions.cameraEnumerator`, remove that.

## Screen sharing on Android

What you need to do depends on how your app opens the meeting:

| How your app opens the meeting | What to do |
| --- | --- |
| `MeetHourActivity.launch(...)`, or an activity that extends `MeetHourActivity` | Nothing in your code. |
| Your own activity that hosts a `MeetHourView` | Pass `onActivityResult` on to `MeetHourActivityDelegate`, as below. |

```java
@Override
protected void onActivityResult(int requestCode, int resultCode, Intent data) {
    super.onActivityResult(requestCode, resultCode, data);

    MeetHourActivityDelegate.onActivityResult(this, requestCode, resultCode, data);
}
```

If you override `onActivityResult` in an activity that extends `MeetHourActivity`,
always call `super.onActivityResult(...)`.

See [API.md](API.md) for a complete activity that hosts a `MeetHourView`.

### Screen sharing does not start on some phones

In SDK 5.0.32 and earlier, screen sharing can fail to start on some phones without
showing any message. The fix comes in a later SDK release (after 5.0.32). Update the
SDK and publish a new build of your app once it is out.

After that update, an activity that does not pass `onActivityResult` on still cannot
share the screen, but the user now sees a message that screen sharing could not start.
