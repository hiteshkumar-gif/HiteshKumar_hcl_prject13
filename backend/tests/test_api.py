from __future__ import annotations

import os
import sys
from pathlib import Path

# Configure isolated test DB before importing app
TEST_DB = Path("/tmp/apsi_test.db")
if TEST_DB.exists():
    TEST_DB.unlink()
os.environ["APSI_DB_PATH"] = str(TEST_DB)

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import pytest
from fastapi.testclient import TestClient

from main import app
from scanner import _parse_nmap_xml
from security_validator import TargetValidationError, validate_scan_target


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    if TEST_DB.exists():
        TEST_DB.unlink()


def test_target_validation_security():
    # Allowed targets
    assert validate_scan_target("127.0.0.1").normalized_target == "127.0.0.1"
    assert validate_scan_target("localhost").normalized_target == "127.0.0.1"
    assert validate_scan_target("192.168.56.0/28").target_count == 14

    # Blocked public IPs
    with pytest.raises(TargetValidationError):
        validate_scan_target("8.8.8.8")

    # Blocked argument injection & shell metacharacters
    for bad in ("-sS 127.0.0.1", "127.0.0.1;rm -rf /", "127.0.0.1|whoami", "10.0.0.0/8"):
        with pytest.raises(TargetValidationError):
            validate_scan_target(bad)


def test_nmap_xml_parser():
    sample_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <nmaprun scanner="nmap">
      <host>
        <status state="up" reason="syn-ack"/>
        <address addr="127.0.0.1" addrtype="ipv4"/>
        <hostnames><hostname name="localhost" type="PTR"/></hostnames>
        <ports>
          <port protocol="tcp" portid="22">
            <state state="open"/>
            <service name="ssh" product="OpenSSH" version="9.6"/>
          </port>
        </ports>
      </host>
    </nmaprun>"""
    hosts = _parse_nmap_xml(sample_xml)
    assert len(hosts) == 1
    assert hosts[0]["ip_address"] == "127.0.0.1"
    assert hosts[0]["ports"][0]["port"] == 22
    assert hosts[0]["ports"][0]["product"] == "OpenSSH"


def test_empty_dashboard_and_demo_workflow(client: TestClient):
    res = client.get("/api/dashboard")
    assert res.status_code == 200
    assert res.json()["has_data"] is False

    # Public IP scan rejected with 400
    bad_scan = client.post("/api/scans/start", json={"target": "8.8.8.8", "scan_type": "basic"})
    assert bad_scan.status_code == 400

    # Load Demo Mode
    demo = client.post("/api/scans/demo/load")
    assert demo.status_code == 200
    demo_data = demo.json()
    assert demo_data["is_demo"] is True
    assert demo_data["total_hosts"] == 4
    assert demo_data["total_open_ports"] >= 10

    # Dashboard reflects demo dataset cleanly
    dash = client.get("/api/dashboard").json()
    assert dash["has_data"] is True
    assert dash["is_demo_data"] is True
    assert dash["stats"]["total_hosts_scanned"] == 4

    # Inventory & filtering
    svcs = client.get("/api/services", params={"port": 23}).json()
    assert len(svcs) == 1
    assert svcs[0]["service_name"] == "telnet"
    assert svcs[0]["risk_level"] == "High"

    # Host details
    host_detail = client.get("/api/hosts/192.168.56.20").json()
    assert host_detail["host"]["ip_address"] == "192.168.56.20"
    assert len(host_detail["alerts"]) >= 4

    # Baseline comparison
    comp = client.get("/api/baselines/compare").json()
    statuses = {r["status"] for r in comp}
    assert "Unexpected" in statuses
    assert "Match" in statuses or "Review Required" in statuses

    # Reports (PDF, CSV, JSON)
    pdf_res = client.get("/api/reports/pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:4] == b"%PDF"

    csv_res = client.get("/api/reports/csv")
    assert csv_res.status_code == 200
    assert "Host IP,Hostname,Port" in csv_res.text

    json_res = client.get("/api/reports/json")
    assert json_res.status_code == 200
    assert json_res.json()["data_source"] == "demo_dataset"

    # Baseline CRUD
    created_b = client.post(
        "/api/baselines",
        json={
            "name": "DB Node Policy",
            "target_host": "192.168.56.30",
            "description": "Strict DB node baseline",
            "is_active": True,
            "rules": [{"port": 22, "protocol": "tcp", "expected_service": "ssh"}],
        },
    )
    assert created_b.status_code == 200
    b_id = created_b.json()["id"]
    del_b = client.delete(f"/api/baselines/{b_id}")
    assert del_b.status_code == 200

