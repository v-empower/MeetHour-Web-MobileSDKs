"""Configuration from the environment (and a ``.env`` file next to the example)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


@dataclass(frozen=True)
class Config:
    stack: str
    client_id: str = ""
    client_secret: str = ""
    username: str = ""
    password: str = ""
    api_key: str = ""
    base_url: str = "https://api.meethour.io"
    webhook_secret: str = ""
    conference_domain: str = "meethour.io"
    api_release: str = "v2.4.6"

    @property
    def has_credentials(self) -> bool:
        return bool(self.client_id and self.client_secret and self.username and self.password)


def load_config(stack: str, env_file: str | os.PathLike[str] | None = None) -> Config:
    """Read ``MEETHOUR_*`` settings. Values already in the environment win over the ``.env`` file."""
    if env_file is None:
        env_file = Path.cwd() / ".env"
    load_dotenv(env_file, override=False)

    def env(name: str, default: str = "") -> str:
        return (os.environ.get(name) or default).strip()

    return Config(
        stack=stack,
        client_id=env("MEETHOUR_CLIENT_ID"),
        client_secret=env("MEETHOUR_CLIENT_SECRET"),
        username=env("MEETHOUR_USERNAME"),
        password=env("MEETHOUR_PASSWORD"),
        api_key=env("MEETHOUR_API_KEY"),
        base_url=env("MEETHOUR_BASE_URL", "https://api.meethour.io").rstrip("/"),
        webhook_secret=env("MEETHOUR_WEBHOOK_SECRET"),
        conference_domain=env("MEETHOUR_CONFERENCE_DOMAIN", "meethour.io"),
        api_release=env("MEETHOUR_API_RELEASE", "v2.4.6"),
    )
