# Meet Hour example: Node.js (Express)

Every page of the Meet Hour v1.2 API, server-rendered with the shared UI kit, plus:

- a **webhook receiver** with signature verification (`POST /webhooks/meethour`);
- the **`/api` token backend** the browser examples (React, Angular, jQuery, Generic JavaScript, Flutter web) and
  the mobile examples use, so no client secret ever reaches a browser or a phone.

It uses the server entry of the TypeScript SDK, `meet-hour-react-web-sdk/server` (`MeetHourClient`,
`verifySignature`, `parseEvent`, `ENDPOINTS`), with no hand-written HTTP calls.

## Requirements

A Meet Hour account on the Developer plan or higher ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

| | Oldest | Newest | Tested |
|---|---|---|---|
| Node.js | 22 (oldest maintained LTS) | 26 (current LTS) | 22.24.0 and 26.15.1 |
| Express | 5.3 | | |

## Setup

```bash
cd Web/Javascript/NodeJS
cp .env.example .env   # then fill in your credentials
npm install
npm start              # http://localhost:3000
```

`npm test` checks every page without credentials, the `/api` routes, CORS and the webhook signature check, and runs the Webinars page against a fake Meet Hour API (every tab renders, every form calls the right endpoint, the banner goes as multipart, in a second call when the save clears a list, the CSV export downloads as `registrants-<id>.csv`, and `/api` passes browser uploads and the CSV through).

