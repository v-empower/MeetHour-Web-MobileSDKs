"""Page tests shared by the Python examples (copied into each example by Web/Python/sync-common.sh).

Each example's conftest.py provides ``app``: an object with ``get(path)`` and ``post(path, data, files=None)``
that return ``(status, text, headers)`` and follow redirects. The SDK is replaced by tests/fake_sdk.py, so no
request leaves the machine; the tests check what each page shows and which SDK method each form calls.
"""

from __future__ import annotations

import re

import pytest
from pymeethour import MeetHourApiError

from fake_sdk import FakeClient, calls_to

PAGES = ["/", "/settings", "/meetings", "/schedule", "/join", "/contacts", "/hosts", "/recordings", "/transcriptions",
         "/analytics", "/webinars", "/subscription", "/notifications", "/webhooks", "/explorer"]
W = "MH-WEB-1"


@pytest.fixture(autouse=True)
def fake_sdk(monkeypatch):
    import meethour_example.sdk

    FakeClient.reset()
    monkeypatch.setattr(meethour_example.sdk, "MeetHourClient", FakeClient)
    FakeClient.responses.update({
        "auth.login": {"access_token": "tok", "refresh_token": "ref"},
        "account.get_user_details_from_token": {"success": {"id": 1, "email": "host@example.test", "name": "Host"}},
        "webinars.list_webinars": {"success": True, "schedules": [{"meeting_id": W, "title": "Launch"}]},
        "webinars.view_webinar": {"success": True, "title": "Launch", "meeting_id": W},
        "webinars.view_registration": {"success": True, "registration": {
            "mode": "page", "open": True, "capacity": 100, "fields": {"phone": "required"},
            "questions": [{"label": "Company size", "type": "select", "required": True, "options": ["1-10", "11+"]}],
            "highlights": ["Live demo"], "show_seats_left": True, "price": {"amount": 1999, "currency": "usd"},
            "reminders": [1440, 15], "banner_url": "https://cdn.example.test/banner.png"}},
        "webinars.list_registrants": {"success": True, "registrants": [{"id": 7, "first_name": "Ada", "last_name": "L", "email": "ada@example.test", "status": "registered"}]},
        "webinars.view_registrant": {"success": True, "registrant": {"id": 7, "first_name": "Ada", "email": "ada@example.test", "join_url": "https://meethour.io/MH-WEB-1?jwt=x"}},
        "webinars.list_webinar_payments": {"success": True, "payments": [{"id": 1, "name": "Ada", "email": "ada@example.test", "amount": 1999, "currency": "usd", "gateway": "stripe", "status": "paid", "paid_at": "2026-12-23 10:00:00"}]},
        "webinars.list_participants": {"success": True, "participants": [{"id": "p1", "name": "Grace", "email": "grace@example.test", "role": "panelist", "initialDestination": "backstage", "joinUrl": "https://meethour.io/x"}]},
        "webinars.import_registrants": {"success": True, "added": 2, "already": 1, "skipped": 0, "errors": []},
        "webinars.export_registrants": "email,first_name\nada@example.test,Ada\n",
        "contacts.list_groups": {"success": True, "groups": [{"id": 3, "name": "Team"}]},
    })
    yield FakeClient


def token(text):
    match = re.search(r'name="(csrf_token|csrfmiddlewaretoken)" value="([^"]+)"', text)
    return {match.group(1): match.group(2)} if match else {}


def post(app, path, data, files=None):
    status, text, _ = app.get(path)
    fields = list(data.items()) if isinstance(data, dict) else list(data)
    return app.post(path, fields + list(token(text).items()), files)


def connect(app):
    status, text, _ = post(app, "/settings", {"action": "connect", "client_id": "id", "client_secret": "secret", "username": "host@example.test", "password": "pw"})
    assert "Connected · host@example.test" in text


def danger(text):
    return re.findall(r'mh-alert-danger"[^>]*><strong>([^<]*)</strong>([^<]*)', text)


