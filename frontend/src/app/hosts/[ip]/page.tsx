"use client";

import { ArrowLeft, Cpu, History, Server, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RiskBadge, StatusBadge } from "@/components/RiskBadge";
import { SortableTable, type ColumnDef } from "@/components/SortableTable";
import { api } from "@/lib/api";
import type { AlertRecord, HostRecord, ScanRecord, ServiceRecord } from "@/lib/types";

const RISK_HEX: Record<string, string> = {
  Critical: "#ef4444",
  High: "#f97316",
  Medium: "#f59e0b",
  Low: "#38bdf8",
  Informational: "#10b981",
};

export default function HostDetailPage() {
  const params = useParams<{ ip: string }>();
  const ipAddress = decodeURIComponent(params.ip || "");

  const [host, setHost] = useState<HostRecord | null>(null);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [history, setHistory] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ipAddress) return;
    setLoading(true);
    api
      .getHostDetail(ipAddress)
      .then((res) => {
        setHost(res.host);
        setServices(res.services);
        setAlerts(res.alerts);
        setHistory(res.scan_history);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Host not found");
      })
      .finally(() => setLoading(false));
  }, [ipAddress]);

  const serviceCols: ColumnDef<ServiceRecord>[] = [
    {
      key: "port",
      label: "Port",
      sortable: true,
      type: "number",
      sortValue: (r) => r.port,
      render: (r) => <span className="font-mono-tech font-bold text-white">{r.port}</span>,
    },
    {
      key: "protocol",
      label: "Protocol",
      sortable: true,
      sortValue: (r) => r.protocol,
      render: (r) => <span className="uppercase text-xs text-slate-300">{r.protocol}</span>,
    },
    {
      key: "service",
      label: "Service",
      sortable: true,
      sortValue: (r) => r.service_name,
      render: (r) => <span className="font-semibold text-cyan-300">{r.service_name}</span>,
    },
    {
      key: "version",
      label: "Product / Version",
      sortable: true,
      sortValue: (r) => `${r.product || ""} ${r.version || ""}`,
      render: (r) => (
        <span className="font-mono-tech text-xs text-slate-300">
          {[r.product, r.version].filter(Boolean).join(" ") || "-"}
        </span>
      ),
    },
    {
      key: "risk",
      label: "Risk",
      sortable: true,
      sortValue: (r) => r.risk_level,
      render: (r) => <RiskBadge level={r.risk_level} />,
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  if (loading) {
    return <div className="soc-card rounded-2xl p-8 text-sm text-slate-400">Loading host details...</div>;
  }

  if (error || !host) {
    return (
      <div className="soc-card rounded-2xl p-8 text-center space-y-4">
        <p className="text-red-300">{error || "Host not found"}</p>
        <Link href="/hosts" className="inline-flex items-center gap-2 text-sm text-cyan-400">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Host Inventory
        </Link>
      </div>
    );
  }

  const chartData = services.map((s) => ({
    label: `${s.port}/${s.service_name}`,
    severity:
      s.risk_level === "Critical"
        ? 5
        : s.risk_level === "High"
          ? 4
          : s.risk_level === "Medium"
            ? 3
            : s.risk_level === "Low"
              ? 2
              : 1,
    risk: s.risk_level,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/hosts"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to Host Inventory
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono-tech text-2xl font-bold text-white">{host.ip_address}</h1>
            <StatusBadge status={host.status} />
            <RiskBadge level={host.highest_risk} />
            {host.is_demo ? (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                DEMO HOST
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {host.hostname || "Unresolved hostname"} &bull; Last seen{" "}
            {new Date(host.last_seen_at).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Host Metadata Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="soc-card rounded-2xl p-4">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Server className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" /> Open Ports
          </p>
          <p className="mt-2 text-2xl font-bold text-white">{host.open_ports_count}</p>
        </div>
        <div className="soc-card rounded-2xl p-4">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" /> Risk Findings
          </p>
          <p className="mt-2 text-2xl font-bold text-orange-300">{alerts.length}</p>
        </div>
        <div className="soc-card rounded-2xl p-4">
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" /> OS Fingerprint
          </p>
          <p className="mt-2 text-sm font-semibold text-white">
            {host.os_name || "Unavailable (standard TCP scan)"}
          </p>
        </div>
        <div className="soc-card rounded-2xl p-4">
          <p className="text-xs text-slate-400">Host Risk Score</p>
          <p className="mt-2 text-2xl font-bold text-cyan-300">{host.risk_score} / 100</p>
        </div>
      </div>

      {/* Chart + Risk Findings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="soc-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">
            Port Severity Profile (1=Info, 5=Critical)
          </h2>
          <div className="h-60 w-full">
            {chartData.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-16">No open ports detected.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
                  <YAxis domain={[0, 5]} ticks={[1, 2, 3, 4, 5]} stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0b1426",
                      borderColor: "#334155",
                      borderRadius: "0.75rem",
                      color: "#f8fafc",
                    }}
                  />
                  <Bar dataKey="severity" name="Severity Index" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={RISK_HEX[entry.risk] || "#38bdf8"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="soc-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Host Risk Findings</h2>
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {alerts.length === 0 ? (
              <p className="text-sm text-emerald-400 py-8 text-center">
                No security alerts flagged for this host.
              </p>
            ) : (
              alerts.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Port {a.port}/{a.protocol} &bull; {a.title}
                    </span>
                    <RiskBadge level={a.risk_level} />
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{a.reason}</p>
                  <p className="mt-1.5 text-[11px] text-cyan-300">
                    Mitigation: {a.mitigation}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Detailed Service Table */}
      <section className="soc-card rounded-2xl p-5 space-y-4">
        <h2 className="text-base font-semibold text-white">Detected Ports &amp; Service Versions</h2>
        <SortableTable
          caption={`Open ports and services on ${host.ip_address}`}
          rows={services}
          columns={serviceCols}
          rowKey={(r) => r.id}
        />
      </section>

      {/* Host Scan History */}
      <section className="soc-card rounded-2xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-white flex items-center gap-2">
          <History className="h-4 w-4 text-cyan-400" aria-hidden="true" /> Host Scan History
        </h2>
        <div className="space-y-2">
          {history.map((sc) => (
            <div
              key={sc.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/65 px-4 py-2.5 text-xs"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono-tech font-semibold text-white">{sc.scan_uid}</span>
                <span className="text-slate-400">{sc.scan_type.replace("_", " ")}</span>
                {sc.is_demo ? (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                    DEMO
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-4 text-slate-300">
                <span>{sc.total_open_ports} open ports</span>
                <span>{new Date(sc.started_at).toLocaleString()}</span>
                <StatusBadge status={sc.status} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

