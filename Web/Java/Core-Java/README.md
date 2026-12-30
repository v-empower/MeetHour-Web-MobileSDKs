# Meet Hour example: Core Java (Servlets and JSP)

A small web app on the [Meet Hour Java SDK](https://github.com/v-empower/MeetHour-Java-SDK) that shows every public
Meet Hour API: schedule, join (embedded conference), contacts, hosts, recordings, transcriptions, analytics,
webinars, subscription, notifications, webhooks with signature checks, and an API Explorer over all 101 endpoints.
Plain Servlets and JSP (JSTL), built with Maven as a WAR.

## Requirements

A Meet Hour account on the Developer plan or higher ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

| | Oldest | Newest tested |
|---|---|---|
| Java | 11 | 27 (also 25 LTS) |
| Servlet container | Servlet 6.0: Tomcat 10.1 (Java 11+) | Tomcat 11, Jetty 12.1 |
| Maven | 3.9 | 3.9 |

The code is compiled with `--release 11`. `mvn jetty:run` needs JDK 17+ (Jetty 12); on Java 11 deploy the WAR to
Tomcat 10.1.

## Run it

```bash
cp .env.example .env        # then fill in your credentials
mvn package                 # builds target/meethour-example.war and runs the tests
mvn jetty:run               # http://localhost:8080 (another port: -Djetty.http.port=8081)
```

Or with Docker (Tomcat 11, Java 25):

```bash
mvn package
docker build -t meethour-core-java .
docker run --rm -p 8080:8080 --env-file .env meethour-core-java
```

### Meet Hour Java SDK 1.1.0 (before it is released)

The example uses `go.meethour.io.javasdk:meethour_sdk:1.1.0` (v1.2 API). Until 1.1.0 is published to
`https://repo.meethour.io/maven/releases/`, install it into your local Maven repository from its master
branch:

```bash
git clone -b master https://github.com/v-empower/MeetHour-Java-SDK.git
cd MeetHour-Java-SDK && ./mvnw -DskipTests install
```

Once 1.1.0 is released nothing changes here: Maven finds it in the Meet Hour repository declared in `pom.xml`.

## How it is built

- `src/main/java/io/meethour/example/Pages.java`: one method per page; every API call goes through the SDK's
  `MeetHourClient` (`client.meetings().scheduleMeeting(...)`, `client.call(name, params)` in the API Explorer).
- `Connection.java`: logs in with the password grant (`client.login`) and keeps the client and token on the server.
- `Ui.java` / `Page.java`: the page model; `WEB-INF/jsp/page.jsp` and the tags in `WEB-INF/tags/` render it with the
  shared UI kit (`src/main/webapp/assets/meethour-ui.css` and `.js`, copied by `Web/_shared/sync.sh`).
- `web/WebhookServlet.java`: the receiver; it verifies `X-Signature` on the raw body with
  `Webhooks.verifySignature` before parsing.

## Pages

Every page follows [`Web/_shared/PAGES.md`](../../_shared/PAGES.md) and uses the shared UI kit, so this example looks
and works like every other Meet Hour web example. Each page ends with **API calls on this page**: the SDK methods it
called and the last raw request and response.

| Page | Path | SDK calls |
|---|---|---|
| Home | `/` | `account.getUserDetails`, `account.getDashboard` |
| Settings | `/settings` | `login`, `refreshToken` |
| Meetings | `/meetings` | `meetings.upcomingMeetings`, `completedMeetings`, `missedMeetings`, `archivedMeetings`, `viewMeeting`, `deleteMeeting`, `archiveMeeting`, `deleteOccurrence`, `updateOccurrence`, `cancelMeeting` (Decline, only on meetings you were invited to) |
| Schedule | `/schedule` (`?meeting_id=` edits) | `utility.getTimezones`, `contacts.listContacts`, `meetings.scheduleMeeting`, `meetings.editMeeting` |
| Join | `/join` | `meetings.viewMeeting`, `meetings.generateJwt`, conference via the Meet Hour JS API |
| Contacts | `/contacts` | `contacts.listContacts`, `searchContacts`, `addContact`, `editContact`, `deleteContact`, `listGroups`, `addGroup`, `editGroup`, `deleteGroup`, `listGroupContacts`, `addContactsToGroup`, `removeContactsFromGroup`, `importGroupContacts` |
| Hosts | `/hosts` | `hosts.listHosts`, `addHost`, `editHost`, `deleteHost`, `listHostPermissions`, `getHostPermissions`, `saveHostPermissions` |
| Recordings | `/recordings` | `recordings.listRecordings`, `getRecording`, `deleteRecording`, `storage.saveDefaultStorage` |
| Transcriptions | `/transcriptions` | `recordings.listTranscriptions`, `viewTranscription`, `getTranscriptionQuota` |
| Analytics | `/analytics` | `analytics.usageAnalytics`, `listAnalytics`, `meetingAnalytics`, `meetingAnalyticsV13`, `meetingFeedback` |
| Webinars | `/webinars`, one webinar at `/webinars?webinar=<room>` (tabs Overview, Registration, Registrants, Payments, People; `&export=csv` downloads the registrants) | `webinars.listWebinars`, `scheduleWebinar`, `viewWebinar`, `deleteWebinar`, `webinarToken`, `viewRegistration`, `updateRegistration` (banner as multipart), `createRegistrant`, `listRegistrants`, `viewRegistrant`, `resendRegistrantEmail`, `deleteRegistrants`, `importRegistrants`, `exportRegistrants`, `listWebinarPayments`, `listParticipants`, `addParticipant`, `updateParticipant`, `removeParticipant` |
| Subscription | `/subscription` | `subscriptions.mySubscription`, `listUserSubscriptions`, `refundPreview`, `updateLicenceQuantity`, `pauseSubscription`, `resumeSubscription`, `cancelSubscription`, `cancelScheduledChange`, `switchSubscription`, `account.getCurrentSubscriptionFeatures` |
| Notifications | `/notifications` | `notifications.notificationCentre`, `markNotificationsRead`, `saveNotificationSettings` |
| Webhooks | `/webhooks` (receiver: `POST /webhooks/receive`) | webhook signature check and event parsing |
| API Explorer | `/explorer` | any of the 101 endpoints, by name, from the SDK's endpoint table |

The People tab needs a Meet Hour server with the webinar participants API; an older one answers 404 and the tab says
so instead of failing.

Without credentials every page opens and shows **Not connected** with a link to Settings. Subscription actions change
real billing, so each asks for confirmation first.

## Screenshots

Taken against a local mock of the Meet Hour API with sample data.

| Home | Meetings |
|---|---|
| ![Home](screenshots/home.png) | ![Meetings](screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](screenshots/schedule.png) | ![Join](screenshots/join.png) |

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `MEETHOUR_CLIENT_ID` | yes | OAuth client ID (portal > Developers) |
| `MEETHOUR_CLIENT_SECRET` | yes | OAuth client secret. Stays on the server. |
| `MEETHOUR_USERNAME` | yes | Your Meet Hour account e-mail |
| `MEETHOUR_PASSWORD` | yes | Your Meet Hour password. Stays on the server. |
| `MEETHOUR_API_KEY` | for Join | API key that loads the conference script |
| `MEETHOUR_BASE_URL` | no | API host, default `https://api.meethour.io` |
| `MEETHOUR_WEBHOOK_SECRET` | for Webhooks | Signing secret; deliveries with a bad or missing `X-Signature` get HTTP 401 |
| `MEETHOUR_CONFERENCE_DOMAIN` | no | Conference domain, default `meethour.io` |

Values come from environment variables, then from a `.env` file in the folder you start the app from (copy
`.env.example`). The Settings page can change the credentials while the app runs; they are kept in memory on the
server, never sent to the browser, and shared by everyone who opens this app, so run it on your own machine.

For webhooks, Meet Hour must reach the receiver: expose `http://localhost:8080/webhooks/receive` with a tunnel (for
example ngrok or cloudflared) and paste the public URL in the portal under Developers > Webhook Setup. The Webhooks
page can also send itself a signed test event.

API reference: https://docs.v-empower.com/docs/MeetHour-API/
