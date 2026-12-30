# Meet Hour Django example

![Meet Hour](https://raw.githubusercontent.com/v-empower/MeetHour-Python-SDK/master/logo.png)

A small Django app that shows every public Meet Hour API through the Python SDK
([pymeethour](https://pypi.org/project/pymeethour/), `MeetHourClient`): schedule, join, contacts, hosts, recordings,
transcriptions, analytics, webinars, subscription, notifications, webhooks and an API explorer. It uses the same UI as
every other Meet Hour web example (`Web/_shared`), with no CSS framework.

## Requirements

- Python **3.11** (oldest supported, the SDK's minimum) to **3.15** (newest, tested).
- Django 6.1 on Python 3.12+; Django 5.2 LTS on Python 3.11 (pip picks it automatically). No database.
- A Meet Hour Developer plan account ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

## Setup

```bash
cd Web/Python/Django
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # then fill it in
python manage.py runserver 8000
```

Open http://127.0.0.1:8000. Without credentials every page still opens and says it is not connected; connect on
**Settings** (or fill `.env`). On Windows use `.venv\Scripts\activate`.

`pymeethour` 1.1 (full v1.2 API) is installed from the SDK's `master` branch until it is published on PyPI; after the
release `requirements.txt` switches to `pymeethour>=1.1,<2`.

## Configuration (`.env`)

| Variable | Required | What it is |
|---|---|---|
| `MEETHOUR_CLIENT_ID` | yes* | Developer client ID ([portal → Developers](https://portal.meethour.io/customer/developers)) |
| `MEETHOUR_CLIENT_SECRET` | yes* | Developer client secret |
| `MEETHOUR_USERNAME` | yes* | Your Meet Hour account email |
| `MEETHOUR_PASSWORD` | yes* | Your Meet Hour password |
| `MEETHOUR_API_KEY` | for Join | API key for the conference script |
| `MEETHOUR_BASE_URL` | no | API host, default `https://api.meethour.io` |
| `MEETHOUR_WEBHOOK_SECRET` | for Webhooks | Signing secret from [Webhook settings](https://portal.meethour.io/customer/webhooksettings) |
| `MEETHOUR_CONFERENCE_DOMAIN` | no | Conference domain, default `meethour.io` |
| `MEETHOUR_API_RELEASE` | no | Conference script version, default `v2.4.6` |
| `DJANGO_SECRET_KEY` | in production | Random per start when unset |
| `DJANGO_DEBUG` | no | `1` (default) or `0` |
| `DJANGO_ALLOWED_HOSTS` | no | Default `localhost,127.0.0.1,[::1]` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | behind a tunnel | e.g. `https://your-tunnel.example` |

\* Or type them on the Settings page. They are kept in the server's memory only and never sent back to the browser.

## Pages

| Page | What it shows | SDK calls |
|---|---|---|
| Home | Connection status, stats, next steps | `account.get_user_details`, `account.get_dashboard` |
| Settings | Client ID / secret, username / password, API key; Save & connect, Refresh token, Disconnect | `auth.login`, `auth.refresh_token` |
| Meetings | Upcoming / Completed / Missed / Archived tabs, pagination, View, Join; Edit, Archive, Delete on your own meetings and Decline on invitations; meeting details with tools (Whiteboard, LivePad, Presentation mode, Share audio, Share video) and occurrences | `meetings.upcoming_meetings`, `completed_meetings`, `missed_meetings`, `archived_meetings`, `view_meeting`, `delete_meeting`, `archive_meeting`, `cancel_meeting` (invitee decline only), `update_occurrence`, `delete_occurrence` |
| Schedule | Full form (people, recurrence, options, meeting tools), success card, edit with `?meeting_id=` | `utility.get_timezones`, `contacts.list_contacts`, `meetings.schedule_meeting`, `meetings.edit_meeting` |
| Join | Join as Moderator (JWT), Participant (contact JWT) or Guest; conference embedded with the JS SDK | `meetings.view_meeting`, `meetings.generate_jwt` |
| Contacts | Contacts / Groups tabs, search, add / edit in a dialog, bulk add to group, group members, CSV import | `contacts.list_contacts`, `search_contacts`, `add_contact`, `edit_contact`, `delete_contact`, `list_groups`, `add_group`, `edit_group`, `delete_group`, `list_group_contacts`, `add_contacts_to_group`, `remove_contacts_from_group`, `import_group_contacts` |
| Hosts | Hosts table, add from contacts, permissions checklist | `hosts.list_hosts`, `add_host`, `edit_host`, `delete_host`, `list_host_permissions`, `get_host_permissions`, `save_host_permissions` |
| Recordings | Table, play in `<video>`, download, delete, default storage | `recordings.list_recordings`, `get_recording`, `delete_recording`, `storage.save_default_storage` |
| Transcriptions | Quota, list, transcript viewer | `recordings.get_transcription_quota`, `list_transcriptions`, `view_transcription` |
| Analytics | Date range, stat tiles, per-meeting table and details, feedback | `analytics.usage_analytics`, `list_analytics`, `meeting_analytics`, `meeting_analytics_v13`, `meeting_feedback` |
| Webinars | List; schedule (audience, people, video, registration mode and capacity, Notify people); open a webinar for the **Overview** (details, role links), **Registration** (mode, capacity, closing time, fields, custom questions, highlights, price, reminders, banner upload), **Registrants** (view with join link, resend e-mail, delete, bulk delete, add, import from CSV / paste / contact group, Export CSV download), **Payments** and **People** (add, change role or destination, remove) tabs; a plan warning when the plan has no webinars | `webinars.list_webinars`, `schedule_webinar`, `view_webinar`, `delete_webinar`, `webinar_token`, `view_registration`, `update_registration`, `create_registrant`, `list_registrants`, `view_registrant`, `resend_registrant_email`, `delete_registrants`, `import_registrants`, `export_registrants`, `list_webinar_payments`, `list_participants`, `add_participant`, `update_participant`, `remove_participant` |
| Subscription | Plan card, features, licences; pause, resume, cancel, refund preview, switch (each asks first) | `subscriptions.my_subscription`, `list_user_subscriptions`, `refund_preview`, `update_licence_quantity`, `pause_subscription`, `resume_subscription`, `cancel_subscription`, `cancel_scheduled_change`, `switch_subscription`, `account.get_current_subscription_features` |
| Notifications | List with unread badges, mark read, settings | `notifications.notification_centre`, `mark_notifications_read`, `save_notification_settings` |
| Webhooks | Receiver URL, last 50 events with signature result, signed test event | `pymeethour.verify_signature`, `pymeethour.parse_event` |
| API Explorer | Any of the SDK's endpoints by name, JSON body prefilled with required fields, raw response | `client.call(name, body)` over `pymeethour.ENDPOINTS` |

Every page ends with an **API calls on this page** panel listing the SDK calls it made and the last raw request and response (secrets masked).

The People tab needs a Meet Hour server with the webinar participants API; an older server answers 404 and the tab
says it is not available yet.

## Tests

```bash
pip install -r requirements-dev.txt
python -m pytest tests
```

`tests/test_pages.py` replaces `MeetHourClient` with a recorder (`tests/fake_sdk.py`) and checks that every page renders
and that each form calls the right SDK method with the right fields. `tests/test_with_sdk.py` runs pages through the real
`MeetHourClient` with only HTTP stubbed (multipart banner upload, CSV export, participants 404). No request leaves the machine.

## How it is built

- `meethour/core/views.py` turns Django requests into the core's requests; `meethour/config/urls.py` maps one URL
  per page. Django's CSRF middleware protects every form.
- `meethour_example/` is the framework-neutral core shared by the Python examples (Flask, Django, FastAPI): one
  function per page in `pages.py`, the SDK wrapper in `sdk.py`, server-side session state in `state.py`.
- `meethour/templates/` are Jinja2 templates (Django's built-in Jinja2 backend) built from `Web/_shared/layout.html`;
  `meethour/static/` holds the UI kit
  (`meethour-ui.css`, `meethour-ui.js`) and `example.js`.
- These and the files in `tests/` except `conftest.py` are copies: edit `Web/Python/_common` and run `Web/Python/sync-common.sh`; the UI kit is copied by
  `Web/_shared/sync.sh`.
- The browser only gets a random session cookie. Credentials and tokens stay in the server process, so restarting
  it disconnects.
- Webhooks: Meet Hour posts to `/webhooks/meethour`; the signature in `X-Signature` is checked over the raw body
  with `verify_signature`, then `parse_event` decodes it. To receive real events on your machine, expose the port
  with a tunnel and paste the public URL in the portal.

## Screenshots

Connected to an account with sample data:

| Home | Meetings |
|---|---|
| ![Home](screenshots/home.png) | ![Meetings](screenshots/meetings.png) |
| **Schedule** | **Join** |
| ![Schedule](screenshots/schedule.png) | ![Join](screenshots/join.png) |

## Links

- API documentation: https://docs.v-empower.com/docs/MeetHour-API/
- Python SDK: https://github.com/v-empower/MeetHour-Python-SDK
- Webhooks: https://docs.v-empower.com/docs/MeetHour-API/l1w139chzqcpp-meethour-webhooks

