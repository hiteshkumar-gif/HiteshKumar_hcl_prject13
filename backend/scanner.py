from __future__ import annotations

import os
import shutil
import subprocess
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from defusedxml import ElementTree as ET

from config import load_allowed_config
from database import SessionLocal
from models import Host, Scan, Service
from risk_engine import RISK_RANK, evaluate_scan_risks
from security_validator import ValidatedTarget, validate_scan_target

# Strictly allowlisted Nmap profiles — never accepts user-supplied CLI flags.
SCAN_PROFILES: dict[str, dict[str, Any]] = {
    "basic": {
        "label": "Basic Port Scan",
        "args": ["-sT", "-T4", "--top-ports", "100", "--open", "-Pn", "--stats-every", "2s", "-oX", "-"],
        "summary": "nmap -sT -T4 --top-ports 100 --open -Pn",
    },
    "service_detection": {
        "label": "Service Detection Scan",
        "args": ["-sT", "-sV", "--version-intensity", "5", "-T4", "--top-ports", "200", "-Pn", "--stats-every", "2s", "-oX", "-"],
        "summary": "nmap -sT -sV --version-intensity 5 -T4 --top-ports 200 -Pn",
    },
    "host_discovery": {
        "label": "Lab Host Discovery",
        "args": ["-sn", "-T4", "--stats-every", "2s", "-oX", "-"],
        "summary": "nmap -sn -T4",
    },
}

_ACTIVE_LOCK = threading.Lock()
_ACTIVE_SCANS: dict[int, dict[str, Any]] = {}


def find_nmap_binary() -> str | None:
    """Locate Nmap executable safely on standard system paths."""
    found = shutil.which("nmap")
    if found:
        return found
    for candidate in (
        "/opt/homebrew/bin/nmap",
        "/usr/local/bin/nmap",
        "/usr/bin/nmap",
        r"C:\Program Files (x86)\Nmap\nmap.exe",
        r"C:\Program Files\Nmap\nmap.exe",
    ):
        if Path(candidate).exists():
            return candidate
    return None


def get_nmap_status() -> dict[str, Any]:
    nmap_bin = find_nmap_binary()
    version_text = None
    if nmap_bin:
        try:
            res = subprocess.run(
                [nmap_bin, "--version"],
                capture_output=True,
                text=True,
                timeout=5,
                shell=False,
            )
            if res.returncode == 0:
                first_line = (res.stdout or "").strip().splitlines()
                version_text = first_line[0] if first_line else "Nmap detected"
        except Exception:
            version_text = "Nmap binary located"
    return {
        "installed": nmap_bin is not None,
        "binary_path": nmap_bin,
        "version": version_text,
    }


def stop_active_scan(scan_id: int) -> bool:
    with _ACTIVE_LOCK:
        entry = _ACTIVE_SCANS.get(scan_id)
        if not entry:
            return False
        entry["stopped"] = True
        proc: subprocess.Popen[str] | None = entry.get("process")
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
        return True


