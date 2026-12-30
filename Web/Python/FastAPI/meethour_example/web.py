"""The small request/response vocabulary shared by the three framework adapters."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping


class Form:
    """Submitted form fields. Every field may repeat (``attend``, ``weekly_days``...)."""

    def __init__(self, data: Mapping[str, Iterable[str]] | None = None) -> None:
        self._data: dict[str, list[str]] = {k: [str(v) for v in vs] for k, vs in (data or {}).items()}

    def get(self, name: str, default: str = "") -> str:
        values = self._data.get(name)
        return values[0].strip() if values else default

    def getlist(self, name: str) -> list[str]:
        return [v.strip() for v in self._data.get(name, []) if v.strip()]

    def checked(self, name: str) -> bool:
        return self.get(name) not in ("", "0", "false", "off")

    def __contains__(self, name: str) -> bool:
        return name in self._data


@dataclass
class Upload:
    filename: str
    content: bytes


@dataclass
class Request:
    method: str
    path: str
    query: Mapping[str, str]
    form: Form
    state: dict[str, Any]
    """Server-side state of this browser session (see :mod:`meethour_example.state`)."""
    base_url: str
    """Scheme and host the browser used, e.g. ``http://localhost:8000``."""
    csrf_input: str = ""
    """Hidden CSRF field markup the framework wants in every form."""
    files: Mapping[str, Upload] = field(default_factory=dict)
    headers: Mapping[str, str] = field(default_factory=dict)
    body: bytes = b""

    @property
    def is_post(self) -> bool:
        return self.method.upper() == "POST"

    def arg(self, name: str, default: str = "") -> str:
        return (self.query.get(name) or default).strip()


@dataclass
class Render:
    template: str
    context: dict[str, Any]
    status: int = 200


@dataclass
class Redirect:
    location: str


@dataclass
class JsonResponse:
    data: Any
    status: int = 200


@dataclass
class Download:
    """A file for the browser to save (``Content-Disposition: attachment``)."""

    filename: str
    content: bytes
    content_type: str = "application/octet-stream"


Response = Render | Redirect | JsonResponse | Download
