# Meet Hour Laravel example

A Laravel 13 app. Every page of the Meet Hour examples (see [`Web/_shared/PAGES.md`](../../_shared/PAGES.md)): schedule, list, edit and
delete meetings, join them in the page, manage contacts, groups and hosts, play recordings, read transcripts, analytics,
webinars, your subscription and notifications, receive webhooks, and call any of the 114 API endpoints from the API
Explorer. Every call goes through the [Meet Hour PHP SDK](https://github.com/v-empower/MeetHour-PHP-SDK)
(`MeetHourApp\Client\MeetHourClient`) on the server, and each page shows the requests it made and the raw responses.

## Requirements

A Meet Hour account on the Developer plan or higher ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

| | Oldest | Newest |
|---|---|---|
| PHP | 8.3 (Laravel 13's minimum) | 8.6 |
| Laravel | 13 | 13 |

No database, Node.js or Vite: sessions and cache use files, and the UI is the shared CSS kit. [Composer 2](https://getcomposer.org).
For PHP 7.4 to 8.2, use the [plain PHP example](../CorePHP): same pages, same code.

## Setup

```bash
cd Web/PHP/Laravel
composer install
cp .env.example .env && php artisan key:generate   # then fill in the MEETHOUR_* values
php artisan serve
```

Open <http://localhost:8000>. Without credentials every page opens and says "Not connected"; add them on the Settings page
or in `.env`. Tests: `php artisan test` (every page opens without credentials; webhook signatures are checked; the webinar tabs render and their forms call the right SDK methods, with the SDK replaced by `MeetHour\Example\Testing\FakeClient`).

With Docker instead of a local PHP:

```bash
docker run --rm -it -v "$PWD":/app -w /app -p 8000:8000 composer:2 sh -c "composer install && cp -n .env.example .env && php artisan key:generate && php artisan serve --host=0.0.0.0"
```

### Meet Hour PHP SDK version

The pages use the SDK's v1.2 client, which is in `meethour/php-sdk` 1.2.0. Until 1.2.0 is on Packagist,
`composer.json` installs it from the SDK's `master` branch (`dev-master as 1.2.0`), where 1.2 is merged.
After the release this becomes `"meethour/php-sdk": "^1.2"` and the `repositories` entry goes.

## `.env`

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

The example signs in once per session with the password grant and keeps the access and refresh tokens in Laravel's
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

- `routes/web.php`: `POST /webhooks/receive` (excluded from CSRF in `bootstrap/app.php`) and one route for every page.
- `app/Http/Controllers/MeetHourController.php`: builds `MeetHour\Example\App` with Laravel's session
  (`app/Support/LaravelSessionStore.php`), `csrf_field()`, `url()`, `asset()` and `config('services.meethour')`, and
  returns its response.
- `config/services.php`: the `meethour` block, read from `.env`. The SDK's own service provider is auto-discovered and
  reads `client_id` / `client_secret` from it, so you can also type-hint `MeetHourApp\Client\MeetHourClient` in your own controllers.
- `meethour/src` and `meethour/views`: the pages and templates, copied from [`Web/PHP/_common`](../_common), the same
  code the plain PHP and CodeIgniter examples use. Edit them there and run `Web/PHP/_common/sync.sh`.
- `public/assets`: the shared UI kit (`meethour-ui.css`, `meethour-ui.js`), copied by `Web/_shared/sync.sh`. No CSS framework.

## Webhooks

Meet Hour can't reach `localhost`. Expose the example with a tunnel (for example `cloudflared tunnel --url http://localhost:8000`)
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
