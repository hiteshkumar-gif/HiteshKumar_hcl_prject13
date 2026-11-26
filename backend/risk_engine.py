from __future__ import annotations

from typing import Any
from sqlalchemy.orm import Session

from models import Baseline, BaselineRule, RiskPolicyRule, SecurityAlert, Service, Host

RISK_RANK = {
    "Critical": 5,
    "High": 4,
    "Medium": 3,
    "Low": 2,
    "Informational": 1,
}

RISK_WEIGHT = {
    "Critical": 40,
    "High": 25,
    "Medium": 12,
    "Low": 5,
    "Informational": 0,
}

DEFAULT_RISK_POLICIES: list[dict[str, Any]] = [
    {
        "rule_key": "telnet_cleartext",
        "port": 23,
        "service_pattern": "telnet",
        "risk_level": "High",
        "title": "Unencrypted Telnet Service Detected",
        "reason": "Telnet transmits authentication credentials and session traffic in cleartext without encryption.",
        "mitigation": "Disable Telnet and migrate administrative access to SSH (port 22) with key-based authentication.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "ftp_cleartext",
        "port": 21,
        "service_pattern": "ftp",
        "risk_level": "Medium",
        "title": "Cleartext FTP Service Exposure",
        "reason": "FTP may transmit credentials and file payloads insecurely unless wrapped in explicit TLS (FTPS).",
        "mitigation": "Replace FTP with SFTP/SCP over SSH or enforce FTPS with TLS 1.2+ and restricted user accounts.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "smb_exposure",
        "port": 445,
        "service_pattern": "microsoft-ds|smb|netbios-ssn",
        "risk_level": "High",
        "title": "SMB File Sharing Exposure (Port 445)",
        "reason": "SMB services require strict network segmentation, SMBv1 disablement, and signing review to limit lateral movement.",
        "mitigation": "Restrict port 445 to internal management VLANs via host firewall, disable SMBv1, and enforce SMB signing.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "netbios_exposure",
        "port": 139,
        "service_pattern": "netbios-ssn",
        "risk_level": "Medium",
        "title": "Legacy NetBIOS Session Service (Port 139)",
        "reason": "NetBIOS over TCP/IP increases attack surface for legacy Windows file-sharing enumeration.",
        "mitigation": "Disable NetBIOS over TCP/IP if not required by legacy lab applications and filter port 139.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "rdp_access_review",
        "port": 3389,
        "service_pattern": "ms-wbt-server|rdp",
        "risk_level": "Medium",
        "title": "Remote Desktop Protocol (RDP) Exposed",
        "reason": "RDP access requires review of Network Level Authentication (NLA), MFA, and source IP allowlisting.",
        "mitigation": "Restrict port 3389 to bastion/VPN IPs, enable NLA, and enforce account lockout policies.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "ssh_access_review",
        "port": 22,
        "service_pattern": "ssh",
        "risk_level": "Low",
        "title": "SSH Administrative Service Review",
        "reason": "SSH is permitted for lab administration, but authentication hardening and access controls should be verified.",
        "mitigation": "Enforce key-based authentication, disable root password login, and restrict SSH to authorized lab subnets.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "http_unencrypted",
        "port": 80,
        "service_pattern": "http",
        "risk_level": "Low",
        "title": "Unencrypted HTTP Service Detected",
        "reason": "Port 80 serves traffic over plaintext HTTP; review whether HTTPS redirection (port 443) is required.",
        "mitigation": "Redirect HTTP traffic to HTTPS (TLS) for any interface handling authentication or sensitive lab data.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "mysql_db_exposure",
        "port": 3306,
        "service_pattern": "mysql",
        "risk_level": "High",
        "title": "MySQL Database Port Exposed",
        "reason": "Database services on port 3306 should only be bound to localhost or isolated application tiers.",
        "mitigation": "Bind MySQL to 127.0.0.1 or an internal backend subnet and require TLS client connections.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "postgres_db_exposure",
        "port": 5432,
        "service_pattern": "postgresql",
        "risk_level": "High",
        "title": "PostgreSQL Database Port Exposed",
        "reason": "PostgreSQL exposure beyond its intended application tier increases risk of unauthorized query attempts.",
        "mitigation": "Restrict pg_hba.conf and firewall rules to authorized application hosts only.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "mssql_db_exposure",
        "port": 1433,
        "service_pattern": "ms-sql",
        "risk_level": "High",
        "title": "Microsoft SQL Server Port Exposed",
        "reason": "SQL Server port 1433 should not be broadly reachable across lab user subnets.",
        "mitigation": "Isolate SQL Server behind an application VLAN and enforce encrypted connections.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "redis_unauth_risk",
        "port": 6379,
        "service_pattern": "redis",
        "risk_level": "Critical",
        "title": "Redis In-Memory Store Network Exposure",
        "reason": "Redis instances are frequently deployed without authentication by default and should never be broadly exposed.",
        "mitigation": "Bind Redis to localhost, enable ACL/requirepass authentication, and block external access to port 6379.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "vnc_remote_desktop",
        "port": 5900,
        "service_pattern": "vnc",
        "risk_level": "High",
        "title": "VNC Remote Display Service Exposed",
        "reason": "VNC protocols often lack strong transport encryption and expose graphical console access.",
        "mitigation": "Tunnel VNC over SSH or disable it when headless administration via SSH suffices.",
        "enabled": True,
        "flag_unapproved_ports": False,
    },
    {
        "rule_key": "unapproved_port_policy",
        "port": None,
        "service_pattern": None,
        "risk_level": "Medium",
        "title": "Unapproved Port Outside Security Baseline",
        "reason": "Detected an open port that is not defined in the active security baseline for this host.",
        "mitigation": "Verify business/lab justification for this service, add it to the approved baseline if authorized, or disable it.",
        "enabled": True,
        "flag_unapproved_ports": True,
    },
]