> **SDK version.** Until 2.1.0 is on npm (npm still has 2.0.5), `package.json` installs the SDK from
> `vendor/meet-hour-react-web-sdk-2.1.0.tgz`, a pack of its v1.2 work
> (https://github.com/v-empower/meet-hour-react-web-sdk/pull/5, commit `1e9903c`, since merged into the SDK's `master`).
> The pack predates the Full HD / Ultra HD meeting options that the SDK's `master` gained later (pull #7). After the
> release, replace that line with `"meet-hour-react-web-sdk": "^2.1.0"` and delete `vendor/`.

## Configuration (`.env`)

| Variable | Required | Meaning |
|---|---|---|
| `MEETHOUR_CLIENT_ID` | yes | Client ID of your developer app (portal: Developers > API Credentials) |
| `MEETHOUR_CLIENT_SECRET` | yes | Client secret of that app. Stays on the server. |
| `MEETHOUR_USERNAME` | yes | Email of the Meet Hour account the example signs in as |
| `MEETHOUR_PASSWORD` | yes | Password of that account. Stays on the server. |
| `MEETHOUR_API_KEY` | for Join | API key that loads the conference script |
| `MEETHOUR_BASE_URL` | no | API origin, default `https://api.meethour.io` |
| `MEETHOUR_WEBHOOK_SECRET` | for Webhooks | Signing secret from Developers > Webhook Setup; verifies `X-Signature` |
| `PORT` | no | HTTP port, default `3000` |
| `CORS_ORIGINS` | no | Browser origins allowed to call `/api`, comma separated. Empty: any `localhost` port. |

Settings changed on the Settings page last until the server restarts. Secret fields are never sent back to the
browser.

## Pages

> **Webinar People tab:** adding, changing and removing people on an existing webinar needs portal PR #1581 on the API. Until it's deployed the API answers 404 and the tab shows a notice instead of an error.

| Page | What you can do | SDK calls |
|---|---|---|
| Home | Connection status, stats, next steps | `account.getUserDetails, account.getDashboard` |
| Settings | Credentials and connect / disconnect | `auth.login, auth.refreshToken` |
| Meetings | Upcoming, completed, missed, archived; view, join, edit, cancel, archive, delete; meeting details with tools and occurrences | `meetings.upcomingMeetings, completedMeetings, missedMeetings, archivedMeetings, viewMeeting, cancelMeeting, deleteMeeting, archiveMeeting, updateOccurrence, deleteOccurrence` |
| Schedule | Create or edit a meeting: people, recurrence, options, Whiteboard, LivePad, Presentation mode, Share audio, Share video | `utility.getTimezones, contacts.listContacts, meetings.scheduleMeeting, editMeeting` |
| Join | Join as moderator (JWT), participant (contact JWT) or guest; embedded conference | `meetings.generateJwt, viewMeeting` |
| Contacts | Contacts and groups: search, add/edit in a modal, delete, bulk add to group, remove, CSV import | `contacts.listContacts, searchContacts, addContact, editContact, deleteContact, listGroups, addGroup, editGroup, deleteGroup, listGroupContacts, addContactsToGroup, removeContactsFromGroup, importGroupContacts` |
| Hosts | Hosts, add from contacts, permissions per host | `hosts.listHosts, addHost, editHost, deleteHost, listHostPermissions, getHostPermissions, saveHostPermissions` |
| Recordings | List, play, download, delete; default storage | `recordings.listRecordings, getRecording, deleteRecording, storage.saveDefaultStorage` |
| Transcriptions | Quota, list, transcript viewer | `recordings.getTranscriptionQuota, listTranscriptions, viewTranscription` |
| Analytics | Date range, usage tiles, per-meeting analytics (v1.2 and v1.3), feedback | `analytics.usageAnalytics, listAnalytics, meetingAnalytics, meetingAnalyticsV13, meetingFeedback` |
| Webinars | List; schedule with audience, people, registration (none / page / external, capacity) and "Notify people"; a webinar opens in tabs: **Overview** (role links), **Registration** (mode, capacity, closes at, fields, questions, highlights, price, reminders, banner upload), **Registrants** (view, resend, delete, bulk delete, add, import CSV or a contact group, export CSV), **Payments**, **People** (add, change role and destination, remove; shows a notice until portal PR #1581 is deployed); plan notice when the plan lacks webinars | `webinars.listWebinars, scheduleWebinar, viewWebinar, deleteWebinar, webinarToken, viewRegistration, updateRegistration, uploadRegistrationMedia, createRegistrant, listRegistrants, viewRegistrant, resendRegistrantEmail, deleteRegistrants, importRegistrants, exportRegistrants, listWebinarPayments, listParticipants, addParticipant, updateParticipant, removeParticipant` |
| Subscription | Plan, features, licences; pause, resume, cancel, switch (each asks first) | `subscriptions.mySubscription, listUserSubscriptions, refundPreview, updateLicenceQuantity, pauseSubscription, resumeSubscription, cancelSubscription, cancelScheduledChange, switchSubscription, account.getCurrentSubscriptionFeatures` |
| Notifications | Inbox with unread badges, mark read, settings | `notifications.notificationCentre, markNotificationsRead, saveNotificationSettings` |
| Webhooks | Receiver URL to paste in the portal, last 50 events with the signature result (`verifySignature` against the raw body, `parseEvent`) | `webhooks.verifySignature, parseEvent` |
| API Explorer | Any endpoint from the SDK table, JSON body prefilled with required fields, raw response | `any endpoint by name` |

## The `/api` backend

| Route | Body | Answer |
|---|---|---|
| `GET /api/config` | | `{"configured", "connected", "api_key", "base_url", "conference_domain"}` (no secrets) |
| `POST /api/token` | `{}` | `{"access_token", "token_type", "expires_in", "user"}`; refreshes the token when it is about to expire |
| `POST /api/jwt` | `{"meeting_id", "contact_id"?}` | `{"jwt", "pcode"}` for apps without a REST client |
| `GET /api/endpoints` | | The SDK's endpoint table, for API explorers |
| `GET /api/webhooks/events` | | The last 50 webhook events this server received |
| `POST /api/v1.2/<path>`, `/api/v1.3/<path>` | the endpoint's body (JSON, or multipart with files) | Runs that endpoint with the SDK, using the caller's `Bearer` token, and returns Meet Hour's answer and status (text for the CSV export) |

Errors answer with an HTTP status of 400 or more and `{"message": "..."}`. This matches the token backend contract
in `Web/_shared/PAGES.md`. The access token from `/api/token` can do anything the account can: that's fine on a
developer's machine. In production, put your own user sign-in in front of these routes.

## Files

- `server.js`: Express app, routes, webhook route (raw body), static kit files.
- `lib/pages.js`: every page as a plain function (`{ method, query, body }` in, view or redirect out). The Sails.js
  example uses the same file.
- `lib/meethour.js`: the connection (SDK client, login, token refresh, request log for the API calls panel).
- `lib/api-proxy.js`: the `/api` backend. `lib/webhooks.js`: receiver and event store. `lib/webinar.js`: webinar request bodies and answer parsing.
- `views/`: EJS templates built from `Web/_shared/layout.html`.

## Screenshots

Connected to an account with sample data:

| Home | Meetings |
|---|---|
| ![Home](screenshots/home.png) | ![Meetings](screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](screenshots/schedule.png) | ![Join](screenshots/join.png) |

## Rules this example follows

- Same shell, page titles, sidebar and components as every other web example (`Web/_shared/layout.html`,
  `Web/_shared/PAGES.md`). The kit's CSS and JS are copied in by `Web/_shared/sync.sh`; don't edit the copies.
- The client secret and the account password never reach a browser.
- API errors show the API's `message` (and field errors next to the fields), never a stack trace. Without
  credentials every page shows a clear "Not connected" state instead of an error.
- Every page has an "API calls on this page" panel with the SDK methods it uses and the raw requests and responses.

API reference: https://docs.v-empower.com/docs/MeetHour-API/
