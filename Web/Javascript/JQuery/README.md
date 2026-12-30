# Meet Hour example: jQuery

Every page of the Meet Hour v1.2 API in a static web page (jQuery 4.1 (from code.jquery.com with Subresource Integrity)), with the shared UI kit and the Meet Hour
conference JavaScript API (`MeetHourExternalAPI`) on the Join page.

## Requirements

A Meet Hour account on the Developer plan or higher ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

| | |
|---|---|
| Browser | Any current Chrome, Edge, Firefox or Safari |
| Backend | The [Node.js example](../NodeJS) on Node.js 22 to 26 |

There is nothing to build. Tested in Chrome, served by `python3 -m http.server`, against the Node.js example on
Node 26.15.1.

## Setup

```bash
# 1. Start the Node.js example (it holds the credentials): see ../NodeJS
cd Web/Javascript/JQuery
python3 -m http.server 8080   # or: npx http-server -p 8080
# open http://localhost:8080
```

Opening `index.html` as a file does not work: the backend only answers web origins on `localhost`.

Tests (Node.js 22+, no install): `node --test test/*.test.js` runs the Webinars page logic against a fake API: every tab renders, every form calls the right SDK method, and a banner save that clears a list is split into two calls.

## Configuration

The token backend's URL is `window.MEETHOUR_BACKEND` in `index.html` (default `http://localhost:3000/api`). The
Meet Hour credentials are not set here: they live in `Web/Javascript/NodeJS/.env`.

## How it talks to Meet Hour

This app runs entirely in the browser, so it can't hold the client secret or the account password. It uses the
[Node.js example](../NodeJS) as its backend:

1. On start it calls `POST http://localhost:3000/api/token`. The backend signs in to Meet Hour with the
   credentials in its own `.env` and answers with an access token, which this app keeps in memory only.
2. Every API call goes to `http://localhost:3000/api/v1.2/<path>` with `Authorization: Bearer <token>`. The
   backend runs the same endpoint with the Meet Hour SDK and returns Meet Hour's answer unchanged.
3. Webhooks are received and verified by the backend; the Webhooks page reads them from `/api/webhooks/events`.

Start the Node.js example first (with credentials in `Web/Javascript/NodeJS/.env`). Without it, or without
credentials, every page still opens and says it is not connected.

## Files

- `index.html`: the shell (sidebar, top bar) from `Web/_shared/layout.html`.
- `js/pages.js`: every page as plain functions (load, render, actions), and `js/webinar.js`: the webinar request
  bodies and answer parsing. The Generic JavaScript and jQuery examples share both files.
- `js/app.js` uses jQuery: `$.ajax` for the backend, delegated `$(document).on(...)` handlers for forms and buttons, and `$.ajax({ dataType: "script" })` to load the conference script.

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
| Webhooks | Receiver URL (on the Node.js example) and the events it received and verified | `webhooks.verifySignature, parseEvent` |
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
