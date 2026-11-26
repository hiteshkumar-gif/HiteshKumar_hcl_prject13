"use client";

import {
  AlertCircle,
  CheckCircle2,
  Play,
  Radar,
  ShieldCheck,
  Square,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useAppContext } from "@/components/AppContext";
import { RiskBadge, StatusBadge } from "@/components/RiskBadge";
import { SortableTable, type ColumnDef } from "@/components/SortableTable";
import { api } from "@/lib/api";
import type { NmapStatus, ScanDetail, ScanType, ServiceRecord } from "@/lib/types";
import { validateTargetClient } from "@/lib/validation";

const SCAN_PROFILE_CARDS: {
  id: ScanType;
  title: string;
  desc: string;
  flags: string;
}[] = [
  {
    id: "basic",
    title: "Basic Port Scan",
    desc: "Fast TCP connect scan of top 100 common ports on authorized lab targets.",
    flags: "-sT -T4 --top-ports 100 --open -Pn",
  },
  {
    id: "service_detection",
    title: "Service Detection Scan",
    desc: "Probes top 200 ports to identify service names, product banners, and versions.",
    flags: "-sT -sV --version-intensity 5 --top-ports 200 -Pn",
  },
  {
    id: "host_discovery",
    title: "Lab Host Discovery",
    desc: "Discovers responsive hosts in an approved lab subnet without deep port probing.",
    flags: "-sn -T4",
  },
];

