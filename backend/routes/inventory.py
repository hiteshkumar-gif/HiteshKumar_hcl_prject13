from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database import get_db
from models import Host, Scan, SecurityAlert, Service
from schemas import AlertOut, HostOut, ScanOut, ServiceOut

router = APIRouter(prefix="/api", tags=["Inventory"])


def _latest_scan_id(db: Session, mode: str) -> int | None:
    q = db.query(Scan).filter(Scan.status == "completed")
    if mode == "real":
        q = q.filter(Scan.is_demo.is_(False))
    elif mode == "demo":
        q = q.filter(Scan.is_demo.is_(True))
    real = q.filter(Scan.is_demo.is_(False)).order_by(Scan.id.desc()).first() if mode == "auto" else None
    if real:
        return real.id
    latest = q.order_by(Scan.id.desc()).first()
    return latest.id if latest else None


@router.get("/hosts", response_model=list[HostOut])
def list_hosts(
    scan_id: int | None = Query(None),
    mode: str = Query("auto", pattern="^(auto|real|demo|all)$"),
    db: Session = Depends(get_db),
):
    q = db.query(Host)
    if scan_id is not None:
        q = q.filter(Host.scan_id == scan_id)
    elif mode != "all":
        latest_id = _latest_scan_id(db, mode)
        if latest_id is None:
            return []
        q = q.filter(Host.scan_id == latest_id)
    return q.order_by(Host.risk_score.desc(), Host.ip_address.asc()).all()


@router.get("/hosts/{ip_address}")
def get_host_detail(
    ip_address: str,
    scan_id: int | None = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(Host).filter(Host.ip_address == ip_address)
    if scan_id is not None:
        q = q.filter(Host.scan_id == scan_id)
    host = q.order_by(Host.id.desc()).first()
    if not host:
        raise HTTPException(status_code=404, detail=f"Host '{ip_address}' not found in inventory")

    services = (
        db.query(Service)
        .filter(Service.host_id == host.id)
        .order_by(Service.port.asc())
        .all()
    )
    alerts = (
        db.query(SecurityAlert)
        .filter(SecurityAlert.host_id == host.id)
        .order_by(SecurityAlert.id.desc())
        .all()
    )
    history_hosts = (
        db.query(Host)
        .filter(Host.ip_address == ip_address)
        .order_by(Host.id.desc())
        .limit(15)
        .all()
    )
    scan_ids = [h.scan_id for h in history_hosts]
    scans = (
        db.query(Scan)
        .filter(Scan.id.in_(scan_ids))
        .order_by(Scan.id.desc())
        .all()
        if scan_ids
        else []
    )

    return {
        "host": HostOut.model_validate(host),
        "services": [
            ServiceOut(
                id=s.id,
                scan_id=s.scan_id,
                host_id=s.host_id,
                ip_address=s.ip_address,
                hostname=host.hostname,
                port=s.port,
                protocol=s.protocol,
                state=s.state,
                service_name=s.service_name,
                product=s.product,
                version=s.version,
                extrainfo=s.extrainfo,
                risk_level=s.risk_level,
                status=s.status,
                is_demo=s.is_demo,
                detected_at=s.detected_at,
            )
            for s in services
        ],
        "alerts": [AlertOut.model_validate(a) for a in alerts],
        "scan_history": [ScanOut.model_validate(sc) for sc in scans],
    }


@router.get("/services", response_model=list[ServiceOut])
def list_services(
    scan_id: int | None = Query(None),
    host: str | None = Query(None),
    port: int | None = Query(None),
    service: str | None = Query(None),
    risk_level: str | None = Query(None),
    mode: str = Query("auto", pattern="^(auto|real|demo|all)$"),
    db: Session = Depends(get_db),
):
    q = db.query(Service)
    if scan_id is not None:
        q = q.filter(Service.scan_id == scan_id)
    elif mode != "all":
        latest_id = _latest_scan_id(db, mode)
        if latest_id is None:
            return []
        q = q.filter(Service.scan_id == latest_id)

    if host:
        q = q.filter(Service.ip_address.ilike(f"%{host.strip()}%"))
    if port is not None:
        q = q.filter(Service.port == port)
    if service:
        q = q.filter(Service.service_name.ilike(f"%{service.strip()}%"))
    if risk_level and risk_level != "All":
        q = q.filter(Service.risk_level == risk_level)

    services = q.order_by(Service.ip_address.asc(), Service.port.asc()).all()
    host_ids = {s.host_id for s in services}
    hosts = db.query(Host).filter(Host.id.in_(host_ids)).all() if host_ids else []
    host_map = {h.id: h for h in hosts}

    return [
        ServiceOut(
            id=s.id,
            scan_id=s.scan_id,
            host_id=s.host_id,
            ip_address=s.ip_address,
            hostname=host_map[s.host_id].hostname if s.host_id in host_map else None,
            port=s.port,
            protocol=s.protocol,
            state=s.state,
            service_name=s.service_name,
            product=s.product,
            version=s.version,
            extrainfo=s.extrainfo,
            risk_level=s.risk_level,
            status=s.status,
            is_demo=s.is_demo,
            detected_at=s.detected_at,
        )
        for s in services
    ]

