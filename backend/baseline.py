from __future__ import annotations

from sqlalchemy.orm import Session

from models import Baseline, BaselineRule, Host, Scan, Service
from schemas import BaselineComparisonRow

DEFAULT_BASELINE_RULES = [
    {
        "port": 22,
        "protocol": "tcp",
        "expected_service": "ssh",
        "expected_state": "open",
        "review_required": True,
        "notes": "Authorized administrative SSH access; verify key-based auth policy.",
    },
    {
        "port": 80,
        "protocol": "tcp",
        "expected_service": "http",
        "expected_state": "open",
        "review_required": True,
        "notes": "Standard HTTP port; review whether HTTPS redirect is enforced.",
    },
    {
        "port": 443,
        "protocol": "tcp",
        "expected_service": "https",
        "expected_state": "open",
        "review_required": False,
        "notes": "Standard encrypted TLS web service.",
    },
]


def ensure_default_baseline(db: Session) -> Baseline:
    existing = db.query(Baseline).filter(Baseline.target_host == "default").first()
    if existing:
        return existing

    baseline = Baseline(
        name="Standard Authorized Lab Baseline",
        target_host="default",
        description="Intended baseline policy for authorized lab servers (SSH 22, HTTP 80, HTTPS 443).",
        is_active=True,
    )
    db.add(baseline)
    db.flush()

    for rule_data in DEFAULT_BASELINE_RULES:
        db.add(BaselineRule(baseline_id=baseline.id, **rule_data))

    db.commit()
    db.refresh(baseline)
    return baseline


def _services_match(expected: str, detected: str) -> bool:
    e = expected.strip().lower()
    d = (detected or "").strip().lower()
    if e == d:
        return True
    # Common Nmap aliases (e.g. https vs ssl/http or http-alt)
    if e == "https" and d in ("https", "ssl/http", "https-alt"):
        return True
    if e == "http" and d in ("http", "http-proxy"):
        return False if d == "http-proxy" else True
    return False


def compare_scan_against_baseline(
    db: Session,
    scan: Scan | None = None,
    baseline_id: int | None = None,
    host_filter: str | None = None,
) -> list[BaselineComparisonRow]:
    """Compare discovered host services against expected baseline rules."""
    ensure_default_baseline(db)

    if scan is None:
        return []

    hosts = db.query(Host).filter(Host.scan_id == scan.id, Host.status == "up").all()
    if host_filter:
        hosts = [h for h in hosts if h.ip_address == host_filter]

    explicit_baseline: Baseline | None = None
    if baseline_id is not None:
        explicit_baseline = db.query(Baseline).filter(Baseline.id == baseline_id).first()

    default_baseline = (
        db.query(Baseline)
        .filter(Baseline.is_active.is_(True), Baseline.target_host == "default")
        .first()
    )

    rows: list[BaselineComparisonRow] = []

    for host in hosts:
        baseline = explicit_baseline
        if baseline is None:
            baseline = (
                db.query(Baseline)
                .filter(Baseline.is_active.is_(True), Baseline.target_host == host.ip_address)
                .first()
            )
        if baseline is None:
            baseline = default_baseline
        if baseline is None:
            continue

        expected_map = {
            (r.port, r.protocol.lower()): r for r in baseline.rules
        }
        detected_services = (
            db.query(Service)
            .filter(Service.host_id == host.id, Service.state == "open")
            .all()
        )
        detected_map = {(s.port, s.protocol.lower()): s for s in detected_services}

        # Check detected services against baseline
        for (port, proto), svc in sorted(detected_map.items()):
            rule = expected_map.get((port, proto))
            version_str = " ".join(p for p in [svc.product, svc.version] if p) or None
            if rule is None:
                rows.append(
                    BaselineComparisonRow(
                        host=host.ip_address,
                        hostname=host.hostname,
                        port=port,
                        protocol=proto,
                        expected_service=None,
                        detected_service=svc.service_name,
                        detected_version=version_str,
                        status="Unexpected",
                        risk_level=svc.risk_level,
                        recommendation=(
                            f"Port {port}/{proto} ({svc.service_name}) is not in '{baseline.name}'. "
                            "Verify authorization or restrict/disable the service."
                        ),
                        baseline_name=baseline.name,
                    )
                )
            elif not _services_match(rule.expected_service, svc.service_name):
                rows.append(
                    BaselineComparisonRow(
                        host=host.ip_address,
                        hostname=host.hostname,
                        port=port,
                        protocol=proto,
                        expected_service=rule.expected_service,
                        detected_service=svc.service_name,
                        detected_version=version_str,
                        status="Review Required",
                        risk_level="High" if svc.risk_level in ("Critical", "High") else "Medium",
                        recommendation=(
                            f"Expected '{rule.expected_service}' on port {port}/{proto}, but detected "
                            f"'{svc.service_name}'. Confirm service identity and configuration."
                        ),
                        baseline_name=baseline.name,
                    )
                )
            elif rule.review_required or svc.risk_level in ("Critical", "High", "Medium"):
                rows.append(
                    BaselineComparisonRow(
                        host=host.ip_address,
                        hostname=host.hostname,
                        port=port,
                        protocol=proto,
                        expected_service=rule.expected_service,
                        detected_service=svc.service_name,
                        detected_version=version_str,
                        status="Review Required",
                        risk_level=svc.risk_level,
                        recommendation=rule.notes
                        or f"Verify access controls and transport security for {svc.service_name} on port {port}.",
                        baseline_name=baseline.name,
                    )
                )
            else:
                rows.append(
                    BaselineComparisonRow(
                        host=host.ip_address,
                        hostname=host.hostname,
                        port=port,
                        protocol=proto,
                        expected_service=rule.expected_service,
                        detected_service=svc.service_name,
                        detected_version=version_str,
                        status="Match",
                        risk_level="Informational",
                        recommendation="Service aligns with approved security baseline.",
                        baseline_name=baseline.name,
                    )
                )

        # Check missing expected services
        for (port, proto), rule in sorted(expected_map.items()):
            if (port, proto) not in detected_map:
                rows.append(
                    BaselineComparisonRow(
                        host=host.ip_address,
                        hostname=host.hostname,
                        port=port,
                        protocol=proto,
                        expected_service=rule.expected_service,
                        detected_service=None,
                        detected_version=None,
                        status="Missing",
                        risk_level="Low",
                        recommendation=(
                            f"Expected service '{rule.expected_service}' on port {port}/{proto} was not detected open. "
                            "Confirm whether the service is intentionally stopped or filtered."
                        ),
                        baseline_name=baseline.name,
                    )
                )

    return rows

