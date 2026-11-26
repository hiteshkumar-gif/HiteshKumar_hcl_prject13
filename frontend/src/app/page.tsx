"use client";

import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Clock,
  Database,
  Play,
  Radar,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { useAppContext } from "@/components/AppContext";
import { RiskBadge, StatusBadge } from "@/components/RiskBadge";
import { api } from "@/lib/api";
import type { DashboardResponse } from "@/lib/types";

const RISK_COLORS: Record<string, string> = {
  Critical: "#ef4444",
  High: "#f97316",
  Medium: "#f59e0b",
  Low: "#38bdf8",
  Informational: "#10b981",
};

export default function DashboardPage() {
  const {
    mode,
    setMode,
    refreshTick,
    triggerRefresh,
    loadDemo,
    clearDemo,
    loadingDemo,
  } = useAppContext();

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [quickScanning, setQuickScanning] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await api.getDashboard(mode);
      setData(res);
      setActionError(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to connect to APSI backend API."
      );
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard, refreshTick]);

  const handleQuickLocalScan = async () => {
    setQuickScanning(true);
    setActionError(null);
    try {
      await api.startScan("127.0.0.1", "basic");
      setMode("real");
      triggerRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to start scan");
    } finally {
      setQuickScanning(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-20 rounded-2xl bg-slate-900/70 border border-slate-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-900/70 border border-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  const stats = data?.stats;

  return (
    <div className="space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Security Operations Dashboard
            </h1>
            {data?.has_data ? (
              data.is_demo_data ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-0.5 text-xs font-semibold text-amber-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  DEMO DATASET (Sample Lab)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-3 py-0.5 text-xs font-semibold text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  LIVE NMAP TELEMETRY
                </span>
              )
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Authorized Port and Service Inventory &bull;{" "}
            {stats?.last_scan_timestamp
              ? `Last Scan: ${new Date(stats.last_scan_timestamp).toLocaleString()}`
              : "No completed scans recorded"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Data source mode"
            className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1 text-xs"
          >
            {(["auto", "real", "demo"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-3 py-1.5 font-medium capitalize transition-colors ${
                  mode === m
                    ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/40"
                    : "text-slate-400 hover:text-white border border-transparent"
                }`}
              >
                {m === "auto" ? "Auto (Prefer Live)" : m === "real" ? "Live Scans" : "Demo Data"}
              </button>
            ))}
          </div>

          {!data?.has_demo_scans ? (
            <button
              type="button"
              disabled={loadingDemo}
              onClick={loadDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 transition-colors"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              {loadingDemo ? "Loading Demo..." : "Load Demo Mode"}
            </button>
          ) : (
            <button
              type="button"
              disabled={loadingDemo}
              onClick={clearDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Demo Data
            </button>
          )}

          <Link
            href="/scanner"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-cyan-500/20 hover:from-cyan-400 hover:to-blue-500 transition-all"
          >
            <Radar className="h-4 w-4" aria-hidden="true" />
            Launch Scan
          </Link>
        </div>
      </div>

      {actionError ? (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {actionError}
        </div>
      ) : null}

      {/* Active Scan Live Banner */}
      {data?.active_scan ? (
        <div className="soc-card rounded-2xl p-4 border-cyan-500/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 animate-ping rounded-full bg-cyan-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Active Scan: {data.active_scan.scan_uid} ({data.active_scan.target})
                </p>
                <p className="text-xs text-cyan-300">{data.active_scan.progress_message}</p>
              </div>
            </div>
            <Link
              href="/scanner"
              className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              Inspect Progress ({data.active_scan.progress}%)
            </Link>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300"
              style={{ width: `${data.active_scan.progress}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Empty State when no data exists for selected mode */}
      {!data?.has_data ? (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="soc-card rounded-3xl p-8 sm:p-12 text-center border-cyan-500/30"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
            <Radar className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-xl font-bold text-white">
            No {mode === "real" ? "Live Nmap" : mode === "demo" ? "Demo" : ""} Inventory Data Yet
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
            {data?.nmap.installed
              ? "Nmap is ready on this host. Run an authorized scan against localhost or an approved lab subnet, or load the sample Demo Mode dataset to inspect charts, risk findings, baseline drift, and PDF reports."
              : "Nmap was not detected on PATH. You can immediately explore all SOC analytics, risk policies, baseline comparisons, and PDF reporting using the clearly labeled Demo Mode dataset, or install Nmap to scan an authorized lab target."}
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={quickScanning}
              onClick={handleQuickLocalScan}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 transition-all"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {quickScanning ? "Starting Scan..." : "Scan Permitted Lab Target (127.0.0.1)"}
            </button>
            <button
              type="button"
              disabled={loadingDemo}
              onClick={loadDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-5 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 transition-colors"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {loadingDemo ? "Loading..." : "Load Demo Mode Dataset"}
            </button>
            <Link
              href="/scanner"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-5 py-2.5 text-sm font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white transition-colors"
            >
              Configure Custom Lab Scan
            </Link>
          </div>
        </motion.section>
      ) : (
        <>
          {/* Top 5 KPI Cards */}
          <section aria-label="Key security metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {[
              {
                label: "Total Hosts Scanned",
                value: stats?.total_hosts_scanned ?? 0,
                icon: Server,
                accent: "text-cyan-300 border-cyan-500/30 bg-cyan-500/10",
                sub: "Responsive lab nodes",
              },
              {
                label: "Total Open Ports",
                value: stats?.total_open_ports ?? 0,
                icon: Radar,
                accent: "text-blue-300 border-blue-500/30 bg-blue-500/10",
                sub: "Exposed TCP/UDP sockets",
              },
              {
                label: "Services Detected",
                value: stats?.services_detected ?? 0,
                icon: Activity,
                accent: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
                sub: "Inventoried daemons",
              },
              {
                label: "High-Risk Services",
                value: stats?.high_risk_services ?? 0,
                icon: ShieldAlert,
                accent: "text-red-300 border-red-500/35 bg-red-500/15",
                sub: "Critical & High severity",
              },
              {
                label: "Scans Completed",
                value: stats?.scans_completed ?? 0,
                icon: Clock,
                accent: "text-indigo-300 border-indigo-500/30 bg-indigo-500/10",
                sub: "Persisted in SQLite",
              },
            ].map((card, i) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="soc-card soc-card-hover rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      {card.label}
                    </p>
                    <div className={`rounded-xl border p-2 ${card.accent}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-bold text-white">
                    <AnimatedCounter value={card.value} />
                  </p>
                  <p className="mt-1 text-xs text-slate-400">{card.sub}</p>
                </motion.div>
              );
            })}
          </section>

          {/* 4 Charts Grid */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Open Ports Distribution */}
            <div className="soc-card rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Open Ports Distribution</h2>
                  <p className="text-xs text-slate-400">Most frequently exposed ports across targets</p>
                </div>
                <span className="text-xs font-mono-tech text-cyan-400">TCP / UDP</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.open_ports_distribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b1426",
                        borderColor: "#334155",
                        borderRadius: "0.75rem",
                        color: "#f8fafc",
                      }}
                    />
                    <Bar dataKey="count" name="Hosts" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 2. Services Distribution */}
            <div className="soc-card rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Services Distribution</h2>
                  <p className="text-xs text-slate-400">Detected application protocols &amp; daemons</p>
                </div>
                <span className="text-xs font-mono-tech text-blue-400">SERVICES</span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.services_distribution} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={11} width={90} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b1426",
                        borderColor: "#334155",
                        borderRadius: "0.75rem",
                        color: "#f8fafc",
                      }}
                    />
                    <Bar dataKey="count" name="Instances" fill="#3b82f6" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 3. Risk Classification */}
            <div className="soc-card rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Risk Classification</h2>
                  <p className="text-xs text-slate-400">Policy-based security alert severity breakdown</p>
                </div>
                <Link href="/alerts" className="text-xs text-cyan-400 hover:text-cyan-300">
                  Review alerts
                </Link>
              </div>
              <div className="h-64 w-full flex flex-col sm:flex-row items-center">
                {data.charts.risk_classification.length === 0 ? (
                  <p className="w-full text-center text-sm text-emerald-400">
                    No policy risk alerts flagged on the latest scan.
                  </p>
                ) : (
                  <>
                    <div className="h-56 w-full sm:w-3/5">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.charts.risk_classification}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={52}
                            outerRadius={82}
                            paddingAngle={3}
                          >
                            {data.charts.risk_classification.map((entry) => (
                              <Cell
                                key={entry.name}
                                fill={RISK_COLORS[entry.name] || "#64748b"}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0b1426",
                              borderColor: "#334155",
                              borderRadius: "0.75rem",
                              color: "#f8fafc",
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="w-full sm:w-2/5 space-y-2 px-2">
                      {data.charts.risk_classification.map((item) => (
                        <div
                          key={item.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-2 text-slate-300">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: RISK_COLORS[item.name] || "#64748b" }}
                              aria-hidden="true"
                            />
                            {item.name}
                          </span>
                          <span className="font-mono-tech font-semibold text-white">
                            {item.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* 4. Host Discovery Overview */}
            <div className="soc-card rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-white">Host Discovery Overview</h2>
                  <p className="text-xs text-slate-400">Open ports vs. cumulative host risk score</p>
                </div>
                <Link href="/hosts" className="text-xs text-cyan-400 hover:text-cyan-300">
                  All hosts
                </Link>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.host_discovery_overview}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="host" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b1426",
                        borderColor: "#334155",
                        borderRadius: "0.75rem",
                        color: "#f8fafc",
                      }}
                    />
                    <Bar dataKey="openPorts" name="Open Ports" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="riskScore" name="Risk Score" fill="#f97316" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Bottom Panels: Security Alerts, Host Summary, Recent Scans */}
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            {/* Security Alerts */}
            <div className="soc-card rounded-2xl p-5 xl:col-span-1">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-orange-400" aria-hidden="true" />
                  Security Alerts
                </h2>
                <Link href="/alerts" className="text-xs text-cyan-400 hover:text-cyan-300">
                  Full analysis &rarr;
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.security_alerts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    No alerts detected.
                  </p>
                ) : (
                  data.security_alerts.slice(0, 5).map((alert) => (
                    <div
                      key={alert.id}
                      className="rounded-xl border border-slate-800/90 bg-slate-900/65 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/hosts/${encodeURIComponent(alert.ip_address)}`}
                          className="font-mono-tech text-xs font-semibold text-cyan-300 hover:underline"
                        >
                          {alert.ip_address}
                          {alert.port ? `:${alert.port}` : ""} ({alert.service_name})
                        </Link>
                        <RiskBadge level={alert.risk_level} />
                      </div>
                      <p className="mt-1.5 text-xs font-medium text-slate-200">{alert.title}</p>
                      <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                        {alert.reason}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Host Summary */}
            <div className="soc-card rounded-2xl p-5 xl:col-span-1">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Server className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  Host Summary
                </h2>
                <Link href="/hosts" className="text-xs text-cyan-400 hover:text-cyan-300">
                  Inspect hosts &rarr;
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.host_summary.map((host) => (
                  <Link
                    key={host.id}
                    href={`/hosts/${encodeURIComponent(host.ip_address)}`}
                    className="block rounded-xl border border-slate-800/90 bg-slate-900/65 p-3 hover:border-cyan-500/45 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono-tech text-xs font-semibold text-white">
                          {host.ip_address}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {host.hostname || "Unresolved hostname"}
                        </p>
                      </div>
                      <RiskBadge level={host.highest_risk} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span>{host.open_ports_count} open port(s)</span>
                      <span className="truncate max-w-[160px]">
                        {host.os_name || "OS unverified"}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Recent Scans & Scan Status */}
            <div className="soc-card rounded-2xl p-5 xl:col-span-1">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Clock className="h-4 w-4 text-blue-400" aria-hidden="true" />
                  Recent Scans
                </h2>
                <Link href="/history" className="text-xs text-cyan-400 hover:text-cyan-300">
                  Scan history &rarr;
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.recent_scans.map((scan) => (
                  <div
                    key={scan.id}
                    className="rounded-xl border border-slate-800/90 bg-slate-900/65 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-xs font-semibold text-slate-200">
                        {scan.scan_uid}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {scan.is_demo ? (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            DEMO
                          </span>
                        ) : null}
                        <StatusBadge status={scan.status} />
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      Target: <span className="font-mono-tech text-cyan-300">{scan.target}</span> &bull;{" "}
                      {scan.scan_type.replace("_", " ")}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {scan.total_open_ports} ports &bull; {scan.risk_findings_count} findings
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

