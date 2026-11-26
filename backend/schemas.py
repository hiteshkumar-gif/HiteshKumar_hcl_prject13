from __future__ import annotations

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator


ScanType = Literal["basic", "service_detection", "host_discovery"]
RiskLevel = Literal["Critical", "High", "Medium", "Low", "Informational"]


class ScanStartRequest(BaseModel):
    target: str = Field(..., min_length=1, max_length=128)
    scan_type: ScanType = "basic"

    @field_validator("target")
    @classmethod
    def strip_target(cls, v: str) -> str:
        return v.strip()


class ServiceOut(BaseModel):
    id: int
    scan_id: int
    host_id: int
    ip_address: str
    hostname: str | None = None
    port: int
    protocol: str
    state: str
    service_name: str
    product: str | None = None
    version: str | None = None
    extrainfo: str | None = None
    risk_level: str
    status: str
    is_demo: bool
    detected_at: datetime

    model_config = {"from_attributes": True}


class HostOut(BaseModel):
    id: int
    scan_id: int
    ip_address: str
    hostname: str | None = None
    mac_address: str | None = None
    vendor: str | None = None
    status: str
    os_name: str | None = None
    os_accuracy: int | None = None
    open_ports_count: int
    risk_score: int
    highest_risk: str
    is_demo: bool
    last_seen_at: datetime

    model_config = {"from_attributes": True}


class AlertOut(BaseModel):
    id: int
    scan_id: int
    host_id: int | None = None
    ip_address: str
    port: int | None = None
    protocol: str | None = None
    service_name: str
    risk_level: str
    rule_id: str
    title: str
    reason: str
    mitigation: str
    acknowledged: bool
    is_demo: bool
    detected_at: datetime

    model_config = {"from_attributes": True}


class ScanOut(BaseModel):
    id: int
    scan_uid: str
    target: str
    scan_type: str
    status: str
    progress: int
    progress_message: str
    is_demo: bool
    total_hosts: int
    hosts_up: int
    total_open_ports: int
    total_services: int
    risk_findings_count: int
    critical_count: int
    high_count: int
    medium_count: int
    low_count: int
    info_count: int
    command_summary: str
    error_message: str | None = None
    duration_seconds: int | None = None
    started_at: datetime
    completed_at: datetime | None = None

    model_config = {"from_attributes": True}


class ScanDetailOut(ScanOut):
    hosts: list[HostOut] = []
    services: list[ServiceOut] = []
    alerts: list[AlertOut] = []


class BaselineRuleIn(BaseModel):
    port: int = Field(..., ge=1, le=65535)
    protocol: Literal["tcp", "udp"] = "tcp"
    expected_service: str = Field(..., min_length=1, max_length=64)
    expected_state: Literal["open", "filtered", "closed"] = "open"
    review_required: bool = False
    notes: str | None = Field(default=None, max_length=500)


class BaselineRuleOut(BaselineRuleIn):
    id: int
    baseline_id: int

    model_config = {"from_attributes": True}


class BaselineCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    target_host: str = Field(default="default", min_length=1, max_length=64)
    description: str = Field(default="", max_length=500)
    is_active: bool = True
    rules: list[BaselineRuleIn] = []


class BaselineUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=128)
    target_host: str | None = Field(default=None, min_length=1, max_length=64)
    description: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None
    rules: list[BaselineRuleIn] | None = None


class BaselineOut(BaseModel):
    id: int
    name: str
    target_host: str
    description: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    rules: list[BaselineRuleOut] = []

    model_config = {"from_attributes": True}


class BaselineComparisonRow(BaseModel):
    host: str
    hostname: str | None = None
    port: int
    protocol: str
    expected_service: str | None = None
    detected_service: str | None = None
    detected_version: str | None = None
    status: Literal["Match", "Unexpected", "Missing", "Review Required"]
    risk_level: str
    recommendation: str
    baseline_name: str


class RiskPolicyRuleOut(BaseModel):
    id: int
    rule_key: str
    port: int | None = None
    service_pattern: str | None = None
    risk_level: str
    title: str
    reason: str
    mitigation: str
    enabled: bool
    flag_unapproved_ports: bool

    model_config = {"from_attributes": True}


class RiskPolicyRuleUpdate(BaseModel):
    risk_level: RiskLevel | None = None
    enabled: bool | None = None
    reason: str | None = None
    mitigation: str | None = None


class ScannerSettingsSchema(BaseModel):
    allow_localhost: bool = True
    allow_private_rfc1918: bool = True
    explicit_allowed_targets: list[str] = []
    blocked_public_by_default: bool = True
    scan_timeout_seconds: int = Field(default=120, ge=10, le=600)
    max_targets_per_scan: int = Field(default=64, ge=1, le=512)
    default_scan_profile: ScanType = "basic"

