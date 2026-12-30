# Meet Hour examples: shared UI and page spec

Every web example uses the same UI, so a developer can switch stacks and find the same screens. The mobile examples
(Flutter, React Native, native Android/iOS) follow the same flows and labels with their own widgets. The look is the
approved Meet Hour design: the dashboard's brand palette, the official logo, a blue sidebar and a rounded content panel.
It matches the Flutter example (`Mobile/Flutter/MeetHourSDKTest/lib/theme/app_theme.dart`, `lib/app.dart`).

## Files

| File | Use |
|---|---|
| `meethour-ui.css` | All styles: brand palette, logo and icons (inline, no image files), app shell, header cards, meetings rows, Schedule sections, Join stage, Home cards, buttons, forms, tables, badges, tabs, alerts, modal, toasts, light/dark. |
| `meethour-ui.js` | Theme toggle, mobile menu, tabs, copy, toasts, confirm dialog, JSON viewer; `MH.when`, `MH.length`, `MH.initials` for meetings rows. |
| `layout.html` | Reference markup of the shell, the Meetings page and the shared components. Copy from it. |
| `home.html`, `schedule.html`, `join.html` | Reference markup of the Home, Schedule and Join pages. |

Each example **copies** these two files into its own static folder (for example `public/meethour-ui.css`), so it
runs alone after a clone. When the kit changes, re-copy it everywhere: `Web/_shared/sync.sh` does that.
Don't add Tailwind, Bootstrap or another CSS framework to an example. SPA examples (React, Angular) import the CSS
once and use the same class names in their components.

## Shell

### Palette

CSS variables in `:root` (dark values under `[data-theme="dark"]`). Use the variables, not hex values, in an example.

| Variable | Light | Use |
|---|---|---|
| `--mh-primary` / `--mh-primary-dark` / `--mh-primary-soft` | #4B6790 / #3D5577 / #E6EDF7 | Sidebar, buttons, icon chips; hover; selected cards, info alerts |
| `--mh-accent`, `--mh-link` / `--mh-deep` / `--mh-light` | #395EC1 / #15329A / #E6F3FF | Links; text and background of light chips and badges |
| `--mh-bg` / `--mh-card` / `--mh-border` / `--mh-divider` | #F1F5F9 / #FFFFFF / #D8DEE8 / #E8EDF4 | Content panel, cards, inputs, row lines |
| `--mh-text` / `--mh-muted` / `--mh-placeholder` | #1E293B / #5B6678 / #8391A5 | Text |
| `--mh-success*`, `--mh-warning*`, `--mh-danger*`, `--mh-violet*` | #EEF7D9/#3F5C04, #FFEFD9/#8A4600, #FFE3E3/#A61B1B, #EFEAFB/#5B3DB0 | Badges, alerts, chips (background / text) |
| `--mh-code-bg`, `--mh-stage` | #1F2A3D | Code blocks, the Join stage |

Font: Roboto, then the system font (no web font is loaded).

### Layout

- **Sidebar** (`.mh-sidebar`, blue): the official logo in white, `<span class="mh-logo" role="img" aria-label="Meet Hour"></span>`
  (a CSS mask, so no image file to copy; it takes the text colour), then `<small>SDK example · Laravel</small>`.
  Nav sections in white at 80 % (`.mh-nav-section`): **Start** (Home, Settings), **Meetings** (Meetings, Schedule, Join),
  **People** (Contacts, Hosts), **Content** (Recordings, Transcriptions), **Insights** (Analytics), **Webinars**,
  **Account** (Subscription, Notifications), **Developer** (Webhooks, API Explorer). Each link has an icon,
  `<i class="mh-ico mh-ico-meetings" aria-hidden="true"></i>`; the current page has `aria-current="page"` (or class
  `active`) and shows as a white pill with blue text. Icons: home, settings, meetings, schedule, join, contacts, hosts,
  recordings, transcriptions, analytics, webinars, subscription, notifications, webhooks, explorer, plus search, plus,
  clock, menu, copy, whiteboard, sun, moon, contrast.
- **Content panel** (`.mh-main`): rounded (24 px) `#F1F5F9` panel with a 12 px margin on the blue background.
  Under 900 px the sidebar slides in from the menu button and the panel fills the screen.
- **Top bar** (`.mh-topbar`): breadcrumb `<ol class="mh-breadcrumb"><li><a href="/">Meet Hour</a></li><li aria-current="page">Meetings</li></ol>`
  (Schedule and Join: Meet Hour › Meetings › Schedule), connection badge (`.mh-badge-success` "Connected · you@example.com",
  with a green dot / `.mh-badge-muted` "Not connected"), theme toggle `<button class="mh-icon-btn" data-mh-theme-toggle aria-label="Theme"></button>`
  (the script draws its sun / moon / contrast icon and cycles light, dark, system).