export default function ScannerPage() {
  const { setMode, triggerRefresh, loadDemo } = useAppContext();

  const [target, setTarget] = useState("127.0.0.1");
  const [touched, setTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [scanType, setScanType] = useState<ScanType>("basic");
  const [nmapInfo, setNmapInfo] = useState<NmapStatus | null>(null);
  const [activeScan, setActiveScan] = useState<ScanDetail | null>(null);
  const [starting, setStarting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const hintId = useId();
  const errorId = useId();

  const clientCheck = validateTargetClient(target);
  const showInvalid = (touched || submitted) && !clientCheck.valid;
  const showValid = (touched || submitted) && clientCheck.valid;

  useEffect(() => {
    api
      .getScanProfiles()
      .then((res) => setNmapInfo(res.nmap))
      .catch(() => {});
  }, []);

  const pollScan = useCallback(
    async (scanId: number) => {
      try {
        const detail = await api.getScanDetail(scanId);
        setActiveScan(detail);
        if (detail.status === "completed" || detail.status === "failed" || detail.status === "stopped") {
          triggerRefresh();
        }
      } catch (err) {
        setServerError(err instanceof Error ? err.message : "Failed to fetch scan status");
      }
    },
    [triggerRefresh]
  );

  useEffect(() => {
    if (!activeScan) return;
    if (activeScan.status !== "queued" && activeScan.status !== "running") return;

    const timer = setInterval(() => {
      pollScan(activeScan.id);
    }, 1500);
    return () => clearInterval(timer);
  }, [activeScan, pollScan]);

  const handleStart = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);

    if (!clientCheck.valid) return;

    setStarting(true);
    try {
      const created = await api.startScan(target.trim(), scanType);
      setMode("real");
      await pollScan(created.id);
      triggerRefresh();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Failed to start scan");
    } finally {
      setStarting(false);
    }
  };

  const handleStop = async () => {
    if (!activeScan) return;
    try {
      await api.stopScan(activeScan.id);
      await pollScan(activeScan.id);
      triggerRefresh();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Failed to stop scan");
    }
  };

  const isRunning =
    activeScan?.status === "queued" || activeScan?.status === "running";

  const columns: ColumnDef<ServiceRecord>[] = [
    {
      key: "ip",
      label: "Host IP",
      sortable: true,
      sortValue: (r) => r.ip_address,
      render: (r) => (
        <Link
          href={`/hosts/${encodeURIComponent(r.ip_address)}`}
          className="font-mono-tech font-semibold text-cyan-300 hover:underline"
        >
          {r.ip_address}
        </Link>
      ),
    },
    {
      key: "hostname",
      label: "Hostname",
      sortable: true,
      sortValue: (r) => r.hostname || "",
      render: (r) => <span className="text-slate-300">{r.hostname || "-"}</span>,
    },
    {
      key: "port",
      label: "Port",
      sortable: true,
      type: "number",
      sortValue: (r) => r.port,
      render: (r) => <span className="font-mono-tech font-semibold text-white">{r.port}</span>,
    },
    {
      key: "protocol",
      label: "Protocol",
      sortable: true,
      sortValue: (r) => r.protocol,
      render: (r) => <span className="uppercase text-xs text-slate-300">{r.protocol}</span>,
    },
    {
      key: "state",
      label: "State",
      sortable: true,
      sortValue: (r) => r.state,
      render: (r) => <StatusBadge status={r.state} />,
    },
    {
      key: "service",
      label: "Service",
      sortable: true,
      sortValue: (r) => r.service_name,
      render: (r) => <span className="font-medium text-cyan-200">{r.service_name}</span>,
    },
    {
      key: "product",
      label: "Product",
      sortable: true,
      sortValue: (r) => r.product || "",
      render: (r) => <span className="text-slate-300">{r.product || "-"}</span>,
    },
    {
      key: "version",
      label: "Version",
      sortable: true,
      sortValue: (r) => r.version || "",
      render: (r) => (
        <span className="font-mono-tech text-xs text-slate-300">{r.version || "-"}</span>
      ),
    },
    {
      key: "risk",
      label: "Risk Level",
      sortable: true,
      sortValue: (r) => r.risk_level,
      render: (r) => <RiskBadge level={r.risk_level} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Authorized Network Scanner</h1>
          <p className="mt-1 text-sm text-slate-400">
            Execute safe, policy-validated Nmap scans restricted to localhost, RFC1918 lab ranges,
            and explicitly allowlisted hosts.
          </p>
        </div>

        <div
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${
            nmapInfo?.installed
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
              : "border-amber-500/40 bg-amber-500/10 text-amber-200"
          }`}
        >
          <Terminal className="h-4 w-4" aria-hidden="true" />
          <span>
            {nmapInfo?.installed
              ? `Nmap Ready (${nmapInfo.binary_path})`
              : "Nmap Binary Not Found on PATH"}
          </span>
        </div>
      </div>

      {!nmapInfo?.installed ? (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs sm:text-sm text-amber-100">
            <strong>Nmap is not installed on this machine.</strong> Live scans require Nmap (e.g.,{" "}
            <code className="font-mono-tech bg-slate-900/80 px-1.5 py-0.5 rounded">
              brew install nmap
            </code>
            ). You can still explore realistic lab scan telemetry right now via Demo Mode.
          </div>
          <button
            type="button"
            onClick={loadDemo}
            className="shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            Load Demo Mode
          </button>
        </div>
      ) : null}

      {/* Scanner Form Card */}
      <form onSubmit={handleStart} noValidate className="soc-card rounded-2xl p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-2">
            <label htmlFor="scan-target-input" className="block text-sm font-semibold text-white">
              Target IP Address or Authorized CIDR Subnet
            </label>
            {/* Place hint above input per validate-input-after-interaction */}
            <p id={hintId} className="text-xs text-slate-400">
              Permitted formats: <code className="font-mono-tech text-cyan-300">127.0.0.1</code>,{" "}
              <code className="font-mono-tech text-cyan-300">localhost</code>,{" "}
              <code className="font-mono-tech text-cyan-300">192.168.56.0/24</code>. Public IPs are
              blocked by default.
            </p>
            <input
              id="scan-target-input"
              name="target"
              type="text"
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              onBlur={() => setTouched(true)}
              aria-invalid={showInvalid ? "true" : "false"}
              aria-describedby={showInvalid ? `${hintId} ${errorId}` : hintId}
              placeholder="e.g. 127.0.0.1 or 192.168.56.0/24"
              className={`apsi-input w-full rounded-xl border bg-slate-950/80 px-4 py-2.5 font-mono-tech text-sm text-white placeholder:text-slate-500 ${
                showInvalid
                  ? "user-invalid-fallback border-red-500"
                  : showValid
                    ? "border-emerald-500/60"
                    : "border-slate-700"
              }`}
            />

            {showInvalid && clientCheck.error ? (
              <div id={errorId} className="flex items-center gap-2 text-xs text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Error: {clientCheck.error}</span>
              </div>
            ) : showValid && clientCheck.hint ? (
              <div className="flex items-center gap-2 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{clientCheck.hint}</span>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-5 flex flex-col justify-end gap-2">
            <p className="text-xs font-medium text-slate-400">Quick Authorized Presets</p>
            <div className="flex flex-wrap gap-2">
              {["127.0.0.1", "192.168.56.0/24", "10.0.2.0/24"].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setTarget(preset);
                    setTouched(true);
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono-tech text-xs text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Scan Type Selector */}
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-semibold text-white">Select Safe Scan Profile</legend>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {SCAN_PROFILE_CARDS.map((profile) => {
              const selected = scanType === profile.id;
              return (
                <label
                  key={profile.id}
                  className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                    selected
                      ? "border-cyan-400/70 bg-cyan-500/15 shadow-lg shadow-cyan-500/10"
                      : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{profile.title}</span>
                    <input
                      type="radio"
                      name="scan_type"
                      value={profile.id}
                      checked={selected}
                      onChange={() => setScanType(profile.id)}
                      className="accent-cyan-400"
                    />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{profile.desc}</p>
                  <p className="mt-2.5 rounded-lg bg-slate-950/80 px-2.5 py-1 font-mono-tech text-[11px] text-cyan-300">
                    {profile.flags}
                  </p>
                </label>
              );
            })}
          </div>
        </fieldset>

        {serverError ? (
          <div className="rounded-xl border border-red-500/45 bg-red-500/15 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Shell execution disabled &bull; Allowlisted arguments &bull; Timeout enforced</span>
          </div>

          <div className="flex items-center gap-3">
            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-2 rounded-xl border border-red-500/50 bg-red-500/20 px-5 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-500/30 transition-colors"
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                Stop Scan
              </button>
            ) : null}

            <button
              type="submit"
              disabled={starting || isRunning}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 transition-all"
            >
              {isRunning ? (
                <>
                  <Radar className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Scanning ({activeScan?.progress ?? 0}%)...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  {starting ? "Validating & Starting..." : "Start Authorized Scan"}
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Active / Latest Scan Output */}
      {activeScan ? (
        <section className="soc-card rounded-2xl p-6 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-semibold text-white">
                  Scan Execution: {activeScan.scan_uid}
                </h2>
                <StatusBadge status={activeScan.status} />
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {activeScan.progress_message} &bull; Profile:{" "}
                <span className="font-mono-tech text-cyan-300">{activeScan.command_summary}</span>
              </p>
            </div>

            {activeScan.status === "completed" ? (
              <div className="flex items-center gap-2">
                <a
                  href={api.reportDownloadUrl("pdf", activeScan.id)}
                  className="rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  Download PDF Report
                </a>
                <Link
                  href="/baseline"
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Compare Baseline
                </Link>
              </div>
            ) : null}
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                activeScan.status === "failed"
                  ? "bg-red-500"
                  : activeScan.status === "completed"
                    ? "bg-emerald-500"
                    : "bg-gradient-to-r from-cyan-400 to-blue-500"
              }`}
              style={{ width: `${activeScan.progress}%` }}
            />
          </div>

          {activeScan.error_message ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
              {activeScan.error_message}
            </div>
          ) : null}

          {activeScan.hosts.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-xs text-slate-400">Hosts Up</p>
                <p className="mt-1 text-xl font-bold text-white">
                  {activeScan.hosts_up} / {activeScan.total_hosts}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-xs text-slate-400">Open Ports</p>
                <p className="mt-1 text-xl font-bold text-cyan-300">
                  {activeScan.total_open_ports}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-xs text-slate-400">Risk Findings</p>
                <p className="mt-1 text-xl font-bold text-orange-300">
                  {activeScan.risk_findings_count}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-xs text-slate-400">Duration</p>
                <p className="mt-1 text-xl font-bold text-slate-200">
                  {activeScan.duration_seconds ?? "-"}s
                </p>
              </div>
            </div>
          ) : null}

          <SortableTable
            caption="Scan discovered open ports and services"
            rows={activeScan.services}
            columns={columns}
            rowKey={(r) => r.id}
            emptyMessage={
              activeScan.scan_type === "host_discovery" && activeScan.hosts.length > 0
                ? `Host discovery completed: ${activeScan.hosts_up} responsive host(s) found. Run Basic or Service Detection scan to enumerate ports.`
                : isRunning
                  ? "Scanning in progress — awaiting Nmap results..."
                  : "No open ports detected on this scan."
            }
          />
        </section>
      ) : null}
    </div>
  );
}

