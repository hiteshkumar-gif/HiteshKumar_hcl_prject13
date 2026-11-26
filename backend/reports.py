from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from baseline import compare_scan_against_baseline
from models import Host, Scan, SecurityAlert, Service


def generate_scan_pdf_bytes(db: Session, scan: Scan) -> bytes:
    """Build a polished PDF security assessment report for a completed scan."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=0.55 * inch,
        leftMargin=0.55 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title=f"APSI Security Report - {scan.scan_uid}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ApsiTitle",
        parent=styles["Heading1"],
        fontSize=19,
        leading=24,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "ApsiSubtitle",
        parent=styles["Normal"],
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#0284C7"),
        spaceAfter=14,
    )
    h2_style = ParagraphStyle(
        "ApsiH2",
        parent=styles["Heading2"],
        fontSize=13,
        leading=17,
        textColor=colors.HexColor("#0F172A"),
        spaceBefore=14,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "ApsiBody",
        parent=styles["Normal"],
        fontSize=9.2,
        leading=13,
        textColor=colors.HexColor("#1E293B"),
    )
    cell_style = ParagraphStyle(
        "ApsiCell",
        parent=styles["Normal"],
        fontSize=8,
        leading=10.5,
        textColor=colors.HexColor("#0F172A"),
    )

    hosts = db.query(Host).filter(Host.scan_id == scan.id).order_by(Host.ip_address).all()
    services = (
        db.query(Service)
        .filter(Service.scan_id == scan.id)
        .order_by(Service.ip_address, Service.port)
        .all()
    )
    alerts = (
        db.query(SecurityAlert)
        .filter(SecurityAlert.scan_id == scan.id)
        .order_by(SecurityAlert.id)
        .all()
    )
    baseline_rows = compare_scan_against_baseline(db, scan=scan)

    elements: list[Any] = []

    source_label = "DEMO MODE (Simulated Lab Dataset)" if scan.is_demo else "LIVE AUTHORIZED NMAP SCAN"
    scan_date = (scan.completed_at or scan.started_at).strftime("%Y-%m-%d %H:%M:%S UTC")

    elements.append(Paragraph("AUTHORIZED PORT AND SERVICE INVENTORY (APSI)", title_style))
    elements.append(
        Paragraph(
            f"Network Security & Baseline Compliance Assessment Report &bull; {source_label}",
            subtitle_style,
        )
    )

    # 1. Scan Summary Metadata Table
    elements.append(Paragraph("1. Scan Summary", h2_style))
    summary_data = [
        ["Scan ID", scan.scan_uid, "Scan Date", scan_date],
        ["Target Scope", scan.target, "Scan Profile", scan.scan_type.replace("_", " ").title()],
        ["Execution Status", scan.status.upper(), "Data Source", source_label],
        ["Hosts Discovered (Up)", f"{scan.hosts_up} / {scan.total_hosts}", "Open Ports / Services", str(scan.total_open_ports)],
        [
            "Risk Findings",
            f"{scan.risk_findings_count} total (Crit: {scan.critical_count}, High: {scan.high_count}, Med: {scan.medium_count}, Low: {scan.low_count})",
            "Duration",
            f"{scan.duration_seconds or 0} seconds",
        ],
    ]
    summary_table = Table(summary_data, colWidths=[1.35 * inch, 2.2 * inch, 1.35 * inch, 2.2 * inch])
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F1F5F9")),
                ("BACKGROUND", (2, 0), (2, -1), colors.HexColor("#F1F5F9")),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0F172A")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(summary_table)
    elements.append(Spacer(1, 8))

    # 2. Host Inventory
    elements.append(Paragraph("2. Host Inventory", h2_style))
    if hosts:
        host_rows = [["IP Address", "Hostname", "Status", "Operating System", "Open Ports", "Highest Risk"]]
        for h in hosts:
            host_rows.append(
                [
                    Paragraph(h.ip_address, cell_style),
                    Paragraph(h.hostname or "-", cell_style),
                    Paragraph(h.status.upper(), cell_style),
                    Paragraph(h.os_name or "Not fingerprinted", cell_style),
                    str(h.open_ports_count),
                    h.highest_risk,
                ]
            )
        ht = Table(host_rows, colWidths=[1.15 * inch, 1.55 * inch, 0.65 * inch, 1.85 * inch, 0.75 * inch, 1.15 * inch])
        ht.setStyle(_standard_table_style("#0F172A"))
        elements.append(ht)
    else:
        elements.append(Paragraph("No responsive hosts recorded for this scan.", body_style))

    # 3. Open Port & Service Detection Results
    elements.append(Paragraph("3. Open Port & Service Detection Inventory", h2_style))
    if services:
        svc_rows = [["Host IP", "Port/Proto", "State", "Service", "Product & Version", "Risk", "Status"]]
        for s in services[:150]:
            ver = " ".join(p for p in [s.product, s.version] if p) or "-"
            svc_rows.append(
                [
                    Paragraph(s.ip_address, cell_style),
                    f"{s.port}/{s.protocol}",
                    s.state,
                    Paragraph(s.service_name, cell_style),
                    Paragraph(ver, cell_style),
                    s.risk_level,
                    Paragraph(s.status, cell_style),
                ]
            )
        st = Table(svc_rows, colWidths=[1.05 * inch, 0.75 * inch, 0.55 * inch, 0.9 * inch, 1.85 * inch, 0.85 * inch, 1.15 * inch])
        st.setStyle(_standard_table_style("#0369A1"))
        elements.append(st)
    else:
        elements.append(Paragraph("No open ports detected during this scan.", body_style))

    # 4. Security Risk Analysis
    elements.append(Paragraph("4. Security Risk Analysis", h2_style))
    if alerts:
        alert_rows = [["Host / Port", "Risk", "Finding & Policy Reason", "Recommended Mitigation"]]
        for a in alerts[:100]:
            loc = f"{a.ip_address}:{a.port}" if a.port else a.ip_address
            alert_rows.append(
                [
                    Paragraph(f"<b>{loc}</b><br/>{a.service_name}", cell_style),
                    Paragraph(f"<b>{a.risk_level}</b>", cell_style),
                    Paragraph(f"<b>{a.title}</b><br/>{a.reason}", cell_style),
                    Paragraph(a.mitigation, cell_style),
                ]
            )
        at = Table(alert_rows, colWidths=[1.15 * inch, 0.8 * inch, 2.6 * inch, 2.55 * inch])
        at.setStyle(_standard_table_style("#991B1B"))
        elements.append(at)
    else:
        elements.append(Paragraph("No policy-based security risks were flagged.", body_style))

    # 5. Baseline Comparison
    elements.append(Paragraph("5. Intended Environment / Baseline Comparison", h2_style))
    if baseline_rows:
        b_rows = [["Host", "Port", "Expected", "Detected", "Status", "Recommendation"]]
        for r in baseline_rows[:120]:
            b_rows.append(
                [
                    Paragraph(r.host, cell_style),
                    f"{r.port}/{r.protocol}",
                    Paragraph(r.expected_service or "-", cell_style),
                    Paragraph(r.detected_service or "-", cell_style),
                    Paragraph(f"<b>{r.status}</b>", cell_style),
                    Paragraph(r.recommendation, cell_style),
                ]
            )
        bt = Table(b_rows, colWidths=[1.05 * inch, 0.65 * inch, 0.85 * inch, 0.85 * inch, 1.0 * inch, 2.7 * inch])
        bt.setStyle(_standard_table_style("#0F766E"))
        elements.append(bt)
    else:
        elements.append(Paragraph("No baseline comparison rows generated for this scan.", body_style))

    # 6. Security Recommendations & Conclusion
    elements.append(Paragraph("6. Security Recommendations & Conclusion", h2_style))
    unexpected_count = sum(1 for r in baseline_rows if r.status == "Unexpected")
    review_count = sum(1 for r in baseline_rows if r.status == "Review Required")
    missing_count = sum(1 for r in baseline_rows if r.status == "Missing")

    recommendations = [
        "1. Disable or replace cleartext management/transfer protocols (Telnet port 23, FTP port 21) with encrypted alternatives (SSH/SFTP).",
        "2. Restrict database ports (3306, 5432, 1433, 6379) and file-sharing services (SMB 445/139, RDP 3389) to authorized internal subnets or loopback interfaces.",
        "3. Reconcile baseline deviations immediately: review unexpected open ports and enforce documented firewall rules per host role.",
        "4. Schedule periodic authorized APSI baseline scans after maintenance windows to detect service drift early.",
    ]
    for rec in recommendations:
        elements.append(Paragraph(rec, body_style))
        elements.append(Spacer(1, 3))

    elements.append(Spacer(1, 6))
    conclusion = (
        f"<b>Conclusion:</b> The APSI assessment evaluated {scan.hosts_up} responsive host(s) across target "
        f"'{scan.target}', inventorying {scan.total_open_ports} open port(s) and flagging {scan.risk_findings_count} "
        f"policy finding(s). Baseline comparison recorded {unexpected_count} unexpected port(s), "
        f"{review_count} service(s) requiring review, and {missing_count} missing baseline service(s). "
        "Note: Policy flags indicate configuration or exposure review requirements rather than confirmed exploits."
    )
    elements.append(Paragraph(conclusion, body_style))

    doc.build(elements)
    return buffer.getvalue()


def _standard_table_style(header_hex: str) -> TableStyle:
    return TableStyle(
        [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(header_hex)),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 8.2),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("PADDING", (0, 0), (-1, -1), 4),
        ]
    )


def export_inventory_csv(services: list[Service], host_map: dict[int, Host]) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Host IP",
            "Hostname",
            "Port",
            "Protocol",
            "State",
            "Service Name",
            "Product",
            "Version",
            "Risk Level",
            "Status",
            "Data Source",
            "Detected At",
        ]
    )
    for s in services:
        host = host_map.get(s.host_id)
        writer.writerow(
            [
                s.ip_address,
                host.hostname if host and host.hostname else "",
                s.port,
                s.protocol,
                s.state,
                s.service_name,
                s.product or "",
                s.version or "",
                s.risk_level,
                s.status,
                "Demo Dataset" if s.is_demo else "Live Nmap Scan",
                s.detected_at.isoformat() if s.detected_at else "",
            ]
        )
    return output.getvalue()


def export_scan_json(db: Session, scan: Scan) -> str:
    hosts = db.query(Host).filter(Host.scan_id == scan.id).all()
    services = db.query(Service).filter(Service.scan_id == scan.id).all()
    alerts = db.query(SecurityAlert).filter(SecurityAlert.scan_id == scan.id).all()
    baseline = compare_scan_against_baseline(db, scan=scan)

    payload = {
        "project": "Authorized Port and Service Inventory (APSI)",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "data_source": "demo_dataset" if scan.is_demo else "live_nmap_scan",
        "scan": {
            "id": scan.id,
            "scan_uid": scan.scan_uid,
            "target": scan.target,
            "scan_type": scan.scan_type,
            "status": scan.status,
            "total_hosts": scan.total_hosts,
            "hosts_up": scan.hosts_up,
            "total_open_ports": scan.total_open_ports,
            "risk_findings_count": scan.risk_findings_count,
            "started_at": scan.started_at.isoformat(),
            "completed_at": scan.completed_at.isoformat() if scan.completed_at else None,
        },
        "hosts": [
            {
                "ip_address": h.ip_address,
                "hostname": h.hostname,
                "status": h.status,
                "os_name": h.os_name,
                "open_ports_count": h.open_ports_count,
                "highest_risk": h.highest_risk,
                "risk_score": h.risk_score,
            }
            for h in hosts
        ],
        "services": [
            {
                "ip_address": s.ip_address,
                "port": s.port,
                "protocol": s.protocol,
                "state": s.state,
                "service_name": s.service_name,
                "product": s.product,
                "version": s.version,
                "risk_level": s.risk_level,
                "status": s.status,
            }
            for s in services
        ],
        "alerts": [
            {
                "ip_address": a.ip_address,
                "port": a.port,
                "service_name": a.service_name,
                "risk_level": a.risk_level,
                "title": a.title,
                "reason": a.reason,
                "mitigation": a.mitigation,
                "detected_at": a.detected_at.isoformat(),
            }
            for a in alerts
        ],
        "baseline_comparison": [row.model_dump() for row in baseline],
    }
    return json.dumps(payload, indent=2)

