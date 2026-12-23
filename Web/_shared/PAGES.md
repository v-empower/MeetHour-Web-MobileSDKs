# Meet Hour examples: shared UI and page spec

Every web example uses the same UI, so a developer can switch stacks and find the same screens. The mobile examples
(Flutter, React Native, native Android/iOS) follow the same flows and labels with their own widgets. Colours come from
`Mobile/Flutter/MeetHourSDKTest/lib/theme/app_theme.dart`.

## Files

| File | Use |
|---|---|
| `meethour-ui.css` | All styles: app shell, cards, buttons, forms, tables, badges, tabs, alerts, modal, toasts, conference embed, light/dark. |
| `meethour-ui.js` | Theme toggle, mobile menu, tabs, copy, toasts, confirm dialog, JSON viewer. |
| `layout.html` | Reference markup of the shell and of every component. Copy from it. |

Each example **copies** these two files into its own static folder (for example `public/meethour-ui.css`), so it
runs alone after a clone. When the kit changes, re-copy it everywhere: `Web/_shared/sync.sh` does that.
Don't add Tailwind, Bootstrap or another CSS framework to an example. SPA examples (React, Angular) import the CSS
once and use the same class names in their components.

## Shell

- Sidebar (`.mh-sidebar`) with the Meet Hour logo and the example's stack name (`Meet Hour · Laravel`), with nav
  sections **Start** (Home, Settings), **Meetings** (Meetings, Schedule, Join), **People** (Contacts, Hosts),
  **Content** (Recordings, Transcriptions), **Insights** (Analytics), **Webinars**, **Account** (Subscription,
  Notifications), **Developer** (Webhooks, API Explorer).
- Top bar (`.mh-topbar`): page title, connection badge (`Connected as you@example.com` / `Not connected`),
  theme toggle.
- Every page starts with `.mh-page-header`: an `h1` and a one-line subtitle (same wording as the Flutter app where
  the screen exists there).
- Errors from the API are shown in an `.mh-alert-danger` with the API's `message`, and field errors next to the
  fields (`errors` in the response). Never show a stack trace.
- Every page has an "API calls on this page" disclosure at the bottom (`<details>`) that lists the SDK methods it
  uses and shows the last raw request and response in `.mh-code`. It's what makes the examples useful as a
  reference.

## Pages

