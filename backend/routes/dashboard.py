from __future__ import annotations

from collections import Counter
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from database import get_db
from models import Host, Scan, SecurityAlert, Service
from scanner import get_nmap_status

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


def _latest_completed_scan(db: Session, mode: str) -> Scan | None:
    q = db.query(Scan).filter(Scan.status == "completed")
    if mode == "real":
        q = q.filter(Scan.is_demo.is_(False))
    elif mode == "demo":
        q = q.filter(Scan.is_demo.is_(True))
    return q.order_by(Scan.id.desc()).first()


@router.get("")
def get_dashboard_summary(
    mode: str = Query("auto", pattern="^(auto|real|demo)$"),
    db: Session = Depends(get_db),
):
    nmap_status = get_nmap_status()
    real_completed = _latest_completed_scan(db, "real")
    demo_completed = _latest_completed_scan(db, "demo")

    active_scan = (
        db.query(Scan)
        .filter(Scan.status.in_(["queued", "running"]))
        .order_by(Scan.id.desc())
        .first()
    )

    if mode == "real":
        selected_scan = real_completed
    elif mode == "demo":
        selected_scan = demo_completed
    else:
        # Prefer real scan results whenever real scans exist
        selected_scan = real_completed or demo_completed

    recent_scans_q = db.query(Scan)
    if mode == "real":
        recent_scans_q = recent_scans_q.filter(Scan.is_demo.is_(False))
    elif mode == "demo":
        recent_scans_q = recent_scans_q.filter(Scan.is_demo.is_(True))
    recent_scans = recent_scans_q.order_by(Scan.id.desc()).limit(6).all()

    completed_count_q = db.query(Scan).filter(Scan.status == "completed")
    if mode == "real":
        completed_count_q = completed_count_q.filter(Scan.is_demo.is_(False))
    elif mode == "demo":
        completed_count_q = completed_count_q.filter(Scan.is_demo.is_(True))
    scans_completed = completed_count_q.count()

    if not selected_scan:
        return {
            "has_data": False,
            "is_demo_data": False,
            "has_real_scans": real_completed is not None,
            "has_demo_scans": demo_completed is not None,
            "nmap": nmap_status,
            "active_scan": {
                "id": active_scan.id,
                "scan_uid": active_scan.scan_uid,
                "target": active_scan.target,
                "status": active_scan.status,
                "progress": active_scan.progress,
                "progress_message": active_scan.progress_message,
            }
            if active_scan
            else None,
            "stats": {
                "total_hosts_scanned": 0,
                "total_open_ports": 0,
                "services_detected": 0,
                "high_risk_services": 0,
                "scans_completed": scans_completed,
                "last_scan_timestamp": None,
            },
            "charts": {
                "open_ports_distribution": [],
                "services_distribution": [],
                "risk_classification": [],
                "host_discovery_overview": [],
            },
            "recent_scans": [],
            "security_alerts": [],
            "host_summary": [],
        }

    hosts = (
        db.query(Host)
        .filter(Host.scan_id == selected_scan.id)
        .order_by(Host.risk_score.desc(), Host.ip_address.asc())
        .all()
    )
    services = (
        db.query(Service)
        .filter(Service.scan_id == selected_scan.id, Service.state == "open")
        .all()
    )
    alerts = (
        db.query(SecurityAlert)
        .filter(SecurityAlert.scan_id == selected_scan.id)
        .order_by(SecurityAlert.id.desc())
        .all()
    )

    port_counts = Counter(f"{s.port}/{s.protocol}" for s in services)
    svc_counts = Counter(s.service_name for s in services)
    risk_counts = Counter(a.risk_level for a in alerts)

    high_risk_services = sum(
        1 for s in services if s.risk_level in ("Critical", "High")
    )

    risk_levels_order = ["Critical", "High", "Medium", "Low", "Informational"]
    risk_chart = [
        {"name": lvl, "value": risk_counts.get(lvl, 0)}
        for lvl in risk_levels_order
        if risk_counts.get(lvl, 0) > 0
    ]

    return {
        "has_data": True,
        "is_demo_data": selected_scan.is_demo,
        "has_real_scans": real_completed is not None,
        "has_demo_scans": demo_completed is not None,
        "selected_scan_id": selected_scan.id,
        "selected_scan_uid": selected_scan.scan_uid,
        "nmap": nmap_status,
        "active_scan": {
            "id": active_scan.id,
            "scan_uid": active_scan.scan_uid,
            "target": active_scan.target,
            "status": active_scan.status,
            "progress": active_scan.progress,
            "progress_message": active_scan.progress_message,
        }
        if active_scan
        else None,
        "stats": {
            "total_hosts_scanned": selected_scan.total_hosts,
            "total_open_ports": selected_scan.total_open_ports,
            "services_detected": selected_scan.total_services,
            "high_risk_services": high_risk_services,
            "scans_completed": scans_completed,
            "last_scan_timestamp": (
                selected_scan.completed_at or selected_scan.started_at
            ).isoformat(),
        },
        "charts": {
            "open_ports_distribution": [
                {"name": k, "count": v} for k, v in port_counts.most_common(10)
            ],
            "services_distribution": [
                {"name": k, "count": v} for k, v in svc_counts.most_common(8)
            ],
            "risk_classification": risk_chart,
            "host_discovery_overview": [
                {
                    "host": h.ip_address,
                    "hostname": h.hostname or h.ip_address,
                    "openPorts": h.open_ports_count,
                    "riskScore": h.risk_score,
                }
                for h in hosts
            ],
        },
        "recent_scans": [
            {
                "id": s.id,
                "scan_uid": s.scan_uid,
                "target": s.target,
                "scan_type": s.scan_type,
                "status": s.status,
                "is_demo": s.is_demo,
                "total_open_ports": s.total_open_ports,
                "risk_findings_count": s.risk_findings_count,
                "started_at": s.started_at.isoformat(),
                "completed_at": s.completed_at.isoformat() if s.completed_at else None,
            }
            for s in recent_scans
        ],
        "security_alerts": [
            {
                "id": a.id,
                "ip_address": a.ip_address,
                "port": a.port,
                "service_name": a.service_name,
                "risk_level": a.risk_level,
                "title": a.title,
                "reason": a.reason,
                "mitigation": a.mitigation,
                "is_demo": a.is_demo,
                "detected_at": a.detected_at.isoformat(),
            }
            for a in alerts[:8]
        ],
        "host_summary": [
            {
                "id": h.id,
                "ip_address": h.ip_address,
                "hostname": h.hostname,
                "status": h.status,
                "os_name": h.os_name,
                "open_ports_count": h.open_ports_count,
                "risk_score": h.risk_score,
                "highest_risk": h.highest_risk,
                "is_demo": h.is_demo,
            }
            for h in hosts
        ],
    }

