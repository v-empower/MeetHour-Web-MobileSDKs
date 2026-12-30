# Meet Hour example: Sails.js

Every page of the Meet Hour v1.2 API in a Sails.js app, server-rendered with the shared UI kit, plus a webhook
receiver with signature verification. It uses `meet-hour-react-web-sdk/server` (`MeetHourClient`,
`verifySignature`, `parseEvent`, `ENDPOINTS`).

The page logic and templates are the same as the [Node.js example](../NodeJS) (`api/lib/` and `views/` are copies
of `NodeJS/lib/` and `NodeJS/views/`); this example shows how they plug into Sails: routes in `config/routes.js`,
one controller action per page in `api/controllers/PagesController.js`, the webhook's raw body kept by a custom
`bodyParser` in `config/http.js`. The browser examples use the Node.js example's `/api`, not this app.

## Requirements

A Meet Hour account on the Developer plan or higher ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

| | Oldest | Newest | Tested |
|---|---|---|---|
| Node.js | 22 (oldest maintained LTS) | 26 (current LTS) | 22.24.0 and 26.15.1 |
| Sails | 1.5.18 | | |

No database, sockets or Grunt: those hooks are off in `.sailsrc`.

## Setup

```bash
cd Web/Javascript/SailsJS
cp .env.example .env   # then fill in your credentials
npm install
npm start              # http://localhost:1337
```

`npm test` lifts the app without credentials and checks every page, the kit assets and the webhook signature check, and runs the Webinars page against a fake Meet Hour API (every tab, every form, banner upload through Skipper, two-call save when a list is cleared, CSV download).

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
| `PORT` | no | HTTP port, default `1337` |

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
