"""Django test client for the shared page tests (tests/test_pages.py)."""

import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(Path(__file__).resolve().parent)]
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "meethour.config.settings")

import django  # noqa: E402

django.setup()

from django.core.files.uploadedfile import SimpleUploadedFile  # noqa: E402
from django.test import Client as DjangoClient  # noqa: E402
from django.test.utils import setup_test_environment  # noqa: E402

setup_test_environment()


class Client:
    def __init__(self):
        self.client = DjangoClient()

    def get(self, path):
        r = self.client.get(path, follow=True)
        return r.status_code, r.content.decode(), dict(r.headers)

    def post(self, path, fields, files=None):
        data = {}
        for key, value in fields:
            data.setdefault(key, []).append(value)
        for name, (filename, content, content_type) in (files or {}).items():
            data[name] = SimpleUploadedFile(filename, content, content_type=content_type)
        r = self.client.post(path, data=data, follow=True)
        return r.status_code, r.content.decode(), dict(r.headers)


@pytest.fixture
def app():
    return Client()