def _parse_nmap_xml(xml_output: str) -> list[dict[str, Any]]:
    """Safely parse Nmap XML output using defusedxml."""
    if not xml_output or "<nmaprun" not in xml_output:
        return []
    # Trim any non-XML noise before <?xml or <nmaprun
    start_idx = xml_output.find("<?xml")
    if start_idx == -1:
        start_idx = xml_output.find("<nmaprun")
    if start_idx > 0:
        xml_output = xml_output[start_idx:]

    root = ET.fromstring(xml_output)
    parsed_hosts: list[dict[str, Any]] = []

    for host_el in root.findall("host"):
        status_el = host_el.find("status")
        state = status_el.attrib.get("state", "down") if status_el is not None else "down"

        ip_address = None
        mac_address = None
        vendor = None
        for addr_el in host_el.findall("address"):
            addr_type = addr_el.attrib.get("addrtype", "")
            if addr_type in ("ipv4", "ipv6") and not ip_address:
                ip_address = addr_el.attrib.get("addr")
            elif addr_type == "mac":
                mac_address = addr_el.attrib.get("addr")
                vendor = addr_el.attrib.get("vendor")

        if not ip_address:
            continue

        hostname = None
        hostnames_el = host_el.find("hostnames")
        if hostnames_el is not None:
            hn_el = hostnames_el.find("hostname")
            if hn_el is not None:
                hostname = hn_el.attrib.get("name")

        os_name = None
        os_accuracy = None
        os_el = host_el.find("os")
        if os_el is not None:
            osmatch = os_el.find("osmatch")
            if osmatch is not None:
                os_name = osmatch.attrib.get("name")
                acc = osmatch.attrib.get("accuracy")
                if acc and acc.isdigit():
                    os_accuracy = int(acc)

        ports_list: list[dict[str, Any]] = []
        ports_el = host_el.find("ports")
        if ports_el is not None:
            for port_el in ports_el.findall("port"):
                port_id = int(port_el.attrib.get("portid", "0"))
                protocol = port_el.attrib.get("protocol", "tcp")
                pstate_el = port_el.find("state")
                pstate = pstate_el.attrib.get("state", "open") if pstate_el is not None else "open"

                svc_el = port_el.find("service")
                svc_name = "unknown"
                product = None
                version = None
                extrainfo = None
                if svc_el is not None:
                    svc_name = svc_el.attrib.get("name", "unknown")
                    product = svc_el.attrib.get("product")
                    version = svc_el.attrib.get("version")
                    extrainfo = svc_el.attrib.get("extrainfo")

                ports_list.append(
                    {
                        "port": port_id,
                        "protocol": protocol,
                        "state": pstate,
                        "service_name": svc_name,
                        "product": product,
                        "version": version,
                        "extrainfo": extrainfo,
                    }
                )

        parsed_hosts.append(
            {
                "ip_address": ip_address,
                "hostname": hostname,
                "mac_address": mac_address,
                "vendor": vendor,
                "status": state,
                "os_name": os_name,
                "os_accuracy": os_accuracy,
                "ports": ports_list,
            }
        )

    return parsed_hosts


