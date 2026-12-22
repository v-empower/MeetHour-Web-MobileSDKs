"""Every page of the example (see ``Web/_shared/PAGES.md``). Each handler takes a :class:`Page` and returns a response.

Read a handler top to bottom to see which ``MeetHourClient`` methods a screen uses and which fields it sends.
"""

from __future__ import annotations

import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable
from urllib.parse import quote, urlencode

from pymeethour import ENDPOINTS, ENDPOINTS_BY_NAME, compute_signature, parse_event, verify_signature

from . import state as store
from .config import Config
from .sdk import Api, CallResult, redact
from .util import as_dict, deep_get, find_list, first, flag, pages, pretty, to_int
from .web import JsonResponse, Redirect, Render, Request, Response

# --------------------------------------------------------------------------------------------- shell and metadata

NAV: list[tuple[str, list[tuple[str, str, str]]]] = [
    ("Start", [("home", "Home", "/"), ("settings", "Settings", "/settings")]),
    ("Meetings", [("meetings", "Meetings", "/meetings"), ("schedule", "Schedule", "/schedule"), ("join", "Join", "/join")]),
    ("People", [("contacts", "Contacts", "/contacts"), ("hosts", "Hosts", "/hosts")]),
    ("Content", [("recordings", "Recordings", "/recordings"), ("transcriptions", "Transcriptions", "/transcriptions")]),
    ("Insights", [("analytics", "Analytics", "/analytics")]),
    ("Webinars", [("webinars", "Webinars", "/webinars")]),
    ("Account", [("subscription", "Subscription", "/subscription"), ("notifications", "Notifications", "/notifications")]),
    ("Developer", [("webhooks", "Webhooks", "/webhooks"), ("explorer", "API Explorer", "/explorer")]),
]

TITLES: dict[str, tuple[str, str]] = {
    "home": ("Welcome", "Connect your Meet Hour developer account, then schedule your first meeting."),
    "settings": ("Settings", "Your Meet Hour developer credentials. They stay on this server."),
    "meetings": ("Meetings", "Upcoming, past, missed and archived meetings."),
    "schedule": ("Schedule", "Create a meeting now, or schedule one for later."),
    "join": ("Join", "Choose a meeting and how you want to join."),
    "contacts": ("Contacts", "People you can invite to meetings."),
    "hosts": ("Hosts", "Licensed hosts on your subscription and what they may do."),
    "recordings": ("Recordings", "Cloud recordings of your meetings."),
    "transcriptions": ("Transcriptions", "Meeting transcripts and your transcription quota."),
    "analytics": ("Analytics", "How your meetings are used."),
    "webinars": ("Webinars", "Webinars with registration, panelists and an audience."),
    "subscription": ("Subscription", "Your plan, licences and billing."),
    "notifications": ("Notifications", "What Meet Hour has told you."),
    "webhooks": ("Webhooks", "Events Meet Hour sends to this example."),
    "explorer": ("API Explorer", "Call any endpoint and see the raw request and response."),
}

PORTAL = "https://portal.meethour.io"
WEBHOOK_PATH = "/webhooks/meethour"
WEBINAR_ROLES = ["moderator", "panelist", "presenter", "participant", "visitor"]
HOST_PERMISSIONS = [
    ("create_contact", "Create contacts"),
    ("get_own_contacts", "See own contacts"),
    ("get_all_contacts", "See all contacts"),
    ("get_own_recordings", "See own recordings"),
    ("get_all_recordings", "See all recordings"),
    ("get_own_analytics", "See own analytics"),
    ("get_all_analytics", "See all analytics"),
    ("get_own_invoice", "See own invoices"),
    ("get_all_invoices", "See all invoices"),
    ("ui_settings", "UI settings"),
    ("theme_settings", "Theme settings"),
    ("config_settings", "Config settings"),
    ("developer_settings", "Developer settings"),
]
STORAGES = ["Local", "Dropbox", "OneDrive", "Custom"]
# listRecordings answers one list per storage.
RECORDING_LISTS = [("meethour_recordings", "Meet Hour"), ("dropbox_recordings", "Dropbox"), ("onedrive_recordings", "OneDrive"), ("custom_recordings", "Custom")]
WEEKDAYS = [(1, "Sun"), (2, "Mon"), (3, "Tue"), (4, "Wed"), (5, "Thu"), (6, "Fri"), (7, "Sat")]
DURATIONS = [(15, "15 min"), (30, "30 min"), (45, "45 min"), (60, "1 h"), (90, "1 h 30 min"), (120, "2 h"), (180, "3 h"), (240, "4 h")]


class Page:
    """One request to one page: the SDK, the alerts to show and the shared template context."""

    def __init__(self, req: Request, config: Config, key: str) -> None:
        self.req = req
        self.config = config
        self.key = key
        self.api = Api(config, req.state)
        self.alerts: list[dict[str, str]] = list(req.state.pop("_flash", []))
        self.field_errors: dict[str, list[str]] = {}

    # -- SDK calls ------------------------------------------------------------------------------------------------

    @property
    def connected(self) -> bool:
        return self.api.connected

    def call(self, method: str, failure: str | None = None, quiet: bool = False, **fields: Any) -> CallResult:
        """Run ``client.<method>(**fields)``; on failure show the API's message (and field errors)."""
        result = self.api.call(method, **fields)
        if not result.ok and not quiet:
            if result.refused_by_plan:
                self.alert("warning", (failure or "Not available") + ": not on your plan", result.message)
            else:
                self.alert("danger", failure or "The request failed", result.message)
            self.field_errors.update(result.errors)
        return result

    # -- messages -------------------------------------------------------------------------------------------------

    def alert(self, kind: str, title: str, text: str = "") -> None:
        self.alerts.append({"kind": kind, "title": title, "text": text})

    def flash(self, kind: str, title: str, text: str = "") -> None:
        """An alert that survives the redirect after a POST."""
        self.req.state.setdefault("_flash", []).append({"kind": kind, "title": title, "text": text})

    def done(self, result: CallResult, success: str, failure: str, to: str) -> Redirect:
        if result.ok:
            message = result.data.get("message", "") if isinstance(result.data, dict) else ""
            self.flash("success", success, str(message or ""))
        else:
            details = [m for messages in result.errors.values() for m in messages]
            self.flash("danger", failure, " ".join([result.message, *details]).strip())
        return Redirect(to)

    # -- rendering ------------------------------------------------------------------------------------------------

    def render(self, template: str, **context: Any) -> Render:
        title, subtitle = TITLES[self.key]
        user = self.req.state.get("user_label") or (self.req.state.get("creds") or {}).get("username")
        exchanges = self.api.session.exchanges[-3:]
        base = {
            "stack": self.config.stack,
            "nav": NAV,
            "active": self.key,
            "title": title,
            "subtitle": subtitle,
            "connected": self.connected,
            "user_label": user or "your account",
            "alerts": self.alerts,
            "field_errors": self.field_errors,
            "api_calls": self.api.calls,
            "last_exchange": pretty(exchanges) if exchanges else "",
            "csrf_input": self.req.csrf_input,
            "portal": PORTAL,
            "query": self.req.query,
        }
        base.update(context)
        return Render(template, base)


# --------------------------------------------------------------------------------------------- helpers


def _ymd_to_dmy(value: str) -> str:
    try:
        return datetime.strptime(value, "%Y-%m-%d").strftime("%d-%m-%Y")
    except ValueError:
        return value


