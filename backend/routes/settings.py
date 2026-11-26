from __future__ import annotations

import ipaddress
from fastapi import APIRouter, HTTPException

from config import load_allowed_config, save_allowed_config
from scanner import get_nmap_status
from schemas import ScannerSettingsSchema

router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("")
def get_settings():
    config = load_allowed_config()
    return {
        "scanner": config,
        "nmap": get_nmap_status(),
    }


@router.put("")
def update_settings(payload: ScannerSettingsSchema):
    cleaned_targets: list[str] = []
    for raw in payload.explicit_allowed_targets:
        entry = raw.strip()
        if not entry:
            continue
        try:
            net = ipaddress.ip_network(entry, strict=False)
            cleaned_targets.append(str(net))
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid IP or CIDR in allowlist: '{entry}'",
            ) from exc

    updated = save_allowed_config(
        {
            "allow_localhost": payload.allow_localhost,
            "allow_private_rfc1918": payload.allow_private_rfc1918,
            "explicit_allowed_targets": cleaned_targets,
            "blocked_public_by_default": payload.blocked_public_by_default,
            "scan_timeout_seconds": payload.scan_timeout_seconds,
            "max_targets_per_scan": payload.max_targets_per_scan,
            "default_scan_profile": payload.default_scan_profile,
        }
    )
    return {"scanner": updated, "nmap": get_nmap_status()}