@pytest.mark.parametrize("path", PAGES)
def test_every_page_renders_without_credentials(app, path):
    status, text, _ = app.get(path)
    assert status == 200 and 'class="mh-sidebar"' in text and "Traceback" not in text


def test_wrong_password_shows_the_api_message(app, fake_sdk):
    fake_sdk.responses["auth.login"] = MeetHourApiError(200, "The user credentials were incorrect.")
    _, text, _ = post(app, "/settings", {"action": "connect", "client_id": "id", "client_secret": "s", "username": "a@b.test", "password": "bad"})
    assert "Could not connect" in text and "The user credentials were incorrect." in text and "bad" not in re.sub(r"<[^>]+>", "", text).split()


def test_meetings_offer_decline_only_on_invitations(app, fake_sdk):
    fake_sdk.responses["meetings.upcoming_meetings"] = {"success": True, "total_pages": 1, "meetings": [
        {"id": 1, "meeting_id": "MINE1", "topic": "Mine", "user_id": 1, "start_time": "2027-01-05 10:00:00", "timezone": "UTC"},
        {"id": 2, "meeting_id": "INVITED1", "topic": "Invited", "user_id": 2, "start_time": "2027-01-06 10:00:00", "timezone": "UTC"}]}
    connect(app)
    _, text, _ = app.get("/meetings")
    rows = text.split('class="mh-meeting-row"')[1:]
    mine = next(r for r in rows if "MINE1" in r)
    invited = next(r for r in rows if "INVITED1" in r)
    assert "Archive" in mine and "Delete" in mine and "Decline" not in mine and "Organizer" in mine
    assert "Decline" in invited and "Archive" not in invited and "Invited" in invited
    assert ">Join</a>" in mine and ">Join</a>" in invited


def test_when_column_is_in_the_meetings_time_zone():
    from datetime import datetime, timezone

    from meethour_example.pages import _length, _when

    now = datetime(2026, 12, 23, 6, 0, tzinfo=timezone.utc)  # 11:30 in Kolkata
    # start_time is UTC: 13:00 UTC is 6:30 PM in Asia/Kolkata, the same day there.
    assert _when({"start_time": "2026-12-23 13:00:00", "timezone": "Asia/Kolkata"}, now) == ("Today", "6:30 PM")
    # 20:00 UTC on the 23rd is already the 24th in Kolkata.
    assert _when({"start_time": "2026-12-23 20:00:00", "timezone": "Asia/Kolkata"}, now) == ("Tomorrow", "1:30 AM")
    assert _when({"start_time": "2026-12-29 10:30:00", "timezone": "UTC"}, now) == ("Tue, 29 Dec", "10:30 AM")
    assert _when({"start_time": "2027-01-05 10:00:00", "timezone": "UTC"}, now) == ("Tue, 5 Jan 2027", "10:00 AM")
    assert _length("1:30") == "1 h 30 min" and _length("0:30") == "30 min" and _length(60) == "1 h" and _length("") == ""


@pytest.mark.parametrize("tab,expected,method", [
    ("overview", ["Get role links", "Delete webinar"], "webinars.view_webinar"),
    ("registration", ['value="page" selected', 'value="100"', "Company size", 'value="19.99"', 'value="1440" checked', "banner.png", "Save registration"], "webinars.view_registration"),
    ("registrants", ["ada@example.test", "Export CSV", "Delete selected", "Import registrants", ">Team<"], "webinars.list_registrants"),
    ("payments", ["19.99 USD", "stripe"], "webinars.list_webinar_payments"),
    ("people", ["Grace", 'value="backstage" selected', "Add person"], "webinars.list_participants"),
])
def test_webinar_tabs_render(app, fake_sdk, tab, expected, method):
    connect(app)
    status, text, _ = app.get("/webinars?webinar={}&tab={}".format(W, tab))
    assert status == 200 and not danger(text)
    assert 'class="mh-tabs"' in text and ">Overview<" in text and ">People<" in text
    for needle in expected:
        assert needle in text, needle
    assert calls_to(method)[-1]["room"] == W