- **Header card**: every page starts with
  `.mh-page-header` > `.mh-page-title` (`.mh-icon-chip` with the page's icon + `h1` + one-line `p`), and the page's
  main actions on the right (same wording as the Flutter app where the screen exists there).
- Cards (`.mh-card`, 16 px radius, no border) stack in `.mh-content` with a 16 px gap.
- Errors from the API are shown in an `.mh-alert-danger` with the API's `message`, and field errors next to the
  fields (`errors` in the response). Plan limits use `.mh-alert-warning` with an upgrade link; notices use
  `.mh-alert-info`. Never show a stack trace.
- Every page has an "API calls on this page" disclosure at the bottom (`<details class="mh-card">`) that lists the SDK
  methods it uses and shows the last raw request and response in `.mh-code`. It's what makes the examples useful as a
  reference.

### Designed pages

- **Home** (`home.html`): header card; `.mh-next-meeting` (blue card: "Next meeting", title, "Today · 6:30 PM · 1 h · ID",
  **Join now** `.mh-btn-light` and **All meetings** `.mh-btn-secondary`; with nothing upcoming, "No upcoming meetings" and
  "Schedule a meeting"); `.mh-quick-actions` of `.mh-quick` links (Schedule, Join, Contacts, Recordings, each with a
  small coloured `.mh-icon-chip-sm`); stats in `.mh-grid-3`. When not connected, the next-meeting card is replaced by
  the "Connect your account" card that links to Settings.
- **Meetings** (`layout.html`): tabs (`.mh-tab-count` for counts when known); each list is `.mh-meetings` with an
  `.mh-meeting-head` and one `.mh-meeting-row` per meeting:
  `.mh-when` (`.mh-when-day` "Today" / "Tomorrow" / "Tue, 23 Dec", `.mh-when-time` "6:30 PM · 1 h 30 min", in the
  meeting's time zone; `MH.when()` and `MH.length()` in the browser), `.mh-meeting-main` (`.mh-meeting-initials`,
  title linking to View, meeting ID with a Copy `.mh-link-btn`, Recurring `.mh-badge`), `.mh-meeting-role`
  (Organizer `.mh-badge-success` / Invited `.mh-badge-violet`) and `.mh-meeting-actions`: a visible **Join** button,
  View, then Edit / Archive / Delete (`.mh-btn-danger-outline`) for organizers, or only **Decline** for invitees.
  Past and archived lists may leave Join out.
- **Schedule** (`schedule.html`): numbered sections, each a
  `<fieldset class="mh-section"><legend class="mh-section-title"><span class="mh-step">1</span>Basics</legend>`:
  1 Basics, 2 When (with the Repeat `.mh-fieldset`), 3 People, 4 Meeting tools. Steps are coloured light, warning,
  success, violet in turn. Meeting tools are `.mh-tools` of `.mh-tool` cards (28 px `.mh-tool-mark` chip, name,
  checkbox); the other options stay `.mh-check`. Optional summary aside in `.mh-schedule-layout`.
- **Join** (`join.html`): `.mh-join-layout` with `.mh-join-side` (meeting summary `.mh-meeting-summary`, people to
  join as as `.mh-person` radio cards with `.mh-avatar`, Join button) and the dark `.mh-stage`, which shows
  `.mh-stage-empty` "Your meeting opens here" until the conference is embedded in it (`.mh-conference` inside the stage).

## Pages

| Page | Title / subtitle | SDK calls (names from the shared catalogue) | Must show |
|---|---|---|---|
| Home | Welcome / "Connect your Meet Hour developer account, then schedule your first meeting." | `account.getUserDetails`, `account.getDashboard` | Connection status, stats (upcoming meetings, contacts, recordings), next steps; "Next: schedule a meeting" button. |
| Settings | Settings / "Your Meet Hour developer credentials. They stay on this server." | `login`, `refreshToken` | Client ID, client secret, username, password, API key (for the conference script); Save & connect; Disconnect. Read defaults from `.env`. |
| Meetings | Meetings / "Upcoming, past, missed and archived meetings." | `meetings.upcomingMeetings`, `completedMeetings`, `missedMeetings`, `archivedMeetings`, `viewMeeting`, `deleteMeeting`, `archiveMeeting`, `deleteOccurrence`, `updateOccurrence`, `cancelMeeting` (invitees only) | Tabs per list; meetings rows (when, topic, duration, Organizer / Invited and recurring badges, actions: Join, View, Edit, Archive, Delete for meetings you organize; **Decline** for meetings you were invited to). `cancelMeeting` is the invitee's decline: the API answers 403 when the organizer calls it, so never offer it on your own meetings. Organizers remove a meeting with Archive or Delete. Pagination. View opens the meeting details (`.mh-kv`, including Whiteboard, LivePad, Presentation mode, Share audio and Share video from `meeting.settings`), occurrences for recurring meetings with "Edit this occurrence" / "Delete this occurrence". |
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
`/api` is that backend; any backend with the same two routes works.

| Route | Body | Answer | Used by |
|---|---|---|---|
| `POST {BACKEND}/token` | `{}` | `{"access_token": "...", "expires_in": 604800}` | Flutter (mobile and web), React Native, native Android (Java SDK) and native iOS (Swift SDK `MeetHourAPI`): they call the API with the access token |
| `POST {BACKEND}/jwt` | `{"meeting_id": "MHR...", "contact_id": 12}` (`contact_id` optional) | `{"jwt": "...", "pcode": "..."}` | Joining a meeting with a role: native Android and iOS (the conference SDK takes the JWT); the others can also use `meetings.generateJwt` |
| `GET {BACKEND}/webhooks/events` (optional) | — | `{"events": [{"type", "id", "receivedAt", "verified", "signature": "valid" \| "invalid" \| "missing", "payload"}]}`, newest first, up to 50 | Webhooks screen of the mobile and SPA examples. The backend receives the webhooks at `{origin}/webhooks/meethour` and checks the signature |

Errors: an HTTP status of 400 or more with `{"message": "..."}`; the apps show the message.

The access token from `/token` can do anything the account can. That's fine on a developer's machine. In
production, put your own user sign-in in front of these routes, and prefer `/jwt` (one meeting) or a backend that
calls the API itself over handing out the access token.
