"""Helpers for reading Meet Hour responses, whose list keys differ from endpoint to endpoint."""

from __future__ import annotations

import json
from typing import Any, Iterable


def find_list(data: Any, *keys: str) -> list[dict[str, Any]]:
    """The first list of objects under one of ``keys`` (searched one level deep too), else any list of objects."""
    if isinstance(data, list):
        return [d for d in data if isinstance(d, dict)]
    if not isinstance(data, dict):
        return []
    for scope in (data, data.get("data") if isinstance(data.get("data"), dict) else None):
        if not scope:
            continue
        for key in keys:
            value = scope.get(key)
            if isinstance(value, list):
                return [d for d in value if isinstance(d, dict)]
            if isinstance(value, dict):
                inner = value.get("data")
                if isinstance(inner, list):
                    return [d for d in inner if isinstance(d, dict)]
    for value in data.values():
        if isinstance(value, list) and value and all(isinstance(v, dict) for v in value):
            return value
    return []


def deep_get(data: Any, *keys: str, default: Any = None) -> Any:
    """First non-empty value of any of ``keys`` anywhere in ``data`` (breadth-first)."""
    queue: list[Any] = [data]
    while queue:
        node = queue.pop(0)
        if isinstance(node, dict):
            for key in keys:
                if node.get(key) not in (None, "", [], {}):
                    return node[key]
            queue.extend(v for v in node.values() if isinstance(v, (dict, list)))
        elif isinstance(node, list):
            queue.extend(v for v in node if isinstance(v, (dict, list)))
    return default


def first(item: dict[str, Any] | None, *keys: str, default: Any = "") -> Any:
    if not isinstance(item, dict):
        return default
    for key in keys:
        if item.get(key) not in (None, ""):
            return item[key]
    return default


def as_dict(value: Any) -> dict[str, Any]:
    """Meeting settings arrive as an object or as a JSON string."""
    if isinstance(value, dict):
        return value
    if isinstance(value, str) and value.strip().startswith("{"):
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, dict) else {}
        except ValueError:
            return {}
    return {}


def flag(settings: dict[str, Any], *names: str) -> bool | None:
    """Read an on/off setting under any of ``names`` (any case). ``None`` when absent."""
    lowered = {str(k).lower(): v for k, v in settings.items()}
    for name in names:
        if name.lower() in lowered:
            value = lowered[name.lower()]
            return str(value).lower() not in ("0", "false", "", "none", "off")
    return None


def to_int(value: Any, default: int = 0) -> int:
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return default


def pages(total_pages: Any, page: int) -> dict[str, Any]:
    total = max(to_int(total_pages, 1), 1)
    return {"page": page, "total": total, "prev": page - 1 if page > 1 else None, "next": page + 1 if page < total else None}


def pretty(value: Any) -> str:
    return json.dumps(value, indent=2, ensure_ascii=False, default=str)


def chunks(items: Iterable[Any], size: int) -> list[list[Any]]:
    out: list[list[Any]] = []
    for item in items:
        if not out or len(out[-1]) >= size:
            out.append([])
        out[-1].append(item)
    return out