def test_registrant_detail_shows_join_link(app, fake_sdk):
    connect(app)
    _, text, _ = app.get("/webinars?webinar={}&tab=registrants&registrant=7".format(W))
    assert "https://meethour.io/MH-WEB-1?jwt=x" in text
    assert calls_to("webinars.view_registrant")[-1] == {"room": W, "registrant_id": 7}


def test_people_tab_shows_a_notice_when_the_api_lacks_participants(app, fake_sdk):
    fake_sdk.responses["webinars.list_participants"] = MeetHourApiError(404, "Not Found")
    connect(app)
    _, text, _ = app.get("/webinars?webinar={}&tab=people".format(W))
    assert "mh-alert mh-alert-info" in text and "Not available on this server yet" in text and not danger(text)


def test_schedule_webinar_sends_registration_and_notify(app, fake_sdk):
    fake_sdk.responses["webinars.schedule_webinar"] = {"success": True, "meeting_id": "MH-NEW"}
    connect(app)
    post(app, "/webinars", [("action", "schedule"), ("title", "Launch"), ("start", "2027-01-10T15:00"), ("end", "2027-01-10T16:00"), ("timezone", "UTC"),
                            ("registration_mode", "page"), ("registration_capacity", "50"), ("notify", "1"), ("people_email", "p@example.test"), ("people_role", "panelist")])
    sent = calls_to("webinars.schedule_webinar")[-1]
    assert sent["registration"] == {"mode": "page", "capacity": 50, "external_url": None}
    assert sent["notify"] == 1 and sent["startAt"] == "2027-01-10T15:00:00Z" and sent["people"] == [{"email": "p@example.test", "role": "panelist"}]


def test_save_registration_sends_settings_and_banner(app, fake_sdk):
    connect(app)
    url = "/webinars?webinar={}&tab=registration".format(W)
    _, text, _ = post(app, url, [("webinar", W), ("action", "save_registration"), ("mode", "page"), ("open", "1"), ("capacity", "80"), ("timezone", "UTC"),
                                 ("field_phone", "required"), ("field_org", "optional"), ("field_job_title", "off"), ("field_country", "off"),
                                 ("q0_label", "Team size"), ("q0_type", "select"), ("q0_options", "1-10, 11+"), ("q0_required", "1"),
                                 ("highlights", "Demo\nQ&A"), ("show_host", "1"), ("price_amount", "25"), ("price_currency", "EUR"), ("reminders", "60"), ("reminders", "15")],
                      files={"banner": ("banner.png", b"\x89PNG fake", "image/png")})
    assert "Registration saved" in text
    sent = calls_to("webinars.update_registration")[-1]
    assert sent["room"] == W and sent["mode"] == "page" and sent["capacity"] == 80 and sent["open"] is True
    assert sent["fields"] == {"phone": "required", "org": "optional", "job_title": "off", "country": "off"}
    assert sent["questions"] == [{"label": "Team size", "type": "select", "required": True, "options": ["1-10", "11+"]}]
    assert sent["highlights"] == ["Demo", "Q&A"] and sent["show_host"] is True and sent["show_speakers"] is False
    assert sent["price"] == {"amount": 25.0, "currency": "eur"} and sent["reminders"] == [60, 15]
    assert sent["banner"] == ("banner.png", b"\x89PNG fake", "image/png")


