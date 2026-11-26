from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass

from config import load_allowed_config

FORBIDDEN_CHARS_RE = re.compile(r"[;&|`$><(){}*?!~\\\s]")


class TargetValidationError(ValueError):
    """Raised when a scan target fails syntax, safety, or authorization checks."""


@dataclass(frozen=True)
class ValidatedTarget:
    normalized_target: str
    is_cidr: bool
    target_count: int
    matched_policy: str


def _parse_network(value: str) -> ipaddress.IPv4Network | ipaddress.IPv6Network:
    try:
        return ipaddress.ip_network(value, strict=False)
    except ValueError as exc:
        raise TargetValidationError(
            f"Invalid IP address or CIDR subnet '{value}'. Use IPv4/IPv6 (e.g., 127.0.0.1 or 192.168.56.0/24)."
        ) from exc


def validate_scan_target(raw_target: str) -> ValidatedTarget:
    """Validate and authorize a scan target against strict lab security policies."""
    if not raw_target or not raw_target.strip():
        raise TargetValidationError("Scan target cannot be empty.")

    target = raw_target.strip()
    if target.startswith("-"):
        raise TargetValidationError("Target cannot begin with '-' (argument injection blocked).")

    if FORBIDDEN_CHARS_RE.search(target):
        raise TargetValidationError(
            "Target contains forbidden characters or whitespace. Provide a single IP or CIDR range."
        )

    # Support 'localhost' keyword safely by normalizing to 127.0.0.1
    if target.lower() == "localhost":
        target = "127.0.0.1"

    network = _parse_network(target)
    is_cidr = "/" in target

    config = load_allowed_config()
    max_targets = int(config.get("max_targets_per_scan", 64))

    # Calculate host count
    if network.version == 4:
        if network.prefixlen <= 30:
            host_count = max(1, network.num_addresses - 2)
        else:
            host_count = network.num_addresses
    else:
        host_count = network.num_addresses

    if host_count > max_targets:
        raise TargetValidationError(
            f"Target range expands to {host_count} hosts, exceeding maximum target limit ({max_targets})."
        )

    # Check explicit allowlist first
    explicit_entries = config.get("explicit_allowed_targets", [])
    for entry in explicit_entries:
        try:
            allowed_net = ipaddress.ip_network(str(entry).strip(), strict=False)
        except ValueError:
            continue
        if network.version == allowed_net.version and network.subnet_of(allowed_net):
            normalized = str(network.network_address) if not is_cidr and network.prefixlen in (32, 128) else str(network)
            return ValidatedTarget(
                normalized_target=normalized,
                is_cidr=is_cidr,
                target_count=host_count,
                matched_policy=f"Explicitly allowlisted ({allowed_net})",
            )

    # Check localhost policy
    if config.get("allow_localhost", True) and network.is_loopback:
        normalized = str(network.network_address) if not is_cidr and network.prefixlen in (32, 128) else str(network)
        return ValidatedTarget(
            normalized_target=normalized,
            is_cidr=is_cidr,
            target_count=host_count,
            matched_policy="Authorized localhost loopback",
        )

    # Check private RFC1918 / ULA policy
    if config.get("allow_private_rfc1918", True):
        if network.is_private and not network.is_multicast and not network.is_unspecified:
            normalized = str(network.network_address) if not is_cidr and network.prefixlen in (32, 128) else str(network)
            return ValidatedTarget(
                normalized_target=normalized,
                is_cidr=is_cidr,
                target_count=host_count,
                matched_policy="Authorized private RFC1918 lab range",
            )

    if config.get("blocked_public_by_default", True):
        raise TargetValidationError(
            f"Target '{target}' is not authorized. Public IP addresses and unapproved networks are blocked by policy. "
            "Add authorized lab ranges in Settings or allowed_targets.json."
        )

    raise TargetValidationError(f"Target '{target}' did not match any authorized lab network policy.")

