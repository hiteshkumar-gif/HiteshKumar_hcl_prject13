# AUTHORIZED PORT AND SERVICE INVENTORY (APSI)

**Domain:** Cybersecurity / Network Security  
**Objective:** Inventory hosts, open ports, running services, and service versions inside an authorized lab using an approved network scanner (Nmap), compare observed state against a configurable security baseline, and flag potentially unexpected, unencrypted, or risky services through policy-driven analysis.

---

## 1. Project Overview

**Authorized Port and Service Inventory (APSI)** is a full-stack cybersecurity monitoring and network inventory platform built with **Next.js (TypeScript, Tailwind CSS, Recharts, Framer Motion)** and **Python FastAPI + SQLAlchemy + SQLite + Nmap**.

Unlike naive port scanners that blindly flag every open port as "vulnerable," APSI enforces strict **authorized target governance** (allowing only localhost, RFC1918 private lab ranges, and explicitly allowlisted CIDRs), executes **non-privileged, allowlisted Nmap scan profiles** via a hardened subprocess wrapper (no shell execution), evaluates findings against a **configurable security policy engine**, and compares live discoveries against an **Intended Environment Security Baseline**.

---

## 2. Key Objectives

1. **Authorized Scope Enforcement:** Prevent accidental or unauthorized scanning of public internet IPs by validating IPv4/IPv6/CIDR targets on both frontend and backend against `backend/allowed_targets.json`.
2. **Accurate Port & Service Discovery:** Execute Nmap TCP connect, service/version detection (`-sV`), and host discovery (`-sn`) profiles safely and parse XML output with `defusedxml`.
3. **Policy-Based Risk Classification:** Classify detected services (`Critical`, `High`, `Medium`, `Low`, `Informational`) based on configurable rules (e.g., Telnet, FTP, SMB, RDP, SSH, HTTP, Databases, Redis, and unapproved ports) with clear reasons and mitigations.
4. **Baseline Drift Detection:** Compare actual scan results against per-host or default expected baselines (`Match`, `Unexpected`, `Missing`, `Review Required`).
5. **Auditability & Formal Reporting:** Persist every scan, host, service, and alert in SQLite and export formal **PDF assessment reports**, **CSV inventories**, and **JSON snapshots**.
6. **Accessible Demo Mode:** Allow instant exploration of the full SOC dashboard, charts, baseline comparison, and PDF reporting even when Nmap is not installed—strictly labeled as **Demo Dataset**.

---

## 3. Features

- **SOC Security Dashboard:** 5 animated KPI cards, 4 interactive Recharts visualizations (Open Ports Distribution, Services Distribution, Risk Classification, Host Discovery Overview), Recent Scans, Security Alerts, Host Summary, and Auto/Live/Demo mode switcher.
- **Hardened Network Scanner:** Target IP/CIDR validation, safe scan profile selector (`Basic Port Scan`, `Service Detection Scan`, `Lab Host Discovery`), live progress polling, Scan Stop capability, and structured results table.
- **Host Inventory & Dedicated Host Details Page:** OS fingerprint (when permitted), open ports, service versions, host risk score, port severity chart, risk findings, and host-specific scan history.
- **Service Inventory:** Searchable, sortable table with Host, Port, Service, and Risk Level filters plus CSV and JSON exports.
- **Risk Analysis & Security Alerts:** Policy-driven alerts with Reason, Recommended Mitigation, Detection Timestamp, and Alert Acknowledgement.
- **Baseline Comparison:** Editable baseline rules (e.g., `22/tcp ssh`, `80/tcp http`, `443/tcp https`) persisted in SQLite with real-time drift classification.
- **Scan History & Formal Reports:** Persistent scan records, detail preview, safe deletion confirmation dialog, and one-click PDF/CSV/JSON report generation.
- **Settings & Governance:** Configurable scan timeout, maximum target limit, explicit allowlist (`allowed_targets.json`), and risk policy rule toggles.

---

## 4. Technologies Used

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Lucide Icons, Recharts, Framer Motion |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, ReportLab, DefusedXML |
| **Database** | SQLite (`backend/apsi.db`) |
| **Scanner** | Nmap (securely invoked via `subprocess.Popen` with `shell=False` and strict profile allowlists) |

---

## 5. System Architecture

