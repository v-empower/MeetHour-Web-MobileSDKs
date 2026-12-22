"""A stand-in for ``pymeethour.MeetHourClient`` that records calls instead of making HTTP requests."""

from __future__ import annotations

from typing import Any

MISSING = object()  # a response value meaning "this pymeethour has no such method"


class FakeClient:
    calls: list[tuple[str, dict[str, Any]]] = []
    responses: dict[str, Any] = {}

    def __init__(self, access_token: str | None = None, **options: Any) -> None:
        self.access_token = access_token
        self.stored_refresh_token = options.get("refresh_token")

    @classmethod
    def reset(cls) -> None:
        cls.calls = []
        cls.responses = {}

    def __getattr__(self, module: str) -> "_Module":
        if module.startswith("__"):
            raise AttributeError(module)
        return _Module(self, module)

    def call(self, name: str, body: dict[str, Any] | None = None) -> Any:
        return _Module(self, "call").__getattr__(name)(**(body or {}))

    def build_url(self, endpoint: Any) -> str:
        return "https://api.example.test/api/v1.2/" + endpoint.path


class _Module:
    def __init__(self, client: FakeClient, name: str) -> None:
        self._client, self._name = client, name

    def __getattr__(self, method: str):
        key = "{}.{}".format(self._name, method)
        response = FakeClient.responses.get(key, {"success": True, "message": "OK"})
        if response is MISSING:
            raise AttributeError(method)

        def run(**fields: Any) -> Any:
            FakeClient.calls.append((key, fields))
            value = response(fields) if callable(response) else response
            if isinstance(value, Exception):
                raise value
            if key == "auth.login":
                self._client.access_token = value["access_token"]
            return value

        return run


def calls_to(method: str) -> list[dict[str, Any]]:
    return [fields for name, fields in FakeClient.calls if name == method]
