from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database import get_db
from models import RiskPolicyRule, Scan, SecurityAlert
from risk_engine import ensure_default_risk_policies
from schemas import AlertOut, RiskPolicyRuleOut, RiskPolicyRuleUpdate

router = APIRouter(prefix="/api/alerts", tags=["Security Alerts"])


@router.get("", response_model=list[AlertOut])
def list_alerts(
    scan_id: int | None = Query(None),
    risk_level: str | None = Query(None),
    host: str | None = Query(None),
    mode: str = Query("auto", pattern="^(auto|real|demo|all)$"),
    db: Session = Depends(get_db),
):
    q = db.query(SecurityAlert)
    if scan_id is not None:
        q = q.filter(SecurityAlert.scan_id == scan_id)
    elif mode != "all":
        scan_q = db.query(Scan).filter(Scan.status == "completed")
        if mode == "real":
            scan_q = scan_q.filter(Scan.is_demo.is_(False))
        elif mode == "demo":
            scan_q = scan_q.filter(Scan.is_demo.is_(True))
        else:
            real = scan_q.filter(Scan.is_demo.is_(False)).order_by(Scan.id.desc()).first()
            if real:
                q = q.filter(SecurityAlert.scan_id == real.id)
                scan_q = None
        if scan_q is not None:
            latest = scan_q.order_by(Scan.id.desc()).first()
            if not latest:
                return []
            q = q.filter(SecurityAlert.scan_id == latest.id)

    if risk_level and risk_level != "All":
        q = q.filter(SecurityAlert.risk_level == risk_level)
    if host:
        q = q.filter(SecurityAlert.ip_address.ilike(f"%{host.strip()}%"))

    return q.order_by(SecurityAlert.id.desc()).all()


@router.post("/{alert_id}/acknowledge", response_model=AlertOut)
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)):
    alert = db.query(SecurityAlert).filter(SecurityAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged = not alert.acknowledged
    db.commit()
    db.refresh(alert)
    return alert


@router.get("/policies", response_model=list[RiskPolicyRuleOut])
def list_risk_policies(db: Session = Depends(get_db)):
    return ensure_default_risk_policies(db)


@router.patch("/policies/{rule_id}", response_model=RiskPolicyRuleOut)
def update_risk_policy(
    rule_id: int, payload: RiskPolicyRuleUpdate, db: Session = Depends(get_db)
):
    ensure_default_risk_policies(db)
    rule = db.query(RiskPolicyRule).filter(RiskPolicyRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Risk policy rule not found")
    if payload.risk_level is not None:
        rule.risk_level = payload.risk_level
    if payload.enabled is not None:
        rule.enabled = payload.enabled
    if payload.reason is not None:
        rule.reason = payload.reason
    if payload.mitigation is not None:
        rule.mitigation = payload.mitigation
    db.commit()
    db.refresh(rule)
    return rule

