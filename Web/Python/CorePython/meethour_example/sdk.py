"""Builds a ``MeetHourClient`` per request and records what it sends for the "API calls on this page" panel."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from typing import Any

import requests
from pymeethour import (
    MeetHourApiError,
    MeetHourClient,
    MeetHourError,
    MeetHourNetworkError,
    MeetHourValidationError,
)

from .config import Config

SECRET_FIELDS = {
    "client_secret",
    "password",
    "refresh_token",
    "access_token",
    "jwt",
    "cpwd",
    "newpwd",
    "connewpwd",
    "token",
}


def redact(value: Any) -> Any:
    """Copy of ``value`` with secrets masked, so the page never prints them."""
    if isinstance(value, dict):
        return {
            k: ("•••" if k in SECRET_FIELDS and v else redact(v)) for k, v in value.items()
        }
    if isinstance(value, (list, tuple)):
        return [redact(v) for v in value]
    if isinstance(value, (bytes, bytearray)):
        return "<{} bytes>".format(len(value))  # a file upload's content
    return value


def _form_body(data: Any) -> Any:
    """multipart/form-data fields (sent as a list of pairs) shown as a dict; files appear as "(file)"."""
    if isinstance(data, (list, tuple)):
        return {str(k): v for k, v in data}
    return data or {}


class RecordingSession(requests.Session):
    """A ``requests.Session`` that keeps the last exchanges (secrets masked)."""

    def __init__(self) -> None:
        super().__init__()
        self.exchanges: list[dict[str, Any]] = []

    def request(self, method, url, *args, **kwargs):  # type: ignore[override]
        if kwargs.get("files"):
            kwargs_files = {name: "(file {})".format(part[0]) for name, part in kwargs["files"]}
        else:
            kwargs_files = None
        entry: dict[str, Any] = {
            "request": {
                "method": method,
                "url": url,
                "body": redact(kwargs.get("json") or kwargs.get("params") or _form_body(kwargs.get("data"))),
            }
        }
        if kwargs_files:
            entry["request"]["files"] = kwargs_files
        self.exchanges.append(entry)
        try:
            response = super().request(method, url, *args, **kwargs)
        except requests.RequestException as exc:
            entry["response"] = {"error": str(exc)}
            raise
        try:
            body: Any = redact(response.json())
        except ValueError:
            body = (response.text or "")[:4000]
        entry["response"] = {"status": response.status_code, "body": body}
        return response


@dataclass
class CallResult:
    ok: bool
    data: Any = None
    message: str = ""
    errors: dict[str, list[str]] = field(default_factory=dict)
    code: Any = None
    status: int | None = None

    @property
    def sdk_missing(self) -> bool:
        return self.code == "sdk_missing"

    @property
    def refused_by_plan(self) -> bool:
        """HTTP 403 / code 1181: the account's plan lacks the feature. Shown as a warning, not an error."""
        return self.status == 403 or str(self.code) in ("403", "1181")

    @property
    def not_deployed(self) -> bool:
        """HTTP 404 for the endpoint itself: the API server does not have this feature yet."""
        return self.status == 404

    def __bool__(self) -> bool:
        return self.ok


def _format_args(fields: dict[str, Any]) -> str:
    parts = []
    for key, value in redact(fields).items():
        text = json.dumps(value, ensure_ascii=False) if not isinstance(value, str) else repr(value)
        if len(text) > 60:
            text = text[:57] + "…"
        parts.append("{}={}".format(key, text))
    return ", ".join(parts)


def _field_errors(errors: Any) -> dict[str, list[str]]:
    if isinstance(errors, dict):
        return {
            str(k): [str(m) for m in (v if isinstance(v, list) else [v])] for k, v in errors.items()
        }
    return {}


def _message(value: Any) -> str:
    if isinstance(value, list):
        return " ".join(str(v) for v in value)
    if isinstance(value, dict):
        return " ".join(_message(v) for v in value.values())
    return str(value or "")


class Api:
    """One request's view of the SDK: a client bound to this browser's tokens, plus a call log."""

    def __init__(self, config: Config, state: dict[str, Any]) -> None:
        self.config = config
        self.state = state
        creds = state.get("creds") or {}
        self.session = RecordingSession()
        self.client = MeetHourClient(
            access_token=state.get("access_token"),
            refresh_token=state.get("refresh_token"),
            base_url=config.base_url,
            client_id=creds.get("client_id") or config.client_id or None,
            client_secret=creds.get("client_secret") or config.client_secret or None,
            session=self.session,
            timeout=20,
        )
        self.calls: list[str] = []

    @property
    def connected(self) -> bool:
        return bool(self.state.get("access_token"))

    def call(self, method: str, **fields: Any) -> CallResult:
        """Call ``client.<method>`` (e.g. ``"meetings.upcoming_meetings"``) and never raise."""
        fields = {k: v for k, v in fields.items() if v is not None}
        self.calls.append("client.{}({})".format(method, _format_args(fields)))
        target: Any = self.client
        try:
            for part in method.split("."):
                target = getattr(target, part)
        except AttributeError:
            # The page is written against a newer pymeethour; say so instead of calling the API another way.
            return CallResult(False, message="The installed pymeethour has no client.{}() yet. Upgrade pymeethour to use this.".format(method), code="sdk_missing")
        try:
            data = target(**fields)
        except MeetHourValidationError as exc:
            return CallResult(False, message="Missing required fields: " + ", ".join(exc.missing))
        except MeetHourApiError as exc:
            if exc.status == 401:
                self.state.pop("access_token", None)
            return CallResult(
                False,
                data=exc.body,
                message=_message(exc.message) or "The API refused the request (HTTP {}).".format(exc.status),
                errors=_field_errors(exc.errors),
                code=exc.code,
                status=exc.status,
            )
        except MeetHourNetworkError as exc:
            return CallResult(False, message="Could not reach {}: {}".format(self.config.base_url, exc.cause or exc))
        except MeetHourError as exc:
            return CallResult(False, message=str(exc))
        finally:
            self._save_tokens()
        return CallResult(True, data=data)

    def call_endpoint(self, name: str, body: dict[str, Any]) -> CallResult:
        """``client.call(name, body)``: any catalogue endpoint by name (API Explorer)."""
        self.calls.append("client.call({!r}, {})".format(name, json.dumps(redact(body))[:120]))
        try:
            return CallResult(True, data=self.client.call(name, body))
        except MeetHourValidationError as exc:
            return CallResult(False, message="Missing required fields: " + ", ".join(exc.missing))
        except MeetHourApiError as exc:
            return CallResult(False, data=exc.body, message=_message(exc.message), errors=_field_errors(exc.errors), code=exc.code, status=exc.status)
        except (MeetHourError, ValueError) as exc:
            return CallResult(False, message=str(exc))
        finally:
            self._save_tokens()

    def _save_tokens(self) -> None:
        # The SDK refreshes an expired token by itself; keep whatever it ends up with.
        if self.client.access_token and self.state.get("access_token"):
            self.state["access_token"] = self.client.access_token
        if self.client.stored_refresh_token:
            self.state["refresh_token"] = self.client.stored_refresh_token
