from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database import get_db
from demo_data import clear_demo_dataset, load_demo_dataset
from models import Host, Scan, SecurityAlert, Service
from scanner import SCAN_PROFILES, get_nmap_status, launch_scan, stop_active_scan
from schemas import ScanDetailOut, ScanOut, ScanStartRequest, ServiceOut
from security_validator import TargetValidationError

router = APIRouter(prefix="/api/scans", tags=["Scans"])


@router.get("/profiles")
def list_scan_profiles():
    return {
        "nmap": get_nmap_status(),
        "profiles": [
            {
                "id": key,
                "label": val["label"],
                "summary": val["summary"],
            }
            for key, val in SCAN_PROFILES.items()
        ],
    }


@router.post("/start", response_model=ScanOut)
def start_scan(payload: ScanStartRequest, db: Session = Depends(get_db)):
    try:
        scan = launch_scan(db, payload.target, payload.scan_type)
        return scan
    except TargetValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/demo/load", response_model=ScanOut)
def trigger_demo_load(db: Session = Depends(get_db)):
    return load_demo_dataset(db)


@router.delete("/demo/clear")
def trigger_demo_clear(db: Session = Depends(get_db)):
    removed = clear_demo_dataset(db)
    return {"removed_demo_scans": removed}


@router.get("", response_model=list[ScanOut])
def list_scans(
    include_demo: bool = Query(True),
    db: Session = Depends(get_db),
):
    q = db.query(Scan)
    if not include_demo:
        q = q.filter(Scan.is_demo.is_(False))
    return q.order_by(Scan.id.desc()).all()


@router.get("/{scan_id}", response_model=ScanDetailOut)
def get_scan_detail(scan_id: int, db: Session = Depends(get_db)):
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")

    hosts = db.query(Host).filter(Host.scan_id == scan.id).order_by(Host.ip_address).all()
    host_map = {h.id: h for h in hosts}
    services = (
        db.query(Service)
        .filter(Service.scan_id == scan.id)
        .order_by(Service.ip_address, Service.port)
        .all()
    )
    service_outs = [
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
    alerts = (
        db.query(SecurityAlert)
        .filter(SecurityAlert.scan_id == scan.id)
        .order_by(SecurityAlert.id.desc())
        .all()
    )

    return ScanDetailOut(
        **ScanOut.model_validate(scan).model_dump(),
        hosts=hosts,
        services=service_outs,
        alerts=alerts,
    )


@router.post("/{scan_id}/stop")
def stop_scan(scan_id: int, db: Session = Depends(get_db)):
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    stopped = stop_active_scan(scan_id)
    if not stopped and scan.status in ("queued", "running"):
        scan.status = "stopped"
        scan.progress_message = "Scan stopped by operator"
        db.commit()
        stopped = True
    return {"scan_id": scan_id, "stopped": stopped}


@router.delete("/{scan_id}")
def delete_scan(scan_id: int, db: Session = Depends(get_db)):
    scan = db.query(Scan).filter(Scan.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    if scan.status in ("queued", "running"):
        stop_active_scan(scan_id)
    db.delete(scan)
    db.commit()
    return {"deleted": True, "scan_id": scan_id}

