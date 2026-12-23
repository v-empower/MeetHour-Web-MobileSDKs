# Meet Hour Android examples (Java, Kotlin)

Two apps, [java](java/MeetHourSDKTest) and [kotlin](kotlin/MeetHourSDKTest), with the same join screen for the
Meet Hour Android SDK (`go.meethour.io.react:meet-hour-sdk:5.0.27` from `https://repo.meethour.io/maven/releases/`).

## Requirements

| | Oldest supported | Newest tested |
|---|---|---|
| Android | 7.0 (API 24) | API 36 (compileSdk / targetSdk 36) |
| JDK | 17 | 19 |
| Build | AGP 9.5.3 (built-in Kotlin), Gradle 9.9.4 | |

## Setup

```bash
cd Mobile/Native/android/kotlin/MeetHourSDKTest   # or java/MeetHourSDKTest
./gradlew testDebugUnitTest assembleDebug
./gradlew installDebug -PMEETHOUR_BACKEND_URL=http://10.0.2.2:3000/api
```

## Config (`gradle.properties` or `-P`)

| Name | Default | Use |
|---|---|---|
| `MEETHOUR_BACKEND_URL` | `http://10.0.2.2:3000/api` | Token backend (editable in the app) |
| `MEETHOUR_SERVER_URL` | `https://meethour.io` | Conference server |

Cleartext HTTP is allowed only for `10.0.2.2`, `localhost` and `127.0.0.1` (`res/xml/network_security_config.xml`).
Debug builds use your local debug key; sign release builds with your own key (none is in the repo).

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

## Latest Version - 5.0.27

The Meet Hour Android SDK provides the same user experience as the Meet Hour app,
in a customizable way which you can embed in your apps.

## Build your own, or use a pre-build SDK artifacts/binaries

MeetHour conveniently provides a pre-build SDK artifacts/binaries in its Maven repository. When you do not require any
modification to the SDK itself or any of its dependencies, it's suggested to use the pre-build SDK. This avoids the
complexity of building and installing your own SDK artifacts/binaries.

### Use pre-build SDK artifacts/binaries

In your project, add the Maven repository
`https://repo.meethour.io/maven/releases` and the
dependency `go.meethour.io.react:meet-hour-sdk:5.0.27` into your `build.gradle` files. The SDK needs `minSdkVersion` 24.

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
    implementation ('go.meethour.io.react:meet-hour-sdk:5.0.27') { transitive = true }
}
```
