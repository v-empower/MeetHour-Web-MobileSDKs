"""Server-side state.

Credentials and tokens live in this process only. The browser holds nothing but a random session id cookie, so the
client secret and the password never reach it. Restarting the example forgets every session (reconnect in Settings).
Webhook events are process-wide: Meet Hour posts them without a browser session.
"""

from __future__ import annotations

import secrets
import threading
import time
from collections import deque
from typing import Any

COOKIE_NAME = "mh_sid"
SESSION_TTL = 8 * 60 * 60  # seconds without a request before a session is dropped

_lock = threading.Lock()
_sessions: dict[str, tuple[float, dict[str, Any]]] = {}

webhook_events: deque[dict[str, Any]] = deque(maxlen=50)


def get_session(sid: str | None) -> tuple[str, dict[str, Any], bool]:
    """Return ``(sid, state, is_new)``. A missing, unknown or expired id starts a new session."""
    now = time.time()
    with _lock:
        for key in [k for k, (seen, _) in _sessions.items() if now - seen > SESSION_TTL]:
            del _sessions[key]
        if sid and sid in _sessions:
            state = _sessions[sid][1]
            _sessions[sid] = (now, state)
            return sid, state, False
        sid = secrets.token_urlsafe(32)
        state: dict[str, Any] = {}
        _sessions[sid] = (now, state)
        return sid, state, True


def csrf_token(state: dict[str, Any]) -> str:
    token = state.get("_csrf")
    if not token:
        token = state["_csrf"] = secrets.token_urlsafe(24)
    return token


def csrf_valid(state: dict[str, Any], submitted: str | None) -> bool:
    token = state.get("_csrf")
    return bool(token and submitted and secrets.compare_digest(token, submitted))


def csrf_input(state: dict[str, Any]) -> str:
    return '<input type="hidden" name="csrf_token" value="{}">'.format(csrf_token(state))