def _to_ymd(value: Any) -> str:
    text = str(value or "").strip()[:10]
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%m/%d/%Y"):
        try:
            return datetime.strptime(text, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return ""


def _to_hm(value: Any) -> str:
    text = str(value or "").strip()
    for fmt in ("%H:%M:%S", "%H:%M", "%I:%M %p", "%I:%M%p", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(text, fmt).strftime("%H:%M")
        except ValueError:
            continue
    return ""


def _split_time(value: str) -> tuple[str, str]:
    """``"14:30"`` -> ``("02:30", "PM")``, the shape scheduleMeeting expects."""
    parsed = datetime.strptime(value or "10:00", "%H:%M")
    return parsed.strftime("%I:%M"), parsed.strftime("%p")


def _join_link(config: Config, meeting_id: str, pcode: str = "") -> str:
    link = "https://{}/{}".format(config.conference_domain, quote(str(meeting_id)))
    return link + ("?pcode=" + quote(str(pcode)) if pcode else "")


def _start(item: dict[str, Any], tz_name: str | None = None) -> tuple[str, str]:
    """Meetings carry ``start_time`` and occurrences ``meeting_at``, both in UTC ("2026-12-28 10:00:00").
    Shown (and edited) in the meeting's own time zone."""
    stamp = str(first(item, "start_time", "meeting_at", default=""))
    try:
        parsed = datetime.strptime(stamp[:19], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        try:
            from zoneinfo import ZoneInfo

            parsed = parsed.astimezone(ZoneInfo(tz_name or str(first(item, "timezone", default="UTC")) or "UTC"))
        except Exception:  # unknown zone name: keep UTC
            pass
        return parsed.strftime("%Y-%m-%d"), parsed.strftime("%H:%M")
    except ValueError:
        return _to_ymd(first(item, "meeting_date", "date")), _to_hm(first(item, "meeting_time", "time"))


def _pretty_start(day: str, hm: str) -> str:
    try:
        return datetime.strptime(day + " " + (hm or "00:00"), "%Y-%m-%d %H:%M").strftime("%d %b %Y, %I:%M %p")
    except ValueError:
        return " ".join(v for v in (day, hm) if v)


def _meeting_row(item: dict[str, Any], config: Config, me: Any = None) -> dict[str, Any]:
    meeting_id = str(first(item, "meeting_id", "meetingId"))
    pcode = str(first(item, "passcode", "pcode", "meeting_password"))
    day, hm = _start(item)
    owner = first(item, "user_id", default=None)
    duration = first(item, "duration", default="")
    if isinstance(duration, str) and ":" in duration:
        hours, _, minutes = duration.partition(":")
        duration = "{} h {} min".format(to_int(hours), to_int(minutes)).replace(" 0 min", "").replace("0 h ", "")
    recurring = to_int(first(item, "is_recurring", default=0)) == 1
    return {
        "id": first(item, "id", "meeting_occurrence_id"),
        "meeting_id": meeting_id,
        "occurrence_id": first(item, "occurrence_id", "meeting_occurrence_id"),
        "topic": first(item, "topic", "meeting_name", "title", default="(untitled)"),
        "date": day,
        "time": hm,
        "starts": _pretty_start(day, hm),
        "timezone": first(item, "timezone", "time_zone"),
        "duration": duration,
        "recurring": recurring,
        "recurring_type": str(first(item, "recurrence_type", "recurring_type", default="")).capitalize(),
        # Your own meetings can be archived or deleted; meetings you were invited to can only be declined.
        "mine": me is None or owner is None or str(owner) == str(me),
        "pcode": pcode,
        "join_url": first(item, "joinURL", "join_url", "meeting_link", default=_join_link(config, meeting_id, pcode)),
    }


def _contact_name(item: dict[str, Any]) -> str:
    name = " ".join(str(first(item, k)) for k in ("first_name", "firstname") if first(item, k))
    name += " " + " ".join(str(first(item, k)) for k in ("last_name", "lastname") if first(item, k))
    return name.strip() or str(first(item, "name", "email", default="(no name)"))


def _contacts(page: Page, limit: int = 100) -> list[dict[str, Any]]:
    result = page.call("contacts.list_contacts", "Contacts could not be loaded", limit=limit, page=1)
    rows = find_list(result.data, "contacts", "data")
    return [{"id": first(c, "id", "contact_id"), "name": _contact_name(c), "email": first(c, "email")} for c in rows]


def _timezones(page: Page) -> list[dict[str, str]]:
    result = page.call("utility.get_timezones", quiet=True)
    zones = []
    for item in find_list(result.data, "timezones", "timezone", "data"):
        value = str(first(item, "value", "timezone", "tz", "name"))
        if value:
            zones.append({"value": value, "label": str(first(item, "name", "label", "text", "value", default=value))})
    return zones or [{"value": "UTC", "label": "UTC"}]


def _remember_me(page: Page) -> dict[str, Any]:
    """The signed-in user (GET userdetails), kept in the session: its id tells your meetings from invitations."""
    result = page.call("account.get_user_details_from_token", quiet=True)
    me = result.data.get("success") if result.ok and isinstance(result.data, dict) else None
    if isinstance(me, dict):
        page.req.state["me"] = {k: me.get(k) for k in ("id", "name", "email", "timezone", "email_notification", "sms_notification", "push_notification", "participant_notify_email")}
        page.req.state["user_label"] = me.get("email") or page.req.state.get("user_label")
    return page.req.state.get("me") or {}


def _not_connected(page: Page, template: str, **context: Any) -> Render:
    return page.render(template, not_connected=True, **context)


# --------------------------------------------------------------------------------------------- Start


def home(page: Page) -> Response:
    if not page.connected:
        return page.render("home.html", not_connected=True, has_env=page.config.has_credentials, stats=None)
    user = page.call("account.get_user_details", "Your account details could not be loaded")
    dash = page.call("account.get_dashboard", "The dashboard could not be loaded")

    def count(*keys: str) -> Any:
        value = deep_get(dash.data, *keys)
        return len(value) if isinstance(value, list) else (value if value is not None else "–")

    stats = {
        "upcoming": count("upcoming_meetings_count", "total_upcoming_meetings", "upcoming_meetings", "upcoming"),
        "contacts": count("total_user_contacts", "total_contacts", "contacts_count"),
        "recordings": count("total_user_recordings", "total_recordings", "recordings_count"),
    }
    me = page.req.state.get("me") or {}
    profile = {
        "name": deep_get(user.data, "name", "first_name", default=me.get("name", "")),
        "email": deep_get(user.data, "email", default=me.get("email") or page.req.state.get("user_label", "")),
        "plan": deep_get(user.data, "plan_name", "subscription_name", "package_name", default=""),
    }
    return page.render("home.html", stats=stats, profile=profile)


def settings(page: Page) -> Response:
    req, cfg = page.req, page.config
    creds = dict(req.state.get("creds") or {})
    if req.is_post:
        action = req.form.get("action")
        if action == "disconnect":
            for key in ("creds", "access_token", "refresh_token", "user_label"):
                req.state.pop(key, None)
            page.flash("success", "Disconnected", "Tokens and saved credentials were removed from this server.")
            return Redirect("/settings")
        if action == "refresh":
            result = page.call("auth.refresh_token", "The token could not be refreshed")
            if result.ok:
                req.state["access_token"] = result.data.get("access_token") or req.state.get("access_token")
                if result.data.get("refresh_token"):
                    req.state["refresh_token"] = result.data["refresh_token"]
                page.flash("success", "Token refreshed")
                return Redirect("/settings")
        if action == "connect":
            # Empty secret fields keep what this server already has (from an earlier save or from .env).
            for name, env_value in (
                ("client_id", cfg.client_id),
                ("client_secret", cfg.client_secret),
                ("username", cfg.username),
                ("password", cfg.password),
                ("api_key", cfg.api_key),
            ):
                creds[name] = req.form.get(name) or creds.get(name) or env_value
            missing = [n for n in ("client_id", "client_secret", "username", "password") if not creds.get(n)]
            if missing:
                page.alert("danger", "Credentials missing", "Fill in: " + ", ".join(m.replace("_", " ") for m in missing) + ".")
                page.field_errors.update({m: ["Required."] for m in missing})
            else:
                previous = req.state.get("creds")
                req.state["creds"] = creds
                page.api = Api(cfg, req.state)  # a client with the new client id / secret
                result = page.call(
                    "auth.login", "Could not connect",
                    username=creds["username"], password=creds["password"],
                )
                if not result.ok:
                    # Keep only credentials that worked, so a typo is not reused by the next attempt.
                    if previous is None:
                        req.state.pop("creds", None)
                    else:
                        req.state["creds"] = previous
                # pymeethour raises MeetHourApiError for wrong credentials (oauth/token answers HTTP 200 with
                # "invalid_grant"), so a successful result always carries an access token.
                if result.ok:
                    req.state["access_token"] = result.data["access_token"]
                    req.state["refresh_token"] = result.data.get("refresh_token")
                    req.state["user_label"] = creds["username"]
                    _remember_me(page)
                    page.flash("success", "Connected", "Signed in as {}.".format(req.state["user_label"]))
                    return Redirect("/")
    values = {
        "client_id": creds.get("client_id") or cfg.client_id,
        "username": creds.get("username") or cfg.username,
        "api_key": creds.get("api_key") or cfg.api_key,
    }
    secrets_known = {
        "client_secret": bool(creds.get("client_secret") or cfg.client_secret),
        "password": bool(creds.get("password") or cfg.password),
    }
    return page.render(
        "settings.html", values=values, secrets_known=secrets_known, base_url=cfg.base_url,
        has_refresh=bool(req.state.get("refresh_token")),
    )


# --------------------------------------------------------------------------------------------- Meetings

MEETING_LISTS = {
    "upcoming": ("meetings.upcoming_meetings", "Upcoming", "No upcoming meetings", "Schedule one and it appears here."),
    "completed": ("meetings.completed_meetings", "Completed", "No completed meetings yet", "Meetings you've held appear here."),
    "missed": ("meetings.missed_meetings", "Missed", "Nothing missed", "Meetings nobody joined appear here."),
    "archived": ("meetings.archived_meetings", "Archived", "No archived meetings", "Archive a meeting to move it here."),
}


def meetings(page: Page) -> Response:
    req = page.req
    tab = req.arg("tab", "upcoming")
    tab = tab if tab in MEETING_LISTS else "upcoming"
    current = to_int(req.arg("page", "1"), 1) or 1
    back = "/meetings?" + urlencode({"tab": tab, "page": current})
    if not page.connected:
        return _not_connected(page, "meetings.html", tabs=MEETING_LISTS, tab=tab)
    if req.is_post:
        action, meeting_id = req.form.get("action"), req.form.get("meeting_id")
        if action == "decline":
            # cancelMeeting is the invitee's decline: the API answers 403 when the organizer calls it,
            # so it is only offered on meetings you were invited to. Organizers archive or delete.
            return page.done(page.call("meetings.cancel_meeting", quiet=True, meeting_id=meeting_id),
                             "Invitation declined", "The invitation could not be declined", back)
        if action == "delete":
            return page.done(page.call("meetings.delete_meeting", quiet=True, meeting_id=meeting_id),
                             "Meeting deleted", "The meeting could not be deleted", back)
        if action == "archive":
            return page.done(page.call("meetings.archive_meeting", quiet=True, id=req.form.get("id"), meeting_id=meeting_id),
                             "Meeting archived", "The meeting could not be archived", back)
    method, _, _, _ = MEETING_LISTS[tab]
    result = page.call(method, "The meetings could not be loaded", limit=10, page=current)
    me = (req.state.get("me") or _remember_me(page)).get("id")
    rows = [_meeting_row(m, page.config, me) for m in find_list(result.data, "meetings", "data")]
    paging = pages(deep_get(result.data, "total_pages", default=1), current)
    total = deep_get(result.data, "total_records", default=len(rows))
    return page.render("meetings.html", tabs=MEETING_LISTS, tab=tab, rows=rows, paging=paging, total=total, loaded=result.ok)


def meeting_view(page: Page) -> Response:
    req = page.req
    meeting_id = req.arg("meeting_id") or req.form.get("meeting_id")
    page.key = "meetings"
    if not page.connected:
        return _not_connected(page, "meeting_view.html", meeting=None)
    if not meeting_id:
        return Redirect("/meetings")
    back = "/meetings/view?" + urlencode({"meeting_id": meeting_id})
    if req.is_post:
        action, occurrence_id = req.form.get("action"), req.form.get("occurrence_id")
        if action == "update_occurrence":
            hm, meridiem = _split_time(req.form.get("meeting_time"))
            result = page.call(
                "meetings.update_occurrence", quiet=True, meeting_id=meeting_id, occurrence_id=occurrence_id,
                meeting_date=_ymd_to_dmy(req.form.get("meeting_date")), meeting_time=hm, meeting_meridiem=meridiem,
                timezone=req.form.get("timezone"),
            )
            return page.done(result, "Occurrence updated", "The occurrence could not be updated", back)
        if action == "delete_occurrence":
            result = page.call("meetings.delete_occurrence", quiet=True, meeting_id=meeting_id, occurrence_id=occurrence_id)
            return page.done(result, "Occurrence deleted", "The occurrence could not be deleted", back)
    result = page.call("meetings.view_meeting", "The meeting could not be loaded", meeting_id=meeting_id)
    if not result.ok:
        return page.render("meeting_view.html", meeting=None, meeting_id=meeting_id)
    data = result.data
    meeting = data.get("meeting") if isinstance(data.get("meeting"), dict) else {}
    row = _meeting_row({**meeting, "meeting_id": meeting.get("meeting_id", meeting_id)}, page.config)
    settings_ = as_dict(meeting.get("settings") or meeting.get("meeting_settings"))
    tools = [
        ("Whiteboard", flag(settings_, "WHITE_BOARD", "whiteboard", "white_board")),
        ("LivePad", flag(settings_, "LIVEPAD", "livepad")),
        ("Presentation mode", flag(settings_, "PRESENTATION_MODE", "presentation_mode")),
        ("Share audio", flag(settings_, "SHARE_AUDIO", "share_audio")),
        ("Share video", flag(settings_, "SHARE_VIDEO", "share_video")),
        ("Guest join", flag(settings_, "ALLOW_GUEST")),
        ("Lobby", flag(settings_, "ENABLE_LOBBY")),
        ("Visitors mode", flag(settings_, "ENABLE_VISITORS_MODE")),
    ]
    occurrences = [
        {
            # update-occurrence and delete-meeting-occurrence take occurrence_id (a timestamp), not the row id.
            "id": first(o, "occurrence_id", "id"),
            "date": _start(o, row["timezone"])[0],
            "time": _start(o, row["timezone"])[1],
            "label": _pretty_start(*_start(o, row["timezone"])),
        }
        for o in (data.get("occurrences") if isinstance(data.get("occurrences"), list) else [])
        if isinstance(o, dict)
    ]
    attendees = data.get("meeting_attendees") if isinstance(data.get("meeting_attendees"), list) else []
    people = [
        {"name": _contact_name(a), "email": first(a, "email"), "role": "Moderator" if to_int(first(a, "is_host", "is_moderator", default=0)) else "Participant"}
        for a in attendees if isinstance(a, dict)
    ]
    return page.render(
        "meeting_view.html", meeting=row, raw_meeting=meeting, tools=tools, occurrences=occurrences, people=people,
        agenda=first(meeting, "agenda", "meeting_agenda"), organizer=_contact_name(data.get("organizer") or {}) if isinstance(data.get("organizer"), dict) else "",
        timezones=_timezones(page) if occurrences else [],
    )


def _schedule_fields(form) -> dict[str, Any]:
    """Turn the Schedule form into scheduleMeeting / editMeeting fields."""
    minutes = to_int(form.get("duration"), 60)
    hm, meridiem = _split_time(form.get("meeting_time") or "10:00")
    options = form.getlist("options")
    fields: dict[str, Any] = {
        "meeting_name": form.get("meeting_name"),
        "passcode": form.get("passcode"),
        "agenda": form.get("agenda") or None,
        "meeting_date": _ymd_to_dmy(form.get("meeting_date")),
        "meeting_time": hm,
        "meeting_meridiem": meridiem,
        "duration_hr": minutes // 60,
        "duration_min": minutes % 60,
        "timezone": form.get("timezone") or "UTC",
        "attend": [to_int(v) for v in form.getlist("attend")] or None,
        "hostusers": [to_int(v) for v in form.getlist("hostusers")] or None,
        "options": options or None,
        # Checked by default; unchecked is sent as 0 so the meeting really has the tool switched off.
        "presentation_mode": 1 if form.checked("presentation_mode") else 0,
        "share_audio": 1 if form.checked("share_audio") else 0,
        "share_video": 1 if form.checked("share_video") else 0,
        "enable_visitors_mode": 1 if form.checked("enable_visitors_mode") else 0,
        "default_recording_storage": form.get("default_recording_storage") or None,
        "send_calendar_invite": 1 if form.checked("send_calendar_invite") else 0,
        "is_show_portal": 1,
        "is_recurring": 0,
    }
    repeat = form.get("recurring_type")
    if repeat in ("daily", "weekly", "monthly"):
        fields.update(is_recurring=1, recurring_type=repeat, repeat_interval=max(to_int(form.get("repeat_interval"), 1), 1))
        if repeat == "weekly":
            fields["weeklyWeekDays"] = [to_int(d) for d in form.getlist("weekly_days")] or [datetime.strptime(form.get("meeting_date") or date.today().isoformat(), "%Y-%m-%d").isoweekday() % 7 + 1]
        if repeat == "monthly":
            fields.update(monthlyBy="BYMONTHDAY", monthlyByDay=to_int(form.get("monthly_day"), 1))
        if form.get("end_by") == "END_TIMES":
            fields.update(endBy="END_TIMES", end_times=max(to_int(form.get("end_times"), 1), 1))
            if form.get("end_date"):
                fields["end_date_time"] = _ymd_to_dmy(form.get("end_date"))
        else:
            fields.update(endBy="END_DATETIME", end_date_time=_ymd_to_dmy(form.get("end_date")))
    return fields


def _schedule_defaults(meeting: dict[str, Any] | None) -> dict[str, Any]:
    now = datetime.now() + timedelta(hours=1)
    values: dict[str, Any] = {
        "meeting_name": "", "passcode": "", "agenda": "", "meeting_date": now.date().isoformat(),
        "meeting_time": now.strftime("%H:00"), "duration": 60, "timezone": "UTC", "attend": [], "hostusers": [],
        "options": ["WHITE_BOARD", "LIVEPAD"], "presentation_mode": True, "share_audio": True, "share_video": True,
        "enable_visitors_mode": False, "default_recording_storage": "", "send_calendar_invite": True,
        "recurring_type": "", "repeat_interval": 1, "weekly_days": [], "monthly_day": now.day, "end_by": "END_DATETIME",
        "end_date": (now + timedelta(days=30)).date().isoformat(), "end_times": 5,
    }
    if meeting:
        settings_ = as_dict(meeting.get("settings") or meeting.get("meeting_settings"))
        day, hm = _start(meeting)
        recurring = to_int(first(meeting, "is_recurring", default=0)) == 1
        end_date = _to_ymd(str(first(meeting, "end_date_time", default=""))[:10])
        duration = str(first(meeting, "duration", default="1:00"))
        hours, _, minutes = duration.partition(":")
        values.update(
            meeting_name=first(meeting, "topic", "meeting_name"),
            passcode=first(meeting, "passcode", "pcode", "meeting_password"),
            agenda=first(meeting, "agenda", "meeting_agenda"),
            meeting_date=day or values["meeting_date"],
            meeting_time=hm or values["meeting_time"],
            duration=to_int(hours) * 60 + to_int(minutes) or 60,
            timezone=first(meeting, "timezone", default="UTC"),
            options=[k for k in ("ALLOW_GUEST", "ENABLE_LOBBY", "JOIN_ANYTIME", "WHITE_BOARD", "LIVEPAD") if flag(settings_, k)],
            presentation_mode=flag(settings_, "PRESENTATION_MODE") is not False,
            share_audio=flag(settings_, "SHARE_AUDIO") is not False,
            share_video=flag(settings_, "SHARE_VIDEO") is not False,
            enable_visitors_mode=bool(flag(settings_, "ENABLE_VISITORS_MODE")),
            recurring_type=str(first(meeting, "recurrence_type", "recurring_type", default="")).lower() if recurring else "",
            repeat_interval=to_int(first(meeting, "repeat_interval", default=1), 1) or 1,
            weekly_days=[to_int(d) for d in str(first(meeting, "weekly_days", default="")).split(",") if d.strip()],
            monthly_day=to_int(first(meeting, "monthly_day", default=values["monthly_day"]), values["monthly_day"]),
            end_by="END_TIMES" if first(meeting, "end_times", default=None) else "END_DATETIME",
            end_date=end_date or values["end_date"],
            end_times=to_int(first(meeting, "end_times", default=5), 5),
        )
    return values


def _form_values(form) -> dict[str, Any]:
    return {
        "meeting_name": form.get("meeting_name"), "passcode": form.get("passcode"), "agenda": form.get("agenda"),
        "meeting_date": form.get("meeting_date"), "meeting_time": form.get("meeting_time"),
        "duration": to_int(form.get("duration"), 60), "timezone": form.get("timezone"),
        "attend": form.getlist("attend"), "hostusers": form.getlist("hostusers"), "options": form.getlist("options"),
        "presentation_mode": form.checked("presentation_mode"), "share_audio": form.checked("share_audio"),
        "share_video": form.checked("share_video"), "enable_visitors_mode": form.checked("enable_visitors_mode"),
        "default_recording_storage": form.get("default_recording_storage"),
        "send_calendar_invite": form.checked("send_calendar_invite"), "recurring_type": form.get("recurring_type"),
        "repeat_interval": to_int(form.get("repeat_interval"), 1), "weekly_days": [to_int(d) for d in form.getlist("weekly_days")],
        "monthly_day": to_int(form.get("monthly_day"), 1), "end_by": form.get("end_by"), "end_date": form.get("end_date"),
        "end_times": to_int(form.get("end_times"), 5),
    }


def schedule(page: Page) -> Response:
    req = page.req
    meeting_id = req.arg("meeting_id") or req.form.get("meeting_id")
    common = {"durations": DURATIONS, "weekdays": WEEKDAYS, "storages": STORAGES, "meeting_id": meeting_id}
    if not page.connected:
        return _not_connected(page, "schedule.html", values=_schedule_defaults(None), timezones=[], contacts=[], **common)
    timezones = _timezones(page)
    contacts = _contacts(page)
    if req.is_post:
        fields = _schedule_fields(req.form)
        if meeting_id:
            fields["meeting_id"] = meeting_id
            result = page.call("meetings.edit_meeting", "The meeting could not be saved", **fields)
        else:
            result = page.call("meetings.schedule_meeting", "The meeting could not be scheduled", **fields)
        if result.ok:
            created = result.data.get("data") if isinstance(result.data.get("data"), dict) else {}
            new_id = str(first(created, "meeting_id", default=meeting_id or deep_get(result.data, "meeting_id", default="")))
            pcode = str(first(created, "pcode", "passcode", default=fields.get("passcode") or ""))
            success = {
                "meeting_name": first(created, "topic", "meeting_name", default=fields.get("meeting_name")),
                "meeting_id": new_id,
                "passcode": pcode,
                "join_url": first(created, "joinURL", "join_url", default=_join_link(page.config, new_id, pcode)),
                "join_here": "/join?" + urlencode({"meeting_id": new_id, "pcode": pcode}),
                "edited": bool(meeting_id),
            }
            return page.render("schedule.html", success=success, values=_schedule_defaults(None), timezones=timezones, contacts=contacts, **common)
        return page.render("schedule.html", values=_form_values(req.form), timezones=timezones, contacts=contacts, **common)
    meeting = None
    if meeting_id:
        view = page.call("meetings.view_meeting", "The meeting could not be loaded", meeting_id=meeting_id)
        meeting = view.data.get("meeting") if view.ok and isinstance(view.data.get("meeting"), dict) else None
    return page.render("schedule.html", values=_schedule_defaults(meeting), timezones=timezones, contacts=contacts, **common)


def join(page: Page) -> Response:
    req, cfg = page.req, page.config
    meeting_id = (req.form.get("meeting_id") or req.arg("meeting_id")).strip()
    # Accept a pasted join link as well as a bare id.
    if "/" in meeting_id:
        meeting_id = meeting_id.rstrip("/").split("/")[-1].split("?")[0]
    pcode = req.form.get("pcode") or req.arg("pcode")
    api_key = (req.state.get("creds") or {}).get("api_key") or cfg.api_key
    attendees: list[dict[str, Any]] = []
    if meeting_id and page.connected:
        view = page.call("meetings.view_meeting", "The meeting could not be loaded", meeting_id=meeting_id)
        if view.ok:
            meeting = view.data.get("meeting") if isinstance(view.data.get("meeting"), dict) else {}
            pcode = pcode or str(first(meeting, "pcode", "passcode", default=""))
            for a in view.data.get("meeting_attendees") or []:
                if isinstance(a, dict) and first(a, "contact_id", "id"):
                    attendees.append({"id": first(a, "contact_id", "usercontact_id", "id"), "name": _contact_name(a)})
    conference = None
    if req.is_post and meeting_id and req.form.get("action") != "load":
        mode = req.form.get("mode", "guest")
        jwt = ""
        if mode in ("moderator", "participant") and not page.connected:
            page.alert("warning", "Not connected", "Connect in Settings to join with a token, or join as a guest.")
        else:
            ok = True
            if mode == "moderator":
                result = page.call("meetings.generate_jwt", "Could not get a moderator token", meeting_id=meeting_id)
                ok, jwt = result.ok, str(deep_get(result.data, "jwt", default="")) if result.ok else ""
            elif mode == "participant":
                contact_id = req.form.get("contact_id")
                if not contact_id:
                    ok = False
                    page.alert("danger", "Choose a participant", "Pick the contact to join as.")
                else:
                    result = page.call("meetings.generate_jwt", "Could not get a participant token", meeting_id=meeting_id, contact_id=to_int(contact_id))
                    ok, jwt = result.ok, str(deep_get(result.data, "jwt", default="")) if result.ok else ""
            if ok:
                if not api_key:
                    page.alert("warning", "No API key", "Set MEETHOUR_API_KEY (or the API key in Settings) to embed the conference.")
                conference = {
                    "domain": cfg.conference_domain, "meeting_id": meeting_id, "pcode": pcode, "jwt": jwt,
                    "api_key": api_key, "mode": mode,
                    "script": "https://api.meethour.io/libs/{}/external_api.min.js?apiKey={}".format(cfg.api_release, quote(api_key)),
                }
    return page.render("join.html", meeting_id=meeting_id, pcode=pcode, attendees=attendees, conference=conference)


# --------------------------------------------------------------------------------------------- People


def _parse_csv(upload) -> list[dict[str, str]]:
    text = upload.content.decode("utf-8-sig", errors="replace")
    rows = []
    for row in csv.DictReader(io.StringIO(text)):
        lowered = {str(k).strip().lower(): (v or "").strip() for k, v in row.items() if k}
        rows.append({
            "email": lowered.get("email", ""),
            "first_name": lowered.get("first_name") or lowered.get("firstname", ""),
            "last_name": lowered.get("last_name") or lowered.get("lastname", ""),
            "name": lowered.get("name", ""),
        })
    return rows


def contacts(page: Page) -> Response:
    req = page.req
    tab = "groups" if req.arg("tab") == "groups" else "contacts"
    group_id = req.arg("group_id")
    if not page.connected:
        return _not_connected(page, "contacts.html", tab=tab, group=None)
    if req.is_post:
        f = req.form
        action = f.get("action")
        to = "/contacts?" + urlencode({k: v for k, v in (("tab", f.get("tab") or tab), ("group_id", f.get("group_id") if f.get("return_group") else "")) if v})
        person = {"email": f.get("email"), "firstname": f.get("firstname"), "lastname": f.get("lastname") or None, "phone": f.get("phone") or None}
        if action == "add_contact":
            return page.done(page.call("contacts.add_contact", quiet=True, **person), "Contact added", "The contact could not be added", to)
        if action == "edit_contact":
            return page.done(page.call("contacts.edit_contact", quiet=True, contact_id=to_int(f.get("contact_id")), **person), "Contact saved", "The contact could not be saved", to)
        if action == "delete_contact":
            return page.done(page.call("contacts.delete_contact", quiet=True, contact_id=to_int(f.get("contact_id"))), "Contact deleted", "The contact could not be deleted", to)
        if action == "add_to_group":
            ids = [to_int(i) for i in f.getlist("contact_ids")]
            if not ids or not f.get("group_id"):
                page.flash("danger", "Nothing to add", "Tick at least one contact and choose a group.")
                return Redirect(to)
            return page.done(page.call("contacts.add_contacts_to_group", quiet=True, contact_id=ids, group_id=to_int(f.get("group_id"))), "Added to the group", "The contacts could not be added", to)
        if action == "remove_from_group":
            ids = [to_int(i) for i in f.getlist("contact_ids")]
            return page.done(page.call("contacts.remove_contacts_from_group", quiet=True, contact_id=ids, group_id=to_int(f.get("group_id"))), "Removed from the group", "The contacts could not be removed", to)
        if action == "add_group":
            return page.done(page.call("contacts.add_group", quiet=True, name=f.get("name"), description=f.get("description") or None), "Group added", "The group could not be added", to)
        if action == "edit_group":
            return page.done(page.call("contacts.edit_group", quiet=True, group_id=to_int(f.get("group_id")), name=f.get("name"), description=f.get("description") or None), "Group saved", "The group could not be saved", to)
        if action == "delete_group":
            return page.done(page.call("contacts.delete_group", quiet=True, group_id=to_int(f.get("group_id"))), "Group deleted", "The group could not be deleted", "/contacts?tab=groups")
        if action == "import":
            upload = req.files.get("csv")
            rows = _parse_csv(upload) if upload and upload.content else []
            if not rows:
                page.flash("danger", "Nothing to import", "Choose a CSV file with an email column (and first_name, last_name).")
                return Redirect(to)
            return page.done(page.call("contacts.import_group_contacts", quiet=True, group_id=to_int(f.get("group_id")), contacts=rows), "Contacts imported", "The CSV could not be imported", to)
    groups_result = page.call("contacts.list_groups", "The groups could not be loaded")
    groups = [{"id": first(g, "id", "group_id"), "name": first(g, "name", default="(no name)"), "description": first(g, "description"), "count": first(g, "contacts_count", "total_contacts", "members", default="")} for g in find_list(groups_result.data, "groups", "data")]
    search = req.arg("q")
    current = to_int(req.arg("page", "1"), 1) or 1
    rows: list[dict[str, Any]] = []
    paging = pages(1, 1)
    group = None
    if tab == "contacts":
        if search:
            result = page.call("contacts.search_contacts", "The search failed", search_string=search)
        else:
            result = page.call("contacts.list_contacts", "The contacts could not be loaded", limit=20, page=current)
            paging = pages(deep_get(result.data, "total_pages", default=1), current)
        rows = [{"id": first(c, "id", "contact_id"), "name": _contact_name(c), "firstname": first(c, "first_name", "firstname"), "lastname": first(c, "last_name", "lastname"), "email": first(c, "email"), "phone": first(c, "phone")} for c in find_list(result.data, "contacts", "data", "results")]
    elif group_id:
        result = page.call("contacts.list_group_contacts", "The group's contacts could not be loaded", group_id=to_int(group_id))
        group = next((g for g in groups if str(g["id"]) == group_id), {"id": group_id, "name": "Group " + group_id})
        group["members"] = [{"id": first(c, "contact_id", "id"), "name": _contact_name(c), "email": first(c, "email")} for c in find_list(result.data, "contacts", "group_contacts", "data")]
    return page.render("contacts.html", tab=tab, rows=rows, groups=groups, group=group, search=search, paging=paging)


def hosts(page: Page) -> Response:
    req = page.req
    host_id = req.arg("host_id")
    if not page.connected:
        return _not_connected(page, "hosts.html", permissions=HOST_PERMISSIONS)
    if req.is_post:
        f = req.form
        action = f.get("action")
        if action == "add_host":
            return page.done(page.call("hosts.add_host", quiet=True, subscription_id=to_int(f.get("subscription_id")), usercontact_id=to_int(f.get("usercontact_id"))), "Host added", "The host could not be added", "/hosts")
        if action == "edit_host":
            return page.done(page.call("hosts.edit_host", quiet=True, host_id=to_int(f.get("host_id")), usercontact_id=to_int(f.get("usercontact_id"))), "Host saved", "The host could not be saved", "/hosts")
        if action == "delete_host":
            return page.done(page.call("hosts.delete_host", quiet=True, host_id=to_int(f.get("host_id"))), "Host removed", "The host could not be removed", "/hosts")
        if action == "save_permissions":
            values = {key: 1 if f.checked(key) else 0 for key in f.getlist("permission_keys")}
            return page.done(page.call("hosts.save_host_permissions", quiet=True, host_id=to_int(f.get("host_id")), **values), "Permissions saved", "The permissions could not be saved", "/hosts?host_id=" + f.get("host_id"))
    result = page.call("hosts.list_hosts", "The hosts could not be loaded")
    rows = [{"id": first(h, "id", "host_id"), "name": _contact_name(h), "email": first(h, "email"), "contact_id": first(h, "usercontact_id", "contact_id"), "status": first(h, "status", default="")} for h in find_list(result.data, "hosts", "data")]
    accounts = page.call("subscriptions.list_user_subscriptions", quiet=True)
    subscription_id = deep_get(accounts.data, "subscription_id", default="")
    # listHostPermissions groups the keys: {"Contacts": {"create_contact": "Create Contact", ...}, ...}
    names = page.call("hosts.list_host_permissions", quiet=True)
    groups = deep_get(names.data, "hostpermissions", default={})
    permissions = [(k, str(v)) for group in (groups.values() if isinstance(groups, dict) else []) if isinstance(group, dict) for k, v in group.items()] or HOST_PERMISSIONS
    selected = None
    if host_id:
        current = page.call("hosts.get_host_permissions", "The host's permissions could not be loaded", host_id=to_int(host_id))
        stored = deep_get(current.data, "hostpermissions", "permissions", "data", default={})
        stored = stored[0] if isinstance(stored, list) and stored else stored
        stored = stored if isinstance(stored, dict) else {}
        selected = {
            "id": host_id,
            "name": next((r["name"] for r in rows if str(r["id"]) == host_id), "Host " + host_id),
            "values": {key: flag(stored, key) or False for key, _ in permissions},
        }
    return page.render("hosts.html", rows=rows, contacts=_contacts(page), subscription_id=subscription_id, selected=selected, permissions=permissions)


# --------------------------------------------------------------------------------------------- Content


def recordings(page: Page) -> Response:
    req = page.req
    if not page.connected:
        return _not_connected(page, "recordings.html", storages=STORAGES)
    if req.is_post:
        f = req.form
        if f.get("action") == "delete":
            return page.done(page.call("recordings.delete_recording", quiet=True, recording_id=to_int(f.get("recording_id"))), "Recording deleted", "The recording could not be deleted", "/recordings")
        if f.get("action") == "storage":
            return page.done(page.call("storage.save_default_storage", quiet=True, default_recording_storage=f.get("default_recording_storage")), "Default storage saved", "The default storage could not be saved", "/recordings")
    current = to_int(req.arg("page", "1"), 1) or 1
    result = page.call("recordings.list_recordings", "The recordings could not be loaded", limit=10, page=current)
    rows = [
        {
            "id": first(r, "id", "recording_id"),
            "topic": first(r, "topic", "meeting_name", "recording_name", "title", default="(untitled)"),
            "meeting_id": first(r, "meeting_id"),
            "date": first(r, "recording_date", "created_at", "date"),
            "size": first(r, "recording_size", "size", "file_size"),
            "duration": first(r, "duration", "recording_duration"),
            "url": first(r, "recording_path", "recording_url", "url", "download_url"),
            "storage": storage_name,
        }
        for storage_key, storage_name in RECORDING_LISTS
        for r in (find_list(result.data, storage_key) if storage_key else [])
    ]
    playing = None
    if req.arg("recording_id"):
        one = page.call("recordings.get_recording", "The recording could not be loaded", recording_id=to_int(req.arg("recording_id")))
        if one.ok:
            playing = {"id": req.arg("recording_id"), "url": deep_get(one.data, "recording_path", "recording_url", "url", "video_url", "download_url", default=""), "topic": deep_get(one.data, "topic", "meeting_name", default="Recording")}
    storage = deep_get(page.call("account.get_user_details", quiet=True).data, "default_recording_storage", default="")
    return page.render("recordings.html", rows=rows, paging=pages(deep_get(result.data, "total_pages", default=1), current), playing=playing, storages=STORAGES, storage=storage)


def transcriptions(page: Page) -> Response:
    req = page.req
    if not page.connected:
        return _not_connected(page, "transcriptions.html")
    current = to_int(req.arg("page", "1"), 1) or 1
    quota = page.call("recordings.get_transcription_quota", "The transcription quota could not be loaded")
    result = page.call("recordings.list_transcriptions", "The transcriptions could not be loaded", limit=10, page=current)
    rows = [
        {"id": first(t, "id", "transcription_id"), "topic": first(t, "topic", "meeting_name", "title", default="(untitled)"), "meeting_id": first(t, "meeting_id"), "date": first(t, "created_at", "meeting_date", "date"), "language": first(t, "language", default="")}
        for t in find_list(result.data, "meetings", "transcriptions", "data")
    ]
    viewing = None
    if req.arg("transcription_id"):
        one = page.call("recordings.view_transcription", "The transcript could not be loaded", transcription_id=to_int(req.arg("transcription_id")))
        if one.ok:
            text = deep_get(one.data, "transcription", "transcript", "text", "content", default=None)
            viewing = {"id": req.arg("transcription_id"), "text": text if isinstance(text, str) else pretty(text if text is not None else one.data)}
    q = quota.data if isinstance(quota.data, dict) else {}
    stats = {
        "used": deep_get(q, "used_min", "used", default="–"),
        "total": deep_get(q, "max_transcription_min", "total", default="–"),
        "remaining": deep_get(q, "remaining_min", "remaining", default="–"),
        "resets": deep_get(q, "resets_on", default=""),
    }
    return page.render("transcriptions.html", rows=rows, stats=stats, viewing=viewing, paging=pages(deep_get(result.data, "total_pages", default=1), current))


# --------------------------------------------------------------------------------------------- Insights


def analytics(page: Page) -> Response:
    req = page.req
    today = date.today()
    from_date = req.arg("from_date") or (today - timedelta(days=30)).isoformat()
    to_date = req.arg("to_date") or today.isoformat()
    if not page.connected:
        return _not_connected(page, "analytics.html", from_date=from_date, to_date=to_date)
    usage = page.call("analytics.usage_analytics", "Usage analytics could not be loaded", from_date=from_date, to_date=to_date)
    stats = {
        "meetings": deep_get(usage.data, "total_meetings", "meetings", "meetings_count", default="–"),
        "minutes": deep_get(usage.data, "total_minutes", "minutes", "meeting_minutes", default="–"),
        "participants": deep_get(usage.data, "total_participants", "participants", "participants_count", default="–"),
    }
    stats = {k: (len(v) if isinstance(v, list) else v) for k, v in stats.items()}
    listing = page.call("analytics.list_analytics", "Meeting analytics could not be loaded", limit=10, page=1)
    rows = [
        {"meeting_id": first(a, "meeting_id"), "topic": first(a, "topic", "meeting_name", default="(untitled)"), "date": first(a, "meeting_date", "date", "created_at"), "participants": first(a, "participants", "total_participants", "participants_count"), "minutes": first(a, "duration", "minutes", "total_minutes")}
        for a in find_list(listing.data, "meeting_analytics", "analytics", "meetings", "data")
    ]
    feedback = page.call("analytics.meeting_feedback", "Feedback could not be loaded", from_date=from_date, to_date=to_date, limit=10)
    ratings = [
        {"meeting": first(r, "topic", "meeting_name", "meeting_id"), "rating": first(r, "rating", "score"), "comment": first(r, "comment", "comments"), "date": first(r, "created_at", "date")}
        for r in find_list(feedback.data, "feedback", "ratings", "data")
    ]
    detail = None
    if req.arg("meeting_id"):
        one = page.call("analytics.meeting_analytics", "The meeting's analytics could not be loaded", meeting_id=req.arg("meeting_id"))
        v13 = page.call("analytics.meeting_analytics_v13", quiet=True, meeting_id=req.arg("meeting_id"))
        detail = {"meeting_id": req.arg("meeting_id"), "v12": pretty(one.data) if one.ok else "", "v13": pretty(v13.data) if v13.ok else v13.message}
    return page.render("analytics.html", from_date=from_date, to_date=to_date, stats=stats, rows=rows, ratings=ratings, detail=detail)


# --------------------------------------------------------------------------------------------- Webinars


def _iso(value: str, tz_name: str) -> str:
    """``2026-12-30T15:00`` from a datetime-local input -> ISO 8601 in UTC."""
    try:
        from zoneinfo import ZoneInfo

        local = datetime.strptime(value, "%Y-%m-%dT%H:%M").replace(tzinfo=ZoneInfo(tz_name or "UTC"))
        return local.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:  # unknown zone or empty value: let the API report it
        return value


def webinars(page: Page) -> Response:
    req = page.req
    room = req.arg("room")
    if not page.connected:
        return _not_connected(page, "webinars.html", roles=WEBINAR_ROLES, form_values={})
    form_values: dict[str, Any] = {}
    links: list[dict[str, str]] = []
    if req.is_post:
        f = req.form
        action = f.get("action")
        if action == "schedule":
            people = [
                {"email": email, "role": role}
                for email, role in zip(f.getlist("people_email"), f.getlist("people_role"))
                if email
            ]
            tz_name = f.get("timezone") or "UTC"
            fields = {
                "title": f.get("title"), "startAt": _iso(f.get("start"), tz_name), "endAt": _iso(f.get("end"), tz_name),
                "timezone": tz_name, "agenda": f.get("agenda") or None, "people": people or None,
                "visitorsToggleMode": f.get("visitors_mode") or None, "videoUrl": f.get("video_url") or None,
            }
            if f.get("video_url"):
                fields["videoSource"] = "url"
            result = page.call("webinars.schedule_webinar", "The webinar could not be scheduled", **fields)
            if result.ok:
                new_room = deep_get(result.data, "room", "meeting_id", default="")
                page.flash("success", "Webinar scheduled", "Room {}".format(new_room))
                return Redirect("/webinars" + ("?room=" + quote(str(new_room)) if new_room else ""))
            form_values = {"title": f.get("title"), "start": f.get("start"), "end": f.get("end"), "timezone": tz_name, "video_url": f.get("video_url")}
        elif action == "delete":
            return page.done(page.call("webinars.delete_webinar", quiet=True, room=f.get("room")), "Webinar deleted", "The webinar could not be deleted", "/webinars")
        elif action == "registrant":
            result = page.call("webinars.create_registrant", quiet=True, room=f.get("room"), email=f.get("email"), first_name=f.get("first_name"), last_name=f.get("last_name") or None)
            return page.done(result, "Registrant added", "The registrant could not be added", "/webinars?room=" + quote(f.get("room")))
        elif action == "links":
            room = f.get("room")
            for role in WEBINAR_ROLES:
                token = page.call("webinars.webinar_token", "Could not get the {} link".format(role), room=room, role=role)
                if token.ok:
                    links.append({"role": role, "url": str(deep_get(token.data, "joinURL", "mainJoinURL", default="")) or _join_link(page.config, room) + "?jwt=" + str(deep_get(token.data, "jwt", default=""))})
    result = page.call("webinars.list_webinars", quiet=True)
    plan_message = None if result.ok else (result.message or "Webinars need the Webinar plan.")
    rows = [
        {"room": first(w, "room", "meeting_id"), "title": first(w, "title", "topic", default="(untitled)"), "start": first(w, "startAt", "start_at", "meeting_date"), "end": first(w, "endAt", "end_at")}
        for w in find_list(result.data, "schedules", "webinars", "data")
    ] if result.ok else []
    selected = None
    if room and result.ok:
        view = page.call("webinars.view_webinar", "The webinar could not be loaded", room=room)
        registrants = page.call("webinars.list_registrants", "The registrants could not be loaded", room=room)
        selected = {
            "room": room,
            "title": deep_get(view.data, "title", "topic", default=room),
            "details": view.data if view.ok else {},
            "registrants": [{"name": _contact_name(r), "email": first(r, "email"), "status": first(r, "status", default="")} for r in find_list(registrants.data, "registrants", "data")],
        }
    return page.render("webinars.html", rows=rows, plan_message=plan_message, selected=selected, roles=WEBINAR_ROLES, links=links, form_values=form_values, timezones=_timezones(page))


# --------------------------------------------------------------------------------------------- Account

SUBSCRIPTION_ACTIONS: dict[str, tuple[str, str, Callable[[Any], dict[str, Any]]]] = {
    "refund_preview": ("subscriptions.refund_preview", "Refund preview", lambda f: {}),
    "update_licences": ("subscriptions.update_licence_quantity", "Licences updated", lambda f: {"qty": to_int(f.get("qty"), 1)}),
    "pause": ("subscriptions.pause_subscription", "Subscription paused", lambda f: {"months": to_int(f.get("months"), 1)}),
    "resume": ("subscriptions.resume_subscription", "Subscription resumed", lambda f: {}),
    "cancel": ("subscriptions.cancel_subscription", "Subscription cancelled", lambda f: {"cancel_type": f.get("cancel_type") or None}),
    "cancel_change": ("subscriptions.cancel_scheduled_change", "Scheduled change cancelled", lambda f: {}),
    "switch": ("subscriptions.switch_subscription", "Subscription switched", lambda f: {"subscription_id": to_int(f.get("subscription_id"))}),
}


def subscription(page: Page) -> Response:
    req = page.req
    if not page.connected:
        return _not_connected(page, "subscription.html")
    preview = None
    if req.is_post and req.form.get("action") in SUBSCRIPTION_ACTIONS:
        method, success, build = SUBSCRIPTION_ACTIONS[req.form.get("action")]
        result = page.call(method, "The change was refused", **build(req.form))
        if result.ok and req.form.get("action") == "refund_preview":
            preview = pretty(result.data)
        elif result.ok:
            page.flash("success", success, str(result.data.get("message", "")) if isinstance(result.data, dict) else "")
            return Redirect("/subscription")
    mine = page.call("subscriptions.my_subscription", "Your subscription could not be loaded")
    plan_source = deep_get(mine.data, "subscription", "data", default=mine.data) if mine.ok else {}
    plan_source = plan_source[0] if isinstance(plan_source, list) and plan_source else plan_source
    plan_source = plan_source if isinstance(plan_source, dict) else {}
    plan = {
        "name": deep_get(plan_source, "plan_name", "package_name", "name", "title", default="–"),
        "status": deep_get(plan_source, "status", "subscription_status", default="–"),
        "licences": deep_get(plan_source, "licence_qty", "quantity", "qty", "licences", default="–"),
        "renews": deep_get(plan_source, "next_billing_date", "end_date", "expires_at", "renewal_date", default="–"),
        "interval": deep_get(plan_source, "billing_cycle", "interval", "plan_type", default=""),
    }
    features_result = page.call("account.get_current_subscription_features", "The plan's features could not be loaded")
    features = []
    for item in find_list(features_result.data, "features", "data"):
        features.append({"name": first(item, "name", "feature_name", "title", "slug"), "on": to_int(first(item, "is_available", "enabled", "value", default=0)) == 1})
    feature_map = deep_get(features_result.data, "subscription_feature", "features", "data")
    if not features and isinstance(feature_map, dict):
        for name, value in feature_map.items():
            available = value.get("is_available") if isinstance(value, dict) else value
            label = value.get("feature_name") if isinstance(value, dict) else None
            features.append({"name": label or str(name).replace("_", " ").replace("-", " "), "on": str(available) in ("1", "True", "true")})
    others = page.call("subscriptions.list_user_subscriptions", quiet=True)
    accounts = [{"id": first(s, "subscription_id", "id"), "name": first(s, "display_text", "subscription_name", "name", default="Subscription")} for s in find_list(others.data, "accounts", "subscriptions", "data")]
    return page.render("subscription.html", plan=plan, features=features, accounts=accounts, preview=preview)


def notifications(page: Page) -> Response:
    req = page.req
    if not page.connected:
        return _not_connected(page, "notifications.html")
    if req.is_post:
        f = req.form
        if f.get("action") == "read_all":
            ids = [to_int(i) for i in f.getlist("ids")]
            return page.done(page.call("notifications.mark_notifications_read", quiet=True, ids=ids or [0], all=1), "Marked as read", "The notifications could not be updated", "/notifications")
        if f.get("action") == "read":
            return page.done(page.call("notifications.mark_notifications_read", quiet=True, ids=[to_int(f.get("id"))]), "Marked as read", "The notification could not be updated", "/notifications")
        if f.get("action") == "settings":
            values = {k: 1 if f.checked(k) else 0 for k in ("email_notification", "participant_notify_email", "push_notification", "sms_notification")}
            return page.done(page.call("notifications.save_notification_settings", quiet=True, **values), "Notification settings saved", "The settings could not be saved", "/notifications")
    unread_only = req.arg("unread") == "1"
    result = page.call("notifications.notification_centre", "Notifications could not be loaded", limit=20, page=1, unread_only=1 if unread_only else None)
    rows = [
        {"id": first(n, "id"), "title": first(n, "title", "subject", default="Notification"), "body": first(n, "message", "body", "description"), "date": first(n, "created_at", "date"), "unread": not first(n, "read_at", "is_read", default=None)}
        for n in find_list(result.data, "notifications", "data")
    ]
    me = _remember_me(page)  # GET userdetails carries the current notification switches
    prefs = {k: bool(flag(me, k)) for k in ("email_notification", "participant_notify_email", "push_notification", "sms_notification")}
    unread = deep_get(result.data, "unread_count", "unread", default=sum(1 for r in rows if r["unread"]))
    return page.render("notifications.html", rows=rows, prefs=prefs, unread=unread, unread_only=unread_only)


# --------------------------------------------------------------------------------------------- Developer


def receive_webhook(config: Config, body: bytes, headers: dict[str, str]) -> JsonResponse:
    """The receiver Meet Hour posts to. Verifies ``X-Signature`` over the raw bytes, then parses the event."""
    signature = next((v for k, v in headers.items() if k.lower() == "x-signature"), None)
    entry: dict[str, Any] = {"received_at": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"), "signature": "missing" if not signature else "invalid"}
    if not config.webhook_secret:
        entry["signature"] = "not checked: MEETHOUR_WEBHOOK_SECRET is not set"
        status = 503
    elif signature and verify_signature(body, signature, config.webhook_secret):
        entry["signature"] = "valid"
        status = 200
    else:
        status = 401
    try:
        event = parse_event(body)
        entry.update(event_type=event.event_type or "(none)", event_id=event.event_id, timestamp=event.timestamp, payload=pretty(event.to_dict()), known=event.is_known)
    except ValueError as exc:
        entry.update(event_type="(unreadable)", payload=str(exc), known=False)
        status = 400 if status == 200 else status
    store.webhook_events.appendleft(entry)
    return JsonResponse({"ok": status == 200, "signature": entry["signature"]}, status)


def webhooks(page: Page) -> Response:
    req, cfg = page.req, page.config
    if req.is_post and req.form.get("action") == "test":
        # Sign a sample event the way Meet Hour does and run it through the same receiver.
        sample = {"event_type": "join_meeting", "event_id": "evt_test_" + datetime.now().strftime("%H%M%S"), "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"), "data": {"meeting_id": "MH-TEST", "name": "Test participant"}}
        body = json.dumps(sample).encode()
        headers = {"X-Signature": compute_signature(body, cfg.webhook_secret)} if cfg.webhook_secret else {}
        result = receive_webhook(cfg, body, headers)
        page.flash("success" if result.status == 200 else "warning", "Test event sent", "Receiver answered HTTP {} (signature {}).".format(result.status, result.data["signature"]))
        return Redirect("/webhooks")
    if req.is_post and req.form.get("action") == "clear":
        store.webhook_events.clear()
        return Redirect("/webhooks")
    page.api.calls.extend(["pymeethour.verify_signature(raw_body, request.headers['X-Signature'], MEETHOUR_WEBHOOK_SECRET)", "pymeethour.parse_event(raw_body)"])
    return page.render("webhooks.html", receiver=req.base_url.rstrip("/") + WEBHOOK_PATH, events=list(store.webhook_events), has_secret=bool(cfg.webhook_secret))


def explorer(page: Page) -> Response:
    req = page.req
    groups: dict[str, list[Any]] = {}
    for endpoint in ENDPOINTS:
        groups.setdefault(endpoint.module, []).append(endpoint)
    name = req.form.get("endpoint") or req.arg("endpoint") or "getUserDetailsFromToken"
    endpoint = ENDPOINTS_BY_NAME.get(name) or ENDPOINTS_BY_NAME["getUserDetailsFromToken"]
    body_text = req.form.get("body") if req.is_post else pretty({f: "" for f in endpoint.required})
    response = None
    if req.is_post:
        try:
            body = json.loads(body_text or "{}")
            if not isinstance(body, dict):
                raise ValueError("The body must be a JSON object.")
        except ValueError as exc:
            page.alert("danger", "Invalid JSON", str(exc))
            body = None
        if body is not None:
            if endpoint.auth and not page.connected:
                page.alert("warning", "Not connected", "This endpoint needs an access token. Connect in Settings first; the request is sent without one.")
            result = page.api.call_endpoint(endpoint.name, body)
            last = page.api.session.exchanges[-1]["response"] if page.api.session.exchanges else {}
            response = {
                "ok": result.ok,
                "status": last.get("status", "–"),
                "message": result.message,
                "body": pretty(redact(result.data) if result.data is not None else last.get("body", last.get("error"))),
            }
    return page.render(
        "explorer.html", groups=groups, endpoint=endpoint, body_text=body_text, response=response,
        url=page.api.client.build_url(endpoint),
    )


# --------------------------------------------------------------------------------------------- routing

ROUTES: dict[str, tuple[str, Callable[[Page], Response]]] = {
    "/": ("home", home),
    "/settings": ("settings", settings),
    "/meetings": ("meetings", meetings),
    "/meetings/view": ("meetings", meeting_view),
    "/schedule": ("schedule", schedule),
    "/join": ("join", join),
    "/contacts": ("contacts", contacts),
    "/hosts": ("hosts", hosts),
    "/recordings": ("recordings", recordings),
    "/transcriptions": ("transcriptions", transcriptions),
    "/analytics": ("analytics", analytics),
    "/webinars": ("webinars", webinars),
    "/subscription": ("subscription", subscription),
    "/notifications": ("notifications", notifications),
    "/webhooks": ("webhooks", webhooks),
    "/explorer": ("explorer", explorer),
}


def dispatch(req: Request, config: Config, check_csrf: bool = True) -> Response:
    """Run the page at ``req.path``. Frameworks with their own CSRF protection (Django) pass ``check_csrf=False``."""
    path = req.path.rstrip("/") or "/"
    if path == WEBHOOK_PATH:
        if not req.is_post:
            return JsonResponse({"ok": False, "message": "Meet Hour posts webhook events here."}, 405)
        return receive_webhook(config, req.body, dict(req.headers))
    if path not in ROUTES:
        return Render("not_found.html", {"stack": config.stack, "nav": NAV, "active": "", "title": "Not found", "subtitle": "", "connected": bool(req.state.get("access_token")), "user_label": req.state.get("user_label", ""), "alerts": [], "api_calls": [], "last_exchange": "", "csrf_input": req.csrf_input, "query": {}}, 404)
    key, handler = ROUTES[path]
    page = Page(req, config, key)
    if req.is_post and check_csrf and not store.csrf_valid(req.state, req.form.get("csrf_token")):
        page.alert("danger", "The form expired", "Reload the page and try again.")
        req.method = "GET"
    return handler(page)
