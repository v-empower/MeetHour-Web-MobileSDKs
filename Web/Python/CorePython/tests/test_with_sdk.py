"""Pages driven through the real pymeethour client, with only the HTTP layer stubbed (no network).

Checks what the SDK actually sends for the webinar features: the multipart banner upload, the CSV export
returned as text, and a 404 from the participants API.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
import requests
from pymeethour import MeetHourClient

W = "MH-WEB-1"
SENT: list[dict] = []


def _response(status: int, body, content_type: str = "application/json") -> requests.Response:
    r = requests.Response()
    r.status_code = status
    r._content = body if isinstance(body, bytes) else json.dumps(body).encode()
    r.headers["Content-Type"] = content_type
    r.reason = "OK" if status < 400 else "Not Found"
    return r


def _api(self, method, url, **kwargs):
    files = {}
    for name, part in kwargs.get("files") or []:
        filename, content, content_type = part
        files[name] = (filename, content.read() if hasattr(content, "read") else content, content_type)
    SENT.append({"url": url, "json": kwargs.get("json"), "data": dict(kwargs.get("data") or []), "files": files})
    path = url.split("://", 1)[-1].split("/", 1)[-1]
    if path.endswith("oauth/token"):
        return _response(200, {"access_token": "tok", "refresh_token": "ref"})
    if path.endswith("userdetails"):
        return _response(200, {"success": {"id": 1, "email": "host@example.test"}})
    if path.endswith("webinar/registrants/export"):
        return _response(200, b"email,first_name\nada@example.test,Ada\n", "text/csv; charset=UTF-8")
    if path.endswith("webinar/participants/list"):
        return _response(404, {"message": "Not Found"})
    if path.endswith("webinar/list"):
        return _response(200, {"success": True, "schedules": [{"meeting_id": W, "title": "Launch"}]})
    return _response(200, {"success": True, "message": "OK"})


@pytest.fixture(autouse=True)
def stub_http(monkeypatch):
    SENT.clear()
    monkeypatch.setattr(requests.Session, "request", _api)


def _token(text):
    m = re.search(r'name="(csrf_token|csrfmiddlewaretoken)" value="([^"]+)"', text)
    return [(m.group(1), m.group(2))] if m else []


def _post(app, path, fields, files=None):
    _, text, _ = app.get(path)
    return app.post(path, list(fields) + _token(text), files)


def _connect(app):
    _, text, _ = _post(app, "/settings", [("action", "connect"), ("client_id", "id"), ("client_secret", "secret"), ("username", "host@example.test"), ("password", "pw")])
    assert "Connected as" in text


def test_every_sdk_method_the_pages_call_exists():
    import meethour_example.pages as pages

    source = Path(pages.__file__).read_text()
    used = sorted(set(re.findall(r'\.call\(\s*"([a-z_]+\.[a-z_0-9]+)"', source)))
    client = MeetHourClient()
    missing = [m for m in used if not callable(getattr(getattr(client, m.split(".")[0], None), m.split(".")[1], None))]
    assert used and not missing, missing


def test_banner_is_uploaded_as_multipart_with_the_browser_file_name_and_type(app):
    _connect(app)
    url = "/webinars?webinar={}&tab=registration".format(W)
    _, text, _ = _post(app, url, [("webinar", W), ("action", "save_registration"), ("mode", "page"), ("capacity", "80"), ("timezone", "UTC"),
                                  ("field_phone", "required"), ("q0_label", "Team size"), ("q0_type", "text"), ("price_amount", "25"), ("price_currency", "EUR"), ("reminders", "60")],
                       files={"banner": ("hero.png", b"\x89PNG fake", "image/png")})
    assert "Registration saved" in text
    sent = [s for s in SENT if s["url"].endswith("webinar/registration/update")][-1]
    assert sent["files"]["banner"] == ("hero.png", b"\x89PNG fake", "image/png")
    assert sent["json"] is None
    assert sent["data"]["room"] == W and sent["data"]["mode"] == "page" and sent["data"]["capacity"] == "80"
    assert sent["data"]["fields[phone]"] == "required" and sent["data"]["questions[0][label]"] == "Team size"
    assert sent["data"]["price[amount]"] == "25.0" and sent["data"]["price[currency]"] == "eur" and sent["data"]["reminders[0]"] == "60"


def test_registration_without_a_banner_is_sent_as_json(app):
    _connect(app)
    _post(app, "/webinars?webinar={}&tab=registration".format(W), [("webinar", W), ("action", "save_registration"), ("mode", "none"), ("free", "1")])
    sent = [s for s in SENT if s["url"].endswith("webinar/registration/update")][-1]
    assert sent["files"] == {} and sent["json"]["mode"] == "none" and sent["json"]["price"] is None


def test_export_is_a_csv_download(app):
    _connect(app)
    status, text, headers = _post(app, "/webinars?webinar={}&tab=registrants".format(W), [("webinar", W), ("action", "export")])
    headers = {k.lower(): v for k, v in headers.items()}
    assert status == 200 and headers["content-type"].startswith("text/csv")
    assert 'attachment; filename="registrants-{}.csv"'.format(W) == headers["content-disposition"]
    assert text == "email,first_name\nada@example.test,Ada\n"


def test_participants_404_shows_the_info_notice(app):
    _connect(app)
    _, text, _ = app.get("/webinars?webinar={}&tab=people".format(W))
    assert "mh-alert mh-alert-info" in text and "Not available on this server yet" in text
    assert "mh-alert-danger" not in text


def test_participant_change_is_sent_to_the_update_endpoint(app):
    _connect(app)
    _post(app, "/webinars?webinar={}&tab=people".format(W), [("webinar", W), ("action", "update_participant"), ("participant_id", "12"), ("role", "presenter"), ("initial_destination", "backstage")])
    sent = [s for s in SENT if s["url"].endswith("webinar/participants/update")][-1]
    assert sent["json"] == {"room": W, "participant_id": 12, "role": "presenter", "initial_destination": "backstage", "notify": 0}
