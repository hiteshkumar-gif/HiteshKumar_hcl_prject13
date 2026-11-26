from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from baseline import ensure_default_baseline
from models import Host, Scan, SecurityAlert, Service
from risk_engine import ensure_default_risk_policies, evaluate_scan_risks

SAMPLE_LAB_HOSTS = [
    {
        "ip_address": "192.168.56.10",
        "hostname": "lab-web-01.apsi.local",
        "mac_address": "08:00:27:4A:91:C2",
        "vendor": "Oracle VirtualBox NIC",
        "status": "up",
        "os_name": "Ubuntu 22.04 LTS (Linux 5.15)",
        "os_accuracy": 96,
        "ports": [
            {"port": 22, "protocol": "tcp", "state": "open", "service_name": "ssh", "product": "OpenSSH", "version": "8.9p1", "extrainfo": "Ubuntu Linux; protocol 2.0"},
            {"port": 80, "protocol": "tcp", "state": "open", "service_name": "http", "product": "nginx", "version": "1.18.0", "extrainfo": "Ubuntu"},
            {"port": 443, "protocol": "tcp", "state": "open", "service_name": "https", "product": "nginx", "version": "1.18.0", "extrainfo": "TLS 1.3"},
            {"port": 8080, "protocol": "tcp", "state": "open", "service_name": "http-proxy", "product": "Apache Tomcat", "version": "9.0.65", "extrainfo": "Staging admin console"},
        ],
    },
    {
        "ip_address": "192.168.56.20",
        "hostname": "lab-fileserver-02.apsi.local",
        "mac_address": "08:00:27:7B:12:4E",
        "vendor": "Oracle VirtualBox NIC",
        "status": "up",
        "os_name": "Windows Server 2019 / Samba Lab Node",
        "os_accuracy": 91,
        "ports": [
            {"port": 21, "protocol": "tcp", "state": "open", "service_name": "ftp", "product": "vsftpd", "version": "3.0.3", "extrainfo": "Anonymous login check required"},
            {"port": 23, "protocol": "tcp", "state": "open", "service_name": "telnet", "product": "Linux telnetd", "version": "0.17", "extrainfo": "Cleartext terminal"},
            {"port": 139, "protocol": "tcp", "state": "open", "service_name": "netbios-ssn", "product": "Samba smbd", "version": "4.13.17", "extrainfo": "Workgroup: LABNET"},
            {"port": 445, "protocol": "tcp", "state": "open", "service_name": "microsoft-ds", "product": "Samba smbd", "version": "4.13.17", "extrainfo": "SMB2/3"},
            {"port": 3389, "protocol": "tcp", "state": "open", "service_name": "ms-wbt-server", "product": "xrdp", "version": "0.9.17", "extrainfo": "Remote Desktop"},
        ],
    },
    {
        "ip_address": "192.168.56.30",
        "hostname": "lab-db-03.apsi.local",
        "mac_address": "08:00:27:9F:33:8A",
        "vendor": "Oracle VirtualBox NIC",
        "status": "up",
        "os_name": "Debian 12 Bookworm (Linux 6.1)",
        "os_accuracy": 95,
        "ports": [
            {"port": 22, "protocol": "tcp", "state": "open", "service_name": "ssh", "product": "OpenSSH", "version": "9.2p1", "extrainfo": "Debian-2"},
            {"port": 3306, "protocol": "tcp", "state": "open", "service_name": "mysql", "product": "MySQL", "version": "8.0.36", "extrainfo": "Lab analytics DB"},
            {"port": 5432, "protocol": "tcp", "state": "open", "service_name": "postgresql", "product": "PostgreSQL DB", "version": "15.6", "extrainfo": "Auth required"},
            {"port": 6379, "protocol": "tcp", "state": "open", "service_name": "redis", "product": "Redis key-value store", "version": "7.0.15", "extrainfo": "Protected-mode review"},
        ],
    },
    {
        "ip_address": "192.168.56.40",
        "hostname": "lab-bastion-04.apsi.local",
        "mac_address": "08:00:27:D4:08:55",
        "vendor": "Oracle VirtualBox NIC",
        "status": "up",
        "os_name": "Rocky Linux 9.3",
        "os_accuracy": 94,
        "ports": [
            {"port": 22, "protocol": "tcp", "state": "open", "service_name": "ssh", "product": "OpenSSH", "version": "8.7p1", "extrainfo": "Hardened bastion"},
            {"port": 443, "protocol": "tcp", "state": "open", "service_name": "https", "product": "Envoy Proxy", "version": "1.28.0", "extrainfo": "mTLS gateway"},
        ],
    },
]


def load_demo_dataset(db: Session) -> Scan:
    """Populate a clearly labeled Demo Mode dataset without touching real scan records."""
    ensure_default_baseline(db)
    ensure_default_risk_policies(db)

    # Clear existing demo scans first to avoid duplicate demo clutter
    db.query(Scan).filter(Scan.is_demo.is_(True)).delete(synchronize_session=False)
    db.commit()

    now = datetime.now(timezone.utc)
    scan = Scan(
        scan_uid="DEMO-2026-LAB01",
        target="192.168.56.0/24",
        scan_type="service_detection",
        status="completed",
        progress=100,
        progress_message="Demo Mode dataset loaded (simulated authorized lab snapshot)",
        is_demo=True,
        command_summary="DEMO DATASET — simulated service detection across 192.168.56.0/24",
        duration_seconds=18,
        started_at=now - timedelta(seconds=18),
        completed_at=now,
    )
    db.add(scan)
    db.flush()

    created_hosts: list[Host] = []
    created_services: list[Service] = []

    for hdata in SAMPLE_LAB_HOSTS:
        host = Host(
            scan_id=scan.id,
            ip_address=hdata["ip_address"],
            hostname=hdata["hostname"],
            mac_address=hdata["mac_address"],
            vendor=hdata["vendor"],
            status=hdata["status"],
            os_name=hdata["os_name"],
            os_accuracy=hdata["os_accuracy"],
            is_demo=True,
            last_seen_at=now,
        )
        db.add(host)
        db.flush()
        created_hosts.append(host)

        for pdata in hdata["ports"]:
            svc = Service(
                scan_id=scan.id,
                host_id=host.id,
                ip_address=host.ip_address,
                port=pdata["port"],
                protocol=pdata["protocol"],
                state=pdata["state"],
                service_name=pdata["service_name"],
                product=pdata["product"],
                version=pdata["version"],
                extrainfo=pdata["extrainfo"],
                is_demo=True,
                detected_at=now,
            )
            db.add(svc)
            db.flush()
            created_services.append(svc)

    alerts = evaluate_scan_risks(db, scan.id, created_hosts, created_services, is_demo=True)

    scan.total_hosts = len(created_hosts)
    scan.hosts_up = len(created_hosts)
    scan.total_open_ports = len(created_services)
    scan.total_services = len(created_services)
    scan.risk_findings_count = len(alerts)
    scan.critical_count = sum(1 for a in alerts if a.risk_level == "Critical")
    scan.high_count = sum(1 for a in alerts if a.risk_level == "High")
    scan.medium_count = sum(1 for a in alerts if a.risk_level == "Medium")
    scan.low_count = sum(1 for a in alerts if a.risk_level == "Low")
    scan.info_count = sum(1 for a in alerts if a.risk_level == "Informational")

    db.commit()
    db.refresh(scan)
    return scan


def clear_demo_dataset(db: Session) -> int:
    deleted = db.query(Scan).filter(Scan.is_demo.is_(True)).delete(synchronize_session=False)
    db.commit()
    return deleted

