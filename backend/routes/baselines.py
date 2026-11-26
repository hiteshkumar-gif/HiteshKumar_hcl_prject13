from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from baseline import compare_scan_against_baseline, ensure_default_baseline
from database import get_db
from models import Baseline, BaselineRule, Scan
from schemas import BaselineComparisonRow, BaselineCreate, BaselineOut, BaselineUpdate

router = APIRouter(prefix="/api/baselines", tags=["Baselines"])


@router.get("", response_model=list[BaselineOut])
def list_baselines(db: Session = Depends(get_db)):
    ensure_default_baseline(db)
    return db.query(Baseline).order_by(Baseline.id.asc()).all()


@router.post("", response_model=BaselineOut)
def create_baseline(payload: BaselineCreate, db: Session = Depends(get_db)):
    baseline = Baseline(
        name=payload.name,
        target_host=payload.target_host.strip(),
        description=payload.description,
        is_active=payload.is_active,
    )
    db.add(baseline)
    db.flush()
    for r in payload.rules:
        db.add(BaselineRule(baseline_id=baseline.id, **r.model_dump()))
    db.commit()
    db.refresh(baseline)
    return baseline


@router.put("/{baseline_id}", response_model=BaselineOut)
def update_baseline(
    baseline_id: int, payload: BaselineUpdate, db: Session = Depends(get_db)
):
    baseline = db.query(Baseline).filter(Baseline.id == baseline_id).first()
    if not baseline:
        raise HTTPException(status_code=404, detail="Baseline not found")

    if payload.name is not None:
        baseline.name = payload.name
    if payload.target_host is not None:
        baseline.target_host = payload.target_host.strip()
    if payload.description is not None:
        baseline.description = payload.description
    if payload.is_active is not None:
        baseline.is_active = payload.is_active

    if payload.rules is not None:
        db.query(BaselineRule).filter(BaselineRule.baseline_id == baseline.id).delete()
        for r in payload.rules:
            db.add(BaselineRule(baseline_id=baseline.id, **r.model_dump()))

    db.commit()
    db.refresh(baseline)
    return baseline


@router.delete("/{baseline_id}")
def delete_baseline(baseline_id: int, db: Session = Depends(get_db)):
    baseline = db.query(Baseline).filter(Baseline.id == baseline_id).first()
    if not baseline:
        raise HTTPException(status_code=404, detail="Baseline not found")
    if baseline.target_host == "default":
        raise HTTPException(
            status_code=400, detail="Default baseline cannot be deleted; edit its rules instead."
        )
    db.delete(baseline)
    db.commit()
    return {"deleted": True, "baseline_id": baseline_id}


@router.get("/compare", response_model=list[BaselineComparisonRow])
def compare_baseline(
    scan_id: int | None = Query(None),
    baseline_id: int | None = Query(None),
    host: str | None = Query(None),
    mode: str = Query("auto", pattern="^(auto|real|demo)$"),
    db: Session = Depends(get_db),
):
    scan: Scan | None = None
    if scan_id is not None:
        scan = db.query(Scan).filter(Scan.id == scan_id).first()
    else:
        q = db.query(Scan).filter(Scan.status == "completed")
        if mode == "real":
            q = q.filter(Scan.is_demo.is_(False))
        elif mode == "demo":
            q = q.filter(Scan.is_demo.is_(True))
        else:
            real = q.filter(Scan.is_demo.is_(False)).order_by(Scan.id.desc()).first()
            scan = real or q.order_by(Scan.id.desc()).first()
            q = None
        if q is not None:
            scan = q.order_by(Scan.id.desc()).first()

    return compare_scan_against_baseline(
        db, scan=scan, baseline_id=baseline_id, host_filter=host
    )

