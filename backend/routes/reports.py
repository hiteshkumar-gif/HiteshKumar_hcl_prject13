from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from database import get_db
from models import Host, Scan, Service
from reports import export_inventory_csv, export_scan_json, generate_scan_pdf_bytes

router = APIRouter(prefix="/api/reports", tags=["Reports & Exports"])


def _resolve_scan(db: Session, scan_id: int | None) -> Scan:
    if scan_id is not None:
        scan = db.query(Scan).filter(Scan.id == scan_id).first()
    else:
        scan = (
            db.query(Scan)
            .filter(Scan.status == "completed", Scan.is_demo.is_(False))
            .order_by(Scan.id.desc())
            .first()
        ) or (
            db.query(Scan)
            .filter(Scan.status == "completed")
            .order_by(Scan.id.desc())
            .first()
        )
    if not scan:
        raise HTTPException(
            status_code=404,
            detail="No completed scan found to generate report. Run a scan or load Demo Mode first.",
        )
    return scan


@router.get("/pdf")
def download_pdf_report(scan_id: int | None = Query(None), db: Session = Depends(get_db)):
    scan = _resolve_scan(db, scan_id)
    pdf_bytes = generate_scan_pdf_bytes(db, scan)
    filename = f"APSI_Report_{scan.scan_uid}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/csv")
def download_inventory_csv(scan_id: int | None = Query(None), db: Session = Depends(get_db)):
    scan = _resolve_scan(db, scan_id)
    services = (
        db.query(Service)
        .filter(Service.scan_id == scan.id)
        .order_by(Service.ip_address, Service.port)
        .all()
    )
    hosts = db.query(Host).filter(Host.scan_id == scan.id).all()
    host_map = {h.id: h for h in hosts}
    csv_text = export_inventory_csv(services, host_map)
    filename = f"APSI_Inventory_{scan.scan_uid}.csv"
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/json")
def download_scan_json(scan_id: int | None = Query(None), db: Session = Depends(get_db)):
    scan = _resolve_scan(db, scan_id)
    json_text = export_scan_json(db, scan)
    filename = f"APSI_Export_{scan.scan_uid}.json"
    return Response(
        content=json_text,
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