@pytest.mark.parametrize("data,method,expected", [
    ([("action", "add_registrant"), ("first_name", "Ada"), ("email", "ada@example.test")], "webinars.create_registrant", {"email": "ada@example.test", "first_name": "Ada"}),
    ([("action", "resend"), ("registrant_id", "7")], "webinars.resend_registrant_email", {"registrant_id": 7}),
    ([("action", "delete_registrant"), ("registrant_id", "7")], "webinars.delete_registrants", {"registrant_id": 7}),
    ([("action", "bulk_delete"), ("registrant_ids", "7"), ("registrant_ids", "8")], "webinars.delete_registrants", {"registrant_ids": [7, 8]}),
    ([("action", "import"), ("paste", "email,first_name,last_name\nb@example.test,Bo,K\n")], "webinars.import_registrants", {"registrants": [{"email": "b@example.test", "first_name": "Bo", "last_name": "K"}]}),
    ([("action", "import"), ("contact_group_id", "3")], "webinars.import_registrants", {"contact_group_id": 3}),
    ([("action", "add_participant"), ("name", "Grace"), ("email", "g@example.test"), ("role", "presenter"), ("initial_destination", "backstage"), ("notify", "1")], "webinars.add_participant", {"name": "Grace", "role": "presenter", "initial_destination": "backstage", "notify": 1}),
    ([("action", "update_participant"), ("participant_id", "p1"), ("role", "moderator"), ("initial_destination", "main")], "webinars.update_participant", {"participant_id": "p1", "role": "moderator", "initial_destination": "main", "notify": 0}),
    ([("action", "remove_participant"), ("participant_id", "p1"), ("notify", "1")], "webinars.remove_participant", {"participant_id": "p1", "notify": 1}),
])
def test_webinar_forms_call_the_right_sdk_method(app, fake_sdk, data, method, expected):
    connect(app)
    status, text, _ = post(app, "/webinars?webinar={}&tab=registrants".format(W), [("webinar", W)] + data)
    assert status == 200 and not danger(text)
    sent = calls_to(method)[-1]
    assert sent["room"] == W
    for key, value in expected.items():
        assert sent[key] == value, key


def test_import_summary_is_shown(app, fake_sdk):
    connect(app)
    _, text, _ = post(app, "/webinars?webinar={}&tab=registrants".format(W), [("webinar", W), ("action", "import"), ("contact_group_id", "3")])
    assert "Added 2, already registered 1, skipped 0." in text


def test_export_downloads_a_csv_file(app, fake_sdk):
    connect(app)
    status, text, headers = post(app, "/webinars?webinar={}&tab=registrants".format(W), [("webinar", W), ("action", "export")])
    disposition = {k.lower(): v for k, v in headers.items()}.get("content-disposition", "")
    assert status == 200 and 'filename="registrants-{}.csv"'.format(W) in disposition and "attachment" in disposition
    assert text == "email,first_name\nada@example.test,Ada\n"


def test_home_shows_the_next_meeting_and_join_shows_the_stage(app, fake_sdk):
    fake_sdk.responses["meetings.upcoming_meetings"] = {"success": True, "total_pages": 1, "total_records": 1, "meetings": [
        {"id": 1, "meeting_id": "NEXT1", "topic": "Weekly product sync", "user_id": 1, "start_time": "2027-01-05 13:00:00", "timezone": "Asia/Kolkata", "duration": "1:30", "passcode": "123456"}]}
    fake_sdk.responses["meetings.view_meeting"] = {"success": True, "meeting": {"meeting_id": "NEXT1", "topic": "Weekly product sync", "start_time": "2027-01-05 13:00:00", "timezone": "Asia/Kolkata", "duration": "1:30"}}
    connect(app)
    _, text, _ = app.get("/")
    assert 'class="mh-next-meeting"' in text and "Weekly product sync" in text and "6:30 PM · 1 h 30 min" in text
    assert "/join?meeting_id=NEXT1&amp;pcode=123456" in text
    _, text, _ = app.get("/join?meeting_id=NEXT1")
    assert 'class="mh-stage"' in text and "Your meeting opens here" in text and 'class="mh-person"' in text
    assert "Weekly product sync" in text and 'id="conference"' not in text
