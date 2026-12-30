"""FastAPI TestClient for the shared page tests (tests/test_pages.py)."""

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(Path(__file__).resolve().parent)]

from main import app as fastapi_app  # noqa: E402


class Client:
    def __init__(self):
        self.client = TestClient(fastapi_app)

    def get(self, path):
        r = self.client.get(path)
        return r.status_code, r.text, dict(r.headers)

    def post(self, path, fields, files=None):
        data = {}
        for key, value in fields:
            data.setdefault(key, []).append(value)
        r = self.client.post(path, data=data, files=files or None)
        return r.status_code, r.text, dict(r.headers)


@pytest.fixture
def app():
    return Client()