def _execute_nmap_background(scan_id: int, validated: ValidatedTarget, scan_type: str) -> None:
    db = SessionLocal()
    start_ts = time.monotonic()
    try:
        scan = db.query(Scan).filter(Scan.id == scan_id).first()
        if not scan:
            return

        nmap_bin = find_nmap_binary()
        if not nmap_bin:
            scan.status = "failed"
            scan.progress = 0
            scan.progress_message = "Nmap executable not found"
            scan.error_message = (
                "Nmap is not installed or not found on PATH. Install Nmap (e.g. 'brew install nmap' on macOS) "
                "or load Demo Mode to explore sample security findings."
            )
            scan.completed_at = datetime.now(timezone.utc)
            db.commit()
            return

        profile = SCAN_PROFILES[scan_type]
        config = load_allowed_config()
        timeout_sec = int(config.get("scan_timeout_seconds", 120))

        cmd = [nmap_bin, *profile["args"], "--", validated.normalized_target]

        scan.status = "running"
        scan.progress = 10
        scan.progress_message = f"Running {profile['label']} on {validated.normalized_target}..."
        db.commit()

        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            shell=False,
        )

        with _ACTIVE_LOCK:
            _ACTIVE_SCANS[scan_id] = {"process": proc, "stopped": False}

        # Poll process and track timeout/stop cleanly
        stdout_chunks: list[str] = []
        stderr_chunks: list[str] = []

        def _read_stream(stream, sink: list[str]) -> None:
            for line in iter(stream.readline, ""):
                sink.append(line)
                if "<taskprogress" in line and "percent=" in line:
                    try:
                        pct_str = line.split('percent="')[1].split('"')[0]
                        pct = max(12, min(92, int(float(pct_str))))
                        with SessionLocal() as prog_db:
                            s = prog_db.query(Scan).filter(Scan.id == scan_id).first()
                            if s and s.status == "running":
                                s.progress = pct
                                s.progress_message = f"Scanning {validated.normalized_target} ({pct}%)..."
                                prog_db.commit()
                    except Exception:
                        pass
            stream.close()

        t_out = threading.Thread(target=_read_stream, args=(proc.stdout, stdout_chunks), daemon=True)
        t_err = threading.Thread(target=_read_stream, args=(proc.stderr, stderr_chunks), daemon=True)
        t_out.start()
        t_err.start()

        timed_out = False
        while proc.poll() is None:
            elapsed = time.monotonic() - start_ts
            if elapsed > timeout_sec:
                timed_out = True
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
                break
            time.sleep(0.4)

        t_out.join(timeout=3)
        t_err.join(timeout=3)

        with _ACTIVE_LOCK:
            was_stopped = bool(_ACTIVE_SCANS.get(scan_id, {}).get("stopped"))
            _ACTIVE_SCANS.pop(scan_id, None)

        db.refresh(scan)
        duration = max(1, int(time.monotonic() - start_ts))

        if was_stopped:
            scan.status = "stopped"
            scan.progress_message = "Scan stopped by operator"
            scan.duration_seconds = duration
            scan.completed_at = datetime.now(timezone.utc)
            db.commit()
            return

        if timed_out:
            scan.status = "failed"
            scan.progress_message = "Scan timed out"
            scan.error_message = f"Scan exceeded configured timeout of {timeout_sec} seconds."
            scan.duration_seconds = duration
            scan.completed_at = datetime.now(timezone.utc)
            db.commit()
            return

        xml_out = "".join(stdout_chunks)
        err_out = "".join(stderr_chunks).strip()

        if proc.returncode != 0 and "<nmaprun" not in xml_out:
            scan.status = "failed"
            scan.progress_message = "Nmap execution failed"
            scan.error_message = err_out or f"Nmap exited with code {proc.returncode}"
            scan.duration_seconds = duration
            scan.completed_at = datetime.now(timezone.utc)
            db.commit()
            return

        parsed_hosts = _parse_nmap_xml(xml_out)
        created_hosts: list[Host] = []
        created_services: list[Service] = []

        for hdata in parsed_hosts:
            host = Host(
                scan_id=scan.id,
                ip_address=hdata["ip_address"],
                hostname=hdata["hostname"],
                mac_address=hdata["mac_address"],
                vendor=hdata["vendor"],
                status=hdata["status"],
                os_name=hdata["os_name"],
                os_accuracy=hdata["os_accuracy"],
                is_demo=False,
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
                    is_demo=False,
                )
                db.add(svc)
                db.flush()
                created_services.append(svc)

        alerts = evaluate_scan_risks(db, scan.id, created_hosts, created_services, is_demo=False)

        open_services = [s for s in created_services if s.state == "open"]
        scan.total_hosts = len(created_hosts)
        scan.hosts_up = sum(1 for h in created_hosts if h.status == "up")
        scan.total_open_ports = len(open_services)
        scan.total_services = len(open_services)
        scan.risk_findings_count = len(alerts)
        scan.critical_count = sum(1 for a in alerts if a.risk_level == "Critical")
        scan.high_count = sum(1 for a in alerts if a.risk_level == "High")
        scan.medium_count = sum(1 for a in alerts if a.risk_level == "Medium")
        scan.low_count = sum(1 for a in alerts if a.risk_level == "Low")
        scan.info_count = sum(1 for a in alerts if a.risk_level == "Informational")
        scan.status = "completed"
        scan.progress = 100
        scan.progress_message = f"Completed: {scan.hosts_up} host(s) up, {scan.total_open_ports} open port(s)"
        scan.duration_seconds = duration
        scan.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        db.rollback()
        scan = db.query(Scan).filter(Scan.id == scan_id).first()
        if scan:
            scan.status = "failed"
            scan.progress_message = "Internal scanner error"
            scan.error_message = str(exc)
            scan.completed_at = datetime.now(timezone.utc)
            db.commit()
    finally:
        with _ACTIVE_LOCK:
            _ACTIVE_SCANS.pop(scan_id, None)
        db.close()


def launch_scan(db: Session, raw_target: str, scan_type: str) -> Scan:
    """Validate target and spawn a background Nmap scan job."""
    if scan_type not in SCAN_PROFILES:
        raise ValueError(f"Unsupported scan profile: {scan_type}")

    validated = validate_scan_target(raw_target)
    profile = SCAN_PROFILES[scan_type]

    count = db.query(Scan).count() + 1
    scan_uid = f"SCN-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{count:04d}"

    scan = Scan(
        scan_uid=scan_uid,
        target=validated.normalized_target,
        scan_type=scan_type,
        status="queued",
        progress=5,
        progress_message=f"Queued ({validated.matched_policy})",
        is_demo=False,
        command_summary=f"{profile['summary']} {validated.normalized_target}",
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)

    worker = threading.Thread(
        target=_execute_nmap_background,
        args=(scan.id, validated, scan_type),
        daemon=True,
    )
    worker.start()
    return scan

