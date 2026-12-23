"""Flask test client for the shared page tests (tests/test_pages.py)."""

import io
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(Path(__file__).resolve().parent)]

from app import app as flask_app  # noqa: E402


class Client:
    def __init__(self):
        self.client = flask_app.test_client()

    def get(self, path):
        r = self.client.get(path, follow_redirects=True)
        return r.status_code, r.get_data(as_text=True), dict(r.headers)

    def post(self, path, fields, files=None):
        data = {}
        for key, value in fields:
            data.setdefault(key, []).append(value)
        for name, (filename, content, _type) in (files or {}).items():
            data[name] = (io.BytesIO(content), filename)
        r = self.client.post(path, data=data, follow_redirects=True, content_type="multipart/form-data" if files else None)
        return r.status_code, r.get_data(as_text=True), dict(r.headers)


@pytest.fixture
def app():
    return Client()
