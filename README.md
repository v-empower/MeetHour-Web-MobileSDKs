# [Meet Hour - SDKs & Examples]

![image](https://github.com/v-empower/MeetHour-Web-MobileSDKs/assets/28260541/3e0efea5-b908-48ec-95d9-034e89a9f6e7)

Meet Hour is HD Quality video conference solution with End to End Encrypted and many other features such as lobby mode, Live Streaming, fundraising, Video call recording, Youtube Live Stream etc.

Note: Pcode is Encrypted Meeting password. Get it from APIs.

# Try out one free session -

    1. Website - https://meethour.io
    2. Android - https://bit.ly/2U239ll
    3. iOS - https://apple.co/3k8Rpbn

![image](https://github.com/v-empower/MeetHour-Web-MobileSDKs/assets/28260541/390e553e-70b2-4835-8938-c46071f4aba7)


# Generic Steps to Integrate Meet Hour without using SDK:

1. Signup for Meet Hour (https://meethour.io) and signup for Developer or Higher plan. The free trial is 2 days without a card, or 5 days if you add a card.
2. Once you signup for developer plan, and go to our Dashboard - (https://portal.meethour.io) and tap on "Developers" menu.
3. Now copy the Client ID & Client Secret and keep it handy with you.
4. Go to our API documentation and hit the Login API to get an oAuth Access Token - (https://bit.ly/3E2hKU7)
5. Once you get an access token, you can access any of our API. Now the first thing you have to do is create a contact in our system as soon as user signup in your platform using this API (https://bit.ly/3flms7q). This will give you a unique contact_id of that user. You will require this id when you schedule a meeting below.
6. Later go to Schedule Meeting API -> Pass all the parameters needed to generate a new meetings - (https://bit.ly/3h0qpis)
7. Once the meeting is generated, in order to join a meeting you're required to Generate a JWT Token using this API (https://bit.ly/3sJaojD) and pass it to the conference URL via MT Parameter - https://meethour.io?mt={token}

# Meet Hour Mobile SDKs - Examples
Code consist of Meet Hour Web & Mobile SDKs with an example to join the conference from both Web & Mobile Technologies.

Every web example uses the same UI (`Web/_shared/`, see [the page spec](Web/_shared/PAGES.md)) and shows every public API: meetings (including recurring and webinars), joining, contacts and groups, hosts, recordings and transcriptions, analytics, subscription, notifications, webhooks and an API explorer. The mobile examples follow the same screens.

| Platform | Stack | Folder | SDK |
|---|---|---|---|
| Web · JavaScript | Generic JavaScript | [Web/Javascript/Generic-Javascript](Web/Javascript/Generic-Javascript) | Conference JS API + the Node.js example's `/api` |
| | jQuery | [Web/Javascript/JQuery](Web/Javascript/JQuery) | Conference JS API + the Node.js example's `/api` |
| | React | [Web/Javascript/React](Web/Javascript/React) | [meet-hour-react-web-sdk](https://www.npmjs.com/package/meet-hour-react-web-sdk) |
| | Angular | [Web/Javascript/Angular](Web/Javascript/Angular) | [angular-meethour](https://github.com/v-empower/MeetHour-Angular-SDK) |
| | Node.js (Express) | [Web/Javascript/NodeJS](Web/Javascript/NodeJS) | meet-hour-react-web-sdk/server |
| | Sails.js | [Web/Javascript/SailsJS](Web/Javascript/SailsJS) | meet-hour-react-web-sdk/server |
| Web · PHP | Core PHP | [Web/PHP/CorePHP](Web/PHP/CorePHP) | [meethour/php-sdk](https://packagist.org/packages/meethour/php-sdk) |
| | Laravel | [Web/PHP/Laravel](Web/PHP/Laravel) | meethour/php-sdk |
| | CodeIgniter 4 | [Web/PHP/CodeIgniter](Web/PHP/CodeIgniter) | meethour/php-sdk |
| | WordPress | [Web/PHP/WordPress](Web/PHP/WordPress) | [Meet Hour plugin](https://github.com/v-empower/MeetHour-WordPress-Plugin) |
| Web · Python | Core Python | [Web/Python/CorePython](Web/Python/CorePython) | [pymeethour](https://pypi.org/project/pymeethour/) |
| | Django | [Web/Python/Django](Web/Python/Django) | pymeethour |
| | FastAPI | [Web/Python/FastAPI](Web/Python/FastAPI) | pymeethour |
| Web · Java | Core Java (servlets) | [Web/Java/Core-Java](Web/Java/Core-Java) | [MeetHour Java SDK](https://github.com/v-empower/MeetHour-Java-SDK) |
| | Spring Boot | [Web/Java/SpringBoot](Web/Java/SpringBoot) | MeetHour Java SDK |
| Web · C# | ASP.NET Core | [Web/Dotnet/Asp/MeethourExample-Asp](Web/Dotnet/Asp/MeethourExample-Asp) | [meethour (NuGet)](https://www.nuget.org/packages/meethour) |
| Web · Flutter | Flutter web | [Web/Flutter/MeetHourSDKTest](Web/Flutter/MeetHourSDKTest) | [meet_hour](https://pub.dev/packages/meet_hour) |
| Mobile | Flutter (Android, iOS) | [Mobile/Flutter](Mobile/Flutter) | meet_hour |
| | React Native | [Mobile/ReactNative](Mobile/ReactNative) | [react-native-meet-hour-sdk](https://www.npmjs.com/package/react-native-meet-hour-sdk) |
| | Android (Java, Kotlin) | [Mobile/Native/android](Mobile/Native/android) | [Maven](https://repo.meethour.io/maven/releases/) |
| | iOS (Swift, Objective-C) | [Mobile/Native/ios](Mobile/Native/ios) | [CocoaPods](https://cocoapods.org/pods/MeetHourSDK) |

Every example installs its Meet Hour SDK from the SDK's `master` branch until the 1.2 releases are published; each
example's README has its setup steps, `.env` keys and screenshots.

## Screenshots

The same screens in every web example (shown here: the Node.js example, with sample data).

| Home | Meetings |
|---|---|
| ![Home](docs/screenshots/home.png) | ![Meetings](docs/screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](docs/screenshots/schedule.png) | ![Join](docs/screenshots/join.png) |
| **Contacts** | **Recordings** |
| ![Contacts](docs/screenshots/contacts.png) | ![Recordings](docs/screenshots/recordings.png) |
| **Analytics** | **Webinars** |
| ![Analytics](docs/screenshots/analytics.png) | ![Webinars](docs/screenshots/webinars.png) |

# MeetHour API, SDK & Examples

1. SDK Example Link - https://github.com/v-empower/MeetHour-Web-MobileSDKs
2. API Documentation Link - https://docs.v-empower.com/docs/MeetHour-API/


# Libraries & SDK
1. Android Maven - [https://repo.meethour.io/maven/releases/](https://repo.meethour.io/maven/releases/)
2. iOS CocoaPods - [https://cocoapods.org/pods/MeetHourSDK](https://cocoapods.org/pods/MeetHourSDK)
3. iOS / macOS REST SDK (Swift) - [https://github.com/v-empower/MeetHour-Swift-SDK](https://github.com/v-empower/MeetHour-Swift-SDK)
4. React Web NPM - [https://www.npmjs.com/package/meet-hour-react-web-sdk](https://www.npmjs.com/package/meet-hour-react-web-sdk)
5. Angular SDK - [https://github.com/v-empower/MeetHour-Angular-SDK](https://github.com/v-empower/MeetHour-Angular-SDK)
6. React Native NPM - [https://www.npmjs.com/package/react-native-meet-hour-sdk](https://www.npmjs.com/package/react-native-meet-hour-sdk)
7. Flutter Pub Dev - [https://pub.dev/packages/meet_hour](https://pub.dev/packages/meet_hour)
8. PHP SDK - [https://packagist.org/packages/meethour/php-sdk](https://packagist.org/packages/meethour/php-sdk)
9. WordPress plugin - [https://github.com/v-empower/MeetHour-WordPress-Plugin](https://github.com/v-empower/MeetHour-WordPress-Plugin)
10. Python SDK - [https://pypi.org/project/pymeethour/](https://pypi.org/project/pymeethour/)
11. DOT NET SDK - [https://www.nuget.org/packages/meethour](https://www.nuget.org/packages/meethour)
12. Java SDK - [https://github.com/v-empower/MeetHour-Java-SDK](https://github.com/v-empower/MeetHour-Java-SDK)

For any issues or queries raise a issue in Github or send us an email to hello@meethour.io or have Live Chat with our technical team at - https://bit.ly/35fVHZO

Meet Hour, LLC