| Page | Title / subtitle | SDK calls (names from the shared catalogue) | Must show |
|---|---|---|---|
| Home | Welcome / "Connect your Meet Hour developer account, then schedule your first meeting." | `account.getUserDetails`, `account.getDashboard` | Connection status, stats (upcoming meetings, contacts, recordings), next steps; "Next: schedule a meeting" button. |
| Settings | Settings / "Your Meet Hour developer credentials. They stay on this server." | `login`, `refreshToken` | Client ID, client secret, username, password, API key (for the conference script); Save & connect; Disconnect. Read defaults from `.env`. |
| Meetings | Meetings / "Upcoming, past, missed and archived meetings." | `meetings.upcomingMeetings`, `completedMeetings`, `missedMeetings`, `archivedMeetings`, `viewMeeting`, `deleteMeeting`, `archiveMeeting`, `deleteOccurrence`, `updateOccurrence`, `cancelMeeting` (invitees only) | Tabs per list; table (topic, date/time, duration, recurring badge, actions: View, Join, Edit, Archive, Delete for meetings you organize; **Decline** for meetings you were invited to). `cancelMeeting` is the invitee's decline: the API answers 403 when the organizer calls it, so never offer it on your own meetings. Organizers remove a meeting with Archive or Delete. Pagination. View opens the meeting details (`.mh-kv`, including Whiteboard, LivePad, Presentation mode, Share audio and Share video from `meeting.settings`), occurrences for recurring meetings with "Edit this occurrence" / "Delete this occurrence". |
| Schedule | Schedule / "Create a meeting now, or schedule one for later." | `utility.getTimezones`, `contacts.listContacts`, `meetings.scheduleMeeting`, `meetings.editMeeting` | Name, passcode, agenda, date, time, duration, time zone; participants and moderators (from contacts); recurrence (daily/weekly/monthly, interval, weekdays, end date or count); options (guest join, lobby, join anytime, Whiteboard, LivePad, Presentation mode, Share audio, Share video, recording storage; the last three are sent as `presentation_mode` / `share_audio` / `share_video` 1/0 and are checked by default; no visitors-mode option, which the API no longer offers on meetings, portal PR #1579 — webinars keep their audience setting); send calendar invite. On success: success card with Meeting name, Meeting ID, Passcode, Join link and "Choose how to join". Same form edits a meeting (`?meeting_id=`). |
| Join | Join / "Choose a meeting and how you want to join." | `meetings.generateJwt`, `meetings.viewMeeting` | Meeting ID (prefilled from links), join as Moderator (JWT) / Participant (contact JWT) / Guest (no JWT); conference embedded with the JS SDK in `.mh-conference`; "Join another meeting". |
| Contacts | Contacts / "People you can invite to meetings." | `contacts.listContacts`, `addContact`, `editContact`, `deleteContact`, `listGroups`, `addGroup`, `editGroup`, `deleteGroup`, `listGroupContacts`, `addContactsToGroup`, `removeContactsFromGroup`, `importGroupContacts`, `searchContacts` | Tabs Contacts / Groups; search; add/edit in a modal; bulk add to group; CSV import into a group. |
| Hosts | Hosts / "Licensed hosts on your subscription and what they may do." | `hosts.listHosts`, `addHost`, `editHost`, `deleteHost`, `listHostPermissions`, `getHostPermissions`, `saveHostPermissions` | Hosts table; add host from contacts; permissions checklist per host. |
| Recordings | Recordings / "Cloud recordings of your meetings." | `recordings.listRecordings`, `getRecording`, `deleteRecording`, `storage.saveDefaultStorage` | Table (meeting, date, size, duration); play in a `<video>`; download; delete; default storage selector. |
| Transcriptions | Transcriptions / "Meeting transcripts and your transcription quota." | `recordings.listTranscriptions`, `viewTranscription`, `getTranscriptionQuota` | Quota stat; list; transcript viewer. |
| Analytics | Analytics / "How your meetings are used." | `analytics.usageAnalytics`, `listAnalytics`, `meetingAnalytics`, `meetingAnalyticsV13`, `meetingFeedback` | Date range; stat tiles (meetings, minutes, participants); per-meeting analytics table; feedback (ratings) table. |
| Webinars | Webinars / "Webinars with registration, panelists and an audience." (Webinar plan) | `webinars.listWebinars`, `scheduleWebinar`, `viewWebinar`, `deleteWebinar`, `webinarToken`, `viewRegistration`, `updateRegistration`, `uploadRegistrationMedia`, `createRegistrant`, `listRegistrants`, `viewRegistrant`, `resendRegistrantEmail`, `deleteRegistrants`, `importRegistrants`, `exportRegistrants`, `listWebinarPayments`, `listParticipants`, `addParticipant`, `updateParticipant`, `removeParticipant` | List; schedule form (title, start, end, time zone, audience/visitors setting, people with roles, optional video, registration mode none/page/external with capacity, "Notify people" checkbox sent as `notify`). Opening a webinar (`?webinar=<meeting_id>`) shows tabs, using `.mh-tabs`: **Overview** (details and role links: moderator, panelist, presenter, participant, visitor, with copy buttons); **Registration** (`viewRegistration`; form for mode, open, external URL, capacity, closes at, field settings phone/org/job title/country off/optional/required, custom questions, highlights, show speakers/host/seats left, price amount + currency or free, reminders 1 day/1 hour/15 min, banner upload or remove; saved with `updateRegistration` as multipart when a banner file is chosen); **Registrants** (table from `listRegistrants` with view/join link, resend e-mail and delete per row, bulk delete, "Add registrant", import from CSV/paste or a contact group via `importRegistrants` showing added/already/skipped/errors, "Export CSV" downloading `exportRegistrants`); **Payments** (`listWebinarPayments` table: name, e-mail, amount in minor units formatted with the currency, gateway, status, paid at; empty state for free webinars); **People** (`listParticipants` table: name, e-mail, role, destination main/backstage, join link; add form with name, e-mail, role, initial destination and notify; change role/destination inline; remove with confirm. Participants endpoints need portal PR #1581: if the API answers 404 for the path, show an `.mh-alert-info` that the feature isn't deployed yet). When the plan lacks webinars, show the API's message in an `.mh-alert-warning` with an upgrade link, not an error. |
| Subscription | Subscription / "Your plan, licences and billing." | `subscriptions.mySubscription`, `listUserSubscriptions`, `refundPreview`, `updateLicenceQuantity`, `pauseSubscription`, `resumeSubscription`, `cancelSubscription`, `cancelScheduledChange`, `switchSubscription`, `account.getCurrentSubscriptionFeatures` | Plan card, features, licence quantity; actions behind a confirm dialog that states what happens (billing changes are real). |
| Notifications | Notifications / "What Meet Hour has told you." | `notifications.notificationCentre`, `markNotificationsRead`, `saveNotificationSettings` | List with unread badges, mark all read; settings switches. |
| Webhooks | Webhooks / "Events Meet Hour sends to this example." | (receiver) webhook `verifySignature` / `parseEvent` | The receiver URL to paste in the portal (Developers > Webhook Setup), the last 50 events (type, time, payload), signature check result. |
| API Explorer | API Explorer / "Call any endpoint and see the raw request and response." | any endpoint by name | Endpoint picker grouped by module (from the SDK's endpoint table), JSON body editor prefilled with required fields, Send, response with status. |

## Rules

- The client secret and password never reach the browser: server examples call the API on the server; SPA examples
  (React, Angular, jQuery, Generic JS, Flutter web) call a small backend (the Node.js example's `/api` proxy, or
  their own) for login and tokens and keep only the access token in memory.
- Configuration comes from `.env` (`MEETHOUR_CLIENT_ID`, `MEETHOUR_CLIENT_SECRET`, `MEETHOUR_USERNAME`,
  `MEETHOUR_PASSWORD`, `MEETHOUR_API_KEY`, `MEETHOUR_BASE_URL`, `MEETHOUR_WEBHOOK_SECRET`). Ship `.env.example`,
  never `.env`.
- Use the published SDK of the stack (PHP SDK, pymeethour, Java SDK, .NET SDK, React/Angular SDK, Flutter
  `meet_hour`, React Native SDK) at the version with full v1.2 coverage, not hand-written HTTP calls.
- Each example's README: what it shows, requirements (oldest and newest supported runtime), setup in 3–5 commands,
  `.env` table, page list, and a link to the API docs. Screenshots are linked, not committed.
- Accessible: labels on every input, buttons are `<button>`, focus visible, works at 375 px wide.

## Token backend (SPA and mobile examples)

Apps that run on a device or in the browser never hold the client secret or the account password. They call a
small backend that holds them (in its `.env`) and signs in to Meet Hour on their behalf. The Node.js example's
`/api` is that backend; any backend with the same two routes works (the third, for the Webhooks screen, is optional).

| Route | Body | Answer | Used by |
|---|---|---|---|
| `POST {BACKEND}/token` | `{}` | `{"access_token": "...", "expires_in": 604800}` | Flutter (mobile and web), React Native: they call the API with `MeetHourClient(accessToken)` |
| `POST {BACKEND}/jwt` | `{"meeting_id": "MHR...", "contact_id": 12}` (`contact_id` optional) | `{"jwt": "...", "pcode": "..."}` | Native Android and iOS examples, which have no REST client |
| `GET {BACKEND}/webhooks/events` (optional) | none | `{"events": [{"receivedAt": "...", "type": "meeting.started", "id": "...", "timestamp": "...", "signature": "valid", "verified": true, "payload": {...}}]}`, newest first | Mobile Webhooks screens (React Native): a phone can't receive webhooks, so the backend's receiver (Node.js example: `POST {origin}/webhooks/meethour`, the URL to paste in the portal) keeps the last 50 and serves them here. Without this route the screen says so |

Errors: an HTTP status of 400 or more with `{"message": "..."}`; the apps show the message.

The access token from `/token` can do anything the account can. That's fine on a developer's machine. In
production, put your own user sign-in in front of these routes, and prefer `/jwt` (one meeting) or a backend that
calls the API itself over handing out the access token.