def ensure_default_risk_policies(db: Session) -> list[RiskPolicyRule]:
    existing = {r.rule_key: r for r in db.query(RiskPolicyRule).all()}
    created = False
    for policy in DEFAULT_RISK_POLICIES:
        if policy["rule_key"] not in existing:
            db.add(RiskPolicyRule(**policy))
            created = True
    if created:
        db.commit()
    return db.query(RiskPolicyRule).order_by(RiskPolicyRule.id.asc()).all()


def _get_approved_ports_for_host(db: Session, ip_address: str) -> set[tuple[int, str]]:
    baseline = (
        db.query(Baseline)
        .filter(Baseline.is_active.is_(True), Baseline.target_host == ip_address)
        .first()
    )
    if not baseline:
        baseline = (
            db.query(Baseline)
            .filter(Baseline.is_active.is_(True), Baseline.target_host == "default")
            .first()
        )
    if not baseline:
        return set()
    return {(rule.port, rule.protocol.lower()) for rule in baseline.rules}


def _match_policy_rule(
    rules: list[RiskPolicyRule], port: int, service_name: str
) -> RiskPolicyRule | None:
    svc_lower = (service_name or "").lower()
    for rule in rules:
        if not rule.enabled or rule.flag_unapproved_ports:
            continue
        if rule.port is not None and rule.port == port:
            return rule
        if rule.service_pattern:
            patterns = [p.strip().lower() for p in rule.service_pattern.split("|") if p.strip()]
            if any(p == svc_lower or (len(p) >= 3 and p in svc_lower) for p in patterns):
                return rule
    return None


def evaluate_scan_risks(db: Session, scan_id: int, hosts: list[Host], services: list[Service], is_demo: bool = False) -> list[SecurityAlert]:
    """Run policy-based risk analysis on discovered services and store alerts."""
    rules = ensure_default_risk_policies(db)
    unapproved_rule = next((r for r in rules if r.flag_unapproved_ports and r.enabled), None)

    host_by_id = {h.id: h for h in hosts}
    approved_cache: dict[str, set[tuple[int, str]]] = {}
    alerts: list[SecurityAlert] = []

    for svc in services:
        if svc.state != "open":
            continue

        if svc.ip_address not in approved_cache:
            approved_cache[svc.ip_address] = _get_approved_ports_for_host(db, svc.ip_address)
        approved_ports = approved_cache[svc.ip_address]

        matched_rule = _match_policy_rule(rules, svc.port, svc.service_name)
        is_approved = (svc.port, svc.protocol.lower()) in approved_ports if approved_ports else True

        chosen_risk = "Informational"
        if matched_rule:
            chosen_risk = matched_rule.risk_level
            alert = SecurityAlert(
                scan_id=scan_id,
                host_id=svc.host_id,
                ip_address=svc.ip_address,
                port=svc.port,
                protocol=svc.protocol,
                service_name=svc.service_name,
                risk_level=matched_rule.risk_level,
                rule_id=matched_rule.rule_key,
                title=matched_rule.title,
                reason=matched_rule.reason,
                mitigation=matched_rule.mitigation,
                is_demo=is_demo,
            )
            alerts.append(alert)
            db.add(alert)

        if not is_approved and unapproved_rule:
            # Elevate service status and record baseline deviation finding if not already higher
            if RISK_RANK.get(unapproved_rule.risk_level, 1) > RISK_RANK.get(chosen_risk, 1):
                chosen_risk = unapproved_rule.risk_level
            svc.status = "Unexpected"
            alert_unapproved = SecurityAlert(
                scan_id=scan_id,
                host_id=svc.host_id,
                ip_address=svc.ip_address,
                port=svc.port,
                protocol=svc.protocol,
                service_name=svc.service_name,
                risk_level=unapproved_rule.risk_level,
                rule_id=unapproved_rule.rule_key,
                title=f"Unexpected Service on Port {svc.port}/{svc.protocol}",
                reason=unapproved_rule.reason,
                mitigation=unapproved_rule.mitigation,
                is_demo=is_demo,
            )
            alerts.append(alert_unapproved)
            db.add(alert_unapproved)
        elif matched_rule and matched_rule.risk_level in ("Critical", "High", "Medium"):
            svc.status = "Review Required"
        elif is_approved and approved_ports:
            svc.status = "Approved"
        else:
            svc.status = "Active"

        svc.risk_level = chosen_risk

    # Roll up risk scores per host
    for host in hosts:
        host_services = [s for s in services if s.host_id == host.id and s.state == "open"]
        host.open_ports_count = len(host_services)
        host_alerts = [a for a in alerts if a.host_id == host.id]
        if host_alerts:
            top = max(host_alerts, key=lambda a: RISK_RANK.get(a.risk_level, 1))
            host.highest_risk = top.risk_level
            host.risk_score = min(100, sum(RISK_WEIGHT.get(a.risk_level, 0) for a in host_alerts))
        else:
            host.highest_risk = "Informational"
            host.risk_score = 0

    return alerts