```text
+-------------------------------------------------------------------+
|                   Next.js 15 Frontend (Port 3000)                 |
|  Dashboard | Scanner | Hosts | Inventory | Alerts | Baseline | PDF|
+---------------------------------+---------------------------------+
                                  |  /api/* proxy rewrite
                                  v
+-------------------------------------------------------------------+
|                  FastAPI REST Backend (Port 8000)                 |
|  +--------------------+  +------------------+  +---------------+  |
|  | Security Validator |  | Safe Nmap Runner |  | Risk &        |  |
|  | (IP/CIDR/Allowlist)|  | (No Shell, -oX)  |  | Baseline Eng. |  |
|  +---------+----------+  +--------+---------+  +-------+-------+  |
|            |                      |                    |          |
|            v                      v                    v          |
|  +--------------------+  +------------------+  +---------------+  |
|  | allowed_targets.   |  | SQLite Database  |  | ReportLab PDF |  |
|  | json (Config)      |  | (SQLAlchemy ORM) |  | CSV/JSON Exp. |  |
|  +--------------------+  +------------------+  +---------------+  |
+-------------------------------------------------------------------+
```

---

## 6. Project Structure

```text
HCL_PROJECT13/
├── backend/
│   ├── routes/
│   │   ├── alerts.py          # Alerts & risk policy endpoints
│   │   ├── baselines.py       # Baseline CRUD & comparison endpoints
│   │   ├── dashboard.py       # Dashboard KPIs & chart aggregations
│   │   ├── inventory.py       # Hosts & Service inventory endpoints
│   │   ├── reports.py         # PDF, CSV, JSON export endpoints
│   │   ├── scans.py           # Scan start, stop, status, demo endpoints
│   │   └── settings.py        # Scanner & allowlist settings endpoints
│   ├── tests/
│   │   └── test_api.py        # Pytest security, parser, & API tests
│   ├── allowed_targets.json   # Admin-editable target allowlist & limits
│   ├── baseline.py            # Baseline comparison engine
│   ├── config.py              # Configuration loader/saver
│   ├── database.py            # SQLAlchemy SQLite setup
│   ├── demo_data.py           # Clearly labeled Demo Mode sample dataset
│   ├── main.py                # FastAPI application entrypoint
│   ├── models.py              # SQLAlchemy ORM models
│   ├── reports.py             # ReportLab PDF + CSV/JSON generators
│   ├── requirements.txt       # Python dependencies
│   ├── risk_engine.py         # Policy-based risk evaluation engine
│   ├── scanner.py             # Hardened Nmap subprocess & XML parser
│   ├── schemas.py             # Pydantic validation schemas
│   └── security_validator.py  # IP/CIDR/Allowlist/Injection validator
├── frontend/
│   ├── src/app/
│   │   ├── alerts/page.tsx    # Security Alerts & Risk Analysis page
│   │   ├── baseline/page.tsx  # Baseline Editor & Comparison page
│   │   ├── history/page.tsx   # Scan History page
│   │   ├── hosts/page.tsx     # Host Inventory page
│   │   ├── hosts/[ip]/page.tsx# Dedicated Host Details page
│   │   ├── inventory/page.tsx # Searchable Service Inventory page
│   │   ├── reports/page.tsx   # PDF / CSV / JSON Reports page
│   │   ├── scanner/page.tsx   # Network Scanner page
│   │   ├── settings/page.tsx  # Settings & Governance page
│   │   ├── globals.css        # SOC Dark theme & accessibility styles
│   │   ├── layout.tsx         # Root layout
│   │   └── page.tsx           # Main SOC Dashboard
│   ├── src/components/        # AppShell, SortableTable, RiskBadge, etc.
│   ├── src/lib/               # Typed API client, types, IP validator
│   └── package.json
├── .gitignore
└── README.md
```

---

## 7. Installation Instructions

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- **Nmap** (for live scanning; optional if demonstrating Demo Mode)

### Nmap Installation
- **macOS (Homebrew):**
  ```bash
  brew install nmap
  ```
- **Ubuntu / Debian Linux:**
  ```bash
  sudo apt update && sudo apt install -y nmap
  ```
