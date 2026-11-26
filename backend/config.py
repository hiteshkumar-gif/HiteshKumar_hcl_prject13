from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("APSI_DB_PATH", str(BASE_DIR / "apsi.db")))
ALLOWED_TARGETS_FILE = Path(
    os.getenv("APSI_ALLOWED_TARGETS_FILE", str(BASE_DIR / "allowed_targets.json"))
)

DEFAULT_ALLOWED_CONFIG: dict[str, Any] = {
    "allow_localhost": True,
    "allow_private_rfc1918": True,
    "explicit_allowed_targets": [
        "127.0.0.1",
        "::1",
        "192.168.56.0/24",
        "10.0.2.0/24",
    ],
    "blocked_public_by_default": True,
    "scan_timeout_seconds": 120,
    "max_targets_per_scan": 64,
    "default_scan_profile": "basic",
}


def load_allowed_config() -> dict[str, Any]:
    if not ALLOWED_TARGETS_FILE.exists():
        save_allowed_config(DEFAULT_ALLOWED_CONFIG)
        return dict(DEFAULT_ALLOWED_CONFIG)
    try:
        with ALLOWED_TARGETS_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        merged = dict(DEFAULT_ALLOWED_CONFIG)
        merged.update(data)
        return merged
    except Exception:
        return dict(DEFAULT_ALLOWED_CONFIG)


def save_allowed_config(config: dict[str, Any]) -> dict[str, Any]:
    merged = dict(DEFAULT_ALLOWED_CONFIG)
    merged.update(config)
    ALLOWED_TARGETS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with ALLOWED_TARGETS_FILE.open("w", encoding="utf-8") as fh:
        json.dump(merged, fh, indent=2)
    return merged

