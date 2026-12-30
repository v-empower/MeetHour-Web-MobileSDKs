# Meet Hour CodeIgniter example

A CodeIgniter 4 app. Every page of the Meet Hour examples (see [`Web/_shared/PAGES.md`](../../_shared/PAGES.md)): schedule, list, edit and
delete meetings, join them in the page, manage contacts, groups and hosts, play recordings, read transcripts, analytics,
webinars, your subscription and notifications, receive webhooks, and call any of the 114 API endpoints from the API
Explorer. Every call goes through the [Meet Hour PHP SDK](https://github.com/v-empower/MeetHour-PHP-SDK)
(`MeetHourApp\Client\MeetHourClient`) on the server, and each page shows the requests it made and the raw responses.

## Requirements

A Meet Hour account on the Developer plan or higher ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

| | Oldest | Newest |
|---|---|---|
| PHP | 8.2 (CodeIgniter 4.7's minimum) | 8.5 |
| CodeIgniter | 4.7 | 4.7 |

Extensions: `intl`, `mbstring`, `json`, `curl`. No database. [Composer 2](https://getcomposer.org).
For PHP 7.4 to 8.1, use the [plain PHP example](../CorePHP): same pages, same code.

PHP 8.6 isn't supported by CodeIgniter 4.7.7 yet: PHP 8.6 warns that its session handler has no `create_sid()`
method, and CodeIgniter turns that warning into an error on every request. Use PHP 8.5 until CodeIgniter ships a fix.

## Setup

```bash
cd Web/PHP/CodeIgniter
composer install
cp .env.example .env        # then fill in the MEETHOUR_* values
php spark serve
```

Open <http://localhost:8080>. Without credentials every page opens and says "Not connected"; add them on the Settings page
or in `.env`. Tests: `composer test` (every page opens without credentials; webhook signatures are checked; the webinar tabs render and their forms call the right SDK methods, with the SDK replaced by `MeetHour\Example\Testing\FakeClient`).

### Meet Hour PHP SDK version

The pages use the SDK's v1.2 client, which is in `meethour/php-sdk` 1.2.0. Until 1.2.0 is on Packagist,
`composer.json` installs it from the SDK's `master` branch (`dev-master as 1.2.0`), where 1.2 is merged.
After the release this becomes `"meethour/php-sdk": "^1.2"` and the `repositories` entry goes.

## `.env`

CodeIgniter reads `.env` itself (`.env.example` lists every value, including `CI_ENVIRONMENT` and `app.baseURL`).

| Variable | Required | What it is |
|---|---|---|
| `MEETHOUR_CLIENT_ID` | yes | Client ID, from **Developers** in the [portal](https://portal.meethour.io/customer/developers). |
| `MEETHOUR_CLIENT_SECRET` | yes | Client secret, from the same page. Never sent to the browser. |
| `MEETHOUR_USERNAME` | yes | Email of your Meet Hour account (Developer plan or higher). |
| `MEETHOUR_PASSWORD` | yes | Its password. Never sent to the browser. |
| `MEETHOUR_API_KEY` | for Join | API key that loads the conference script on the Join page. |
| `MEETHOUR_WEBHOOK_SECRET` | for Webhooks | Signing secret from **Developers > Webhook Setup**. |
| `MEETHOUR_BASE_URL` | no | API base URL. Default `https://api.meethour.io`. |
| `MEETHOUR_CONFERENCE_DOMAIN` | no | Conference domain for the JavaScript SDK. Default `meethour.io`. |
| `MEETHOUR_API_RELEASE` | no | Version of the conference script. Default `v2.4.6`. |

The example signs in once per session with the password grant and keeps the access and refresh tokens in CodeIgniter's
session on the server. Values saved on the Settings page override `.env` for that session.

## Pages

| Page | Path | SDK calls |
|---|---|---|
| Home | `/` | `account.getUserDetails`, `account.getDashboard` |
| Settings | `/settings` | `auth.login`, `auth.refreshToken` |
| Meetings | `/meetings`, `/meeting?meeting_id=` | `meetings.upcomingMeetings`, `completedMeetings`, `missedMeetings`, `archivedMeetings`, `viewMeeting`, `archiveMeeting`, `deleteMeeting`, `updateOccurrence`, `deleteOccurrence` (organizers); `cancelMeeting` = Decline (invitees only: the API answers 403 to the organizer) |
| Schedule | `/schedule`, `/schedule?meeting_id=` | `utility.getTimezones`, `contacts.listContacts`, `meetings.scheduleMeeting`, `meetings.editMeeting` |
| Join | `/join?meeting_id=` | `meetings.viewMeeting`, `meetings.generateJwt`, conference via the JavaScript SDK |
| Contacts | `/contacts` | `contacts.listContacts`, `searchContacts`, `addContact`, `editContact`, `deleteContact`, `listGroups`, `addGroup`, `editGroup`, `deleteGroup`, `listGroupContacts`, `addContactsToGroup`, `removeContactsFromGroup`, `importGroupContacts` |
| Hosts | `/hosts` | `hosts.listHosts`, `addHost`, `editHost`, `deleteHost`, `listHostPermissions`, `getHostPermissions`, `saveHostPermissions`, `subscriptions.listUserSubscriptions` |
| Recordings | `/recordings` | `recordings.listRecordings`, `getRecording`, `deleteRecording`, `storage.saveDefaultStorage` |
| Transcriptions | `/transcriptions` | `recordings.getTranscriptionQuota`, `listTranscriptions`, `viewTranscription` |
| Analytics | `/analytics` | `analytics.usageAnalytics`, `listAnalytics`, `meetingAnalytics`, `meetingAnalyticsV13`, `meetingFeedback` |
| Webinars | `/webinars`; one webinar at `/webinars?webinar=<meeting_id>&tab=overview\|registration\|registrants\|payments\|people` | `webinars.listWebinars`, `scheduleWebinar` (with `registration` and `notify`), `viewWebinar`, `deleteWebinar`, `webinarToken`; Registration tab: `viewRegistration`, `updateRegistration` (banner sent as multipart with `MeetHourApp\Client\Upload`), `uploadRegistrationMedia`; Registrants tab: `listRegistrants`, `createRegistrant`, `viewRegistrant`, `resendRegistrantEmail`, `deleteRegistrants`, `importRegistrants`, `exportRegistrants` (CSV download); Payments tab: `listWebinarPayments`; People tab: `listParticipants`, `addParticipant`, `updateParticipant`, `removeParticipant` (an info notice when the API doesn't have them yet, portal PR #1581) |
| Subscription | `/subscription` | `subscriptions.mySubscription`, `listUserSubscriptions`, `refundPreview`, `updateLicenceQuantity`, `pauseSubscription`, `resumeSubscription`, `cancelSubscription`, `cancelScheduledChange`, `switchSubscription`, `account.getCurrentSubscriptionFeatures` |
| Notifications | `/notifications` | `notifications.notificationCentre`, `markNotificationsRead`, `saveNotificationSettings` |
| Webhooks | `/webhooks`, receiver `POST /webhooks/receive` | `MeetHourApp\Webhooks\Webhook::verifySignature`, `parseEvent` |
| API Explorer | `/explorer` | any endpoint in `MeetHourApp\Client\Endpoints::ALL` |

Subscription actions change real billing; each one asks for confirmation first.

## How it's built

- `app/Config/Routes.php`: `POST /webhooks/receive` and one route for every page.
- `app/Config/Filters.php`: the CSRF filter runs on every POST except `webhooks/receive`.
- `app/Controllers/MeetHour.php`: builds `MeetHour\Example\App` with CodeIgniter's session
  (`app/Libraries/CodeIgniterSessionStore.php`), `csrf_field()`, `site_url()`, `base_url()` and `env()`, and returns its response.
- `meethour/src` and `meethour/views`: the pages and templates, copied from [`Web/PHP/_common`](../_common), the same
  code the plain PHP and Laravel examples use. Edit them there and run `Web/PHP/_common/sync.sh`.
- `public/assets`: the shared UI kit (`meethour-ui.css`, `meethour-ui.js`), copied by `Web/_shared/sync.sh`. No CSS framework.
- `writable/meethour`: the webhook log.

## Webhooks

Meet Hour can't reach `localhost`. Expose the example with a tunnel (for example `cloudflared tunnel --url http://localhost:8080`)
and paste `https://<tunnel>/webhooks/receive` in **Developers > Webhook Setup**. The Webhooks page shows the last 50 deliveries
and whether each signature matched; "Send a signed test event" checks your secret without the portal.

## Screenshots

Taken with sample data, signed in as a sample account.

| Home | Meetings |
|---|---|
| ![Home](screenshots/home.png) | ![Meetings](screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](screenshots/schedule.png) | ![Join](screenshots/join.png) |

## Links

- API reference: <https://docs.v-empower.com/docs/MeetHour-API/>
- PHP SDK: <https://github.com/v-empower/MeetHour-PHP-SDK>