- **Windows:**
  Download and install the official installer from [https://nmap.org/download.html](https://nmap.org/download.html) and ensure `C:\Program Files (x86)\Nmap` is on your system `PATH`.

---

## 8. Setup & How to Run

### Backend Setup

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Backend API & Interactive Swagger Docs:
- API Base: `http://127.0.0.1:8000`
- Swagger UI: `http://127.0.0.1:8000/docs`

### Frontend Setup

Open a second terminal:

**macOS / Linux / Windows:**
```bash
cd frontend
npm install
npm run dev
```

Frontend SOC Dashboard:
- Web UI: `http://localhost:3000`

*(Next.js automatically proxies `/api/*` requests to `http://127.0.0.1:8000/api/*` via `frontend/next.config.ts`.)*

---

## 9. Demo Mode & Live Lab Scanning

### Using Demo Mode (No Nmap Required)
1. Open `http://localhost:3000`.
2. Click **"Load Demo Mode Dataset"** on the empty dashboard (or **"Load Demo Mode"** in the top action bar).
3. APSI loads 4 simulated lab nodes (`192.168.56.10`, `192.168.56.20`, `192.168.56.30`, `192.168.56.40`) clearly labeled with **`DEMO DATASET`** badges—never disguised as live scans.

### Running an Authorized Live Scan
1. Navigate to **Network Scanner** (`/scanner`).
2. Enter `127.0.0.1` (localhost) or an approved private lab subnet (e.g., `192.168.56.0/24`).
3. Choose **Basic Port Scan**, **Service Detection Scan**, or **Lab Host Discovery**.
4. Click **Start Authorized Scan** and monitor live progress.
5. Inspect discovered services, risk alerts, baseline drift, and export a **PDF Report** from `/reports`.

---

## 10. API Documentation

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Backend & Nmap installation health check |
| `GET` | `/api/dashboard?mode=auto\|real\|demo` | Dashboard KPIs, charts, alerts, and host summary |
| `POST` | `/api/scans/start` | Validate target & launch safe Nmap scan |
| `POST` | `/api/scans/{id}/stop` | Terminate an active scan subprocess |
| `GET` | `/api/scans` & `/api/scans/{id}` | List scans or get detailed scan results |
| `DELETE` | `/api/scans/{id}` | Delete scan history record |
| `POST` | `/api/scans/demo/load` | Load clearly labeled Demo Mode dataset |
| `DELETE` | `/api/scans/demo/clear` | Clear Demo Mode records |
| `GET` | `/api/hosts` & `/api/hosts/{ip}` | Host inventory and dedicated host details |
| `GET` | `/api/services` | Filterable service inventory |
| `GET` | `/api/alerts` & `/api/alerts/policies` | Security alerts and risk policy rules |
| `GET` | `/api/baselines` & `/api/baselines/compare` | Baseline CRUD and drift comparison |
| `GET` | `/api/reports/pdf\|csv\|json` | Download formal PDF, CSV, or JSON report |
| `GET` / `PUT` | `/api/settings` | View/update `allowed_targets.json` & scan limits |

---

## 11. Screenshots Section

*(Recommended screenshots to capture for your college project report and HCL submission portal:)*
1. **Main SOC Dashboard** (`http://localhost:3000/`) — KPI cards, 4 Recharts visualizations, and Security Alerts feed.
2. **Network Scanner** (`http://localhost:3000/scanner`) — Target validation, safe Nmap profile selection, and live results table.
3. **Host Details Page** (`http://localhost:3000/hosts/127.0.0.1`) — Port severity chart, service versions, and risk findings.
4. **Baseline Comparison** (`http://localhost:3000/baseline`) — Expected vs. Detected table highlighting `Unexpected` and `Review Required` items.
5. **Generated PDF Report** — Exported multi-section PDF report opened in your PDF viewer.

---

## 12. Security Limitations & Ethical Notice

- **Authorized Networks Only:** This tool is designed exclusively for authorized academic labs, local loopback testing, and owned private networks. Public IP scanning is disabled by default.
- **Unprivileged Nmap Execution:** Default scan profiles use `-sT` (TCP connect) and `-sV` so the backend does not require root/Administrator privileges; OS detection (`-O`) is only populated when available.
- **Policy-Based Flags vs. Vulnerability Exploits:** APSI flags risky protocols or unexpected services based on security policy—it does not perform active exploitation or verify CVE patch backports.

---

## 13. Conclusion

APSI demonstrates practical defensive cybersecurity engineering by combining safe network enumeration, strict target allowlisting, persistent service inventory, baseline drift detection, and executive PDF reporting inside a modern SOC web interface.

