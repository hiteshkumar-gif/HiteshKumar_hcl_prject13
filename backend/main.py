from __future__ import annotations

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from baseline import ensure_default_baseline
from database import Base, SessionLocal, engine
from risk_engine import ensure_default_risk_policies
from routes import alerts, baselines, dashboard, inventory, reports, scans, settings
from scanner import get_nmap_status


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        ensure_default_baseline(db)
        ensure_default_risk_policies(db)
    yield


app = FastAPI(
    title="Authorized Port and Service Inventory (APSI) API",
    description=(
        "Cybersecurity network inventory, authorized Nmap scanning, policy-based risk analysis, "
        "and baseline compliance platform."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dashboard.router)
app.include_router(scans.router)
app.include_router(inventory.router)
app.include_router(alerts.router)
app.include_router(baselines.router)
app.include_router(reports.router)
app.include_router(settings.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "APSI Backend",
        "nmap": get_nmap_status(),
    }

