"use client";

import { CheckCircle2, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAppContext } from "@/components/AppContext";
import { RiskBadge } from "@/components/RiskBadge";
import { api } from "@/lib/api";
import type { AlertRecord } from "@/lib/types";

export default function AlertsPage() {
  const { mode, refreshTick, isDemoData } = useAppContext();
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [riskFilter, setRiskFilter] = useState("All");
  const [hostFilter, setHostFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.listAlerts({
        mode,
        risk_level: riskFilter,
        host: hostFilter || undefined,
      });
      setAlerts(data);
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, [mode, riskFilter, hostFilter]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts, refreshTick]);

  const handleAck = async (id: number) => {
    try {
      const updated = await api.acknowledgeAlert(id);
      setAlerts((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch {
      // ignore
    }
  };

  const counts = {
    Critical: alerts.filter((a) => a.risk_level === "Critical").length,
    High: alerts.filter((a) => a.risk_level === "High").length,
    Medium: alerts.filter((a) => a.risk_level === "Medium").length,
    Low: alerts.filter((a) => a.risk_level === "Low").length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white">Security Risk Analysis &amp; Alerts</h1>
            {isDemoData ? (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                DEMO DATASET
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Policy-based risk classification flagging insecure protocols, sensitive service exposure,
            and unapproved baseline deviations.
          </p>
        </div>

        <Link
          href="/settings"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500/50"
        >
          Configure Risk Policy Rules
        </Link>
      </div>

      {/* Policy Disclaimer */}
      <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-100 flex items-center gap-2.5">
        <ShieldCheck className="h-4 w-4 text-cyan-300 shrink-0" aria-hidden="true" />
        <span>
          APSI classifies risk using configurable security policies rather than claiming a service
          is exploitable merely because a port is open. Review each finding against lab intent.
        </span>
      </div>

      {/* Severity Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Critical", val: counts.Critical, cls: "border-red-500/40 text-red-300" },
          { label: "High", val: counts.High, cls: "border-orange-500/40 text-orange-300" },
          { label: "Medium", val: counts.Medium, cls: "border-amber-500/40 text-amber-300" },
          { label: "Low", val: counts.Low, cls: "border-sky-500/40 text-sky-300" },
        ].map((item) => (
          <div key={item.label} className={`soc-card rounded-2xl p-4 ${item.cls}`}>
            <p className="text-xs uppercase tracking-wider text-slate-400">{item.label} Findings</p>
            <p className="mt-2 text-2xl font-bold">{item.val}</p>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="soc-card rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {["All", "Critical", "High", "Medium", "Low", "Informational"].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setRiskFilter(lvl)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                riskFilter === lvl
                  ? "bg-cyan-500/20 text-cyan-200 border border-cyan-400/50"
                  : "border border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white"
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        <input
          aria-label="Filter alerts by host IP"
          type="text"
          value={hostFilter}
          onChange={(e) => setHostFilter(e.target.value)}
          placeholder="Filter by host IP..."
          className="ml-auto rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-1.5 font-mono-tech text-xs text-white placeholder:text-slate-500"
        />
      </div>

      {/* Alerts List */}
      <div className="space-y-3">
        {loading ? (
          <div className="soc-card rounded-2xl p-8 text-center text-sm text-slate-400">
            Evaluating security alerts...
          </div>
        ) : alerts.length === 0 ? (
          <div className="soc-card rounded-2xl p-10 text-center space-y-2">
            <ShieldAlert className="mx-auto h-9 w-9 text-emerald-400" aria-hidden="true" />
            <p className="text-base font-semibold text-white">No Matching Security Alerts</p>
            <p className="text-xs text-slate-400">
              No policy findings matched the selected filter or scan dataset.
            </p>
          </div>
        ) : (
          alerts.map((alert) => (
            <article
              key={alert.id}
              className={`soc-card rounded-2xl p-5 transition-opacity ${
                alert.acknowledged ? "opacity-65" : ""
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <RiskBadge level={alert.risk_level} />
                    <h2 className="text-sm font-bold text-white">{alert.title}</h2>
                    <span className="font-mono-tech text-xs text-cyan-300">
                      <Link
                        href={`/hosts/${encodeURIComponent(alert.ip_address)}`}
                        className="hover:underline"
                      >
                        {alert.ip_address}
                      </Link>
                      {alert.port ? `:${alert.port}/${alert.protocol || "tcp"}` : ""} (
                      {alert.service_name})
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <strong className="text-slate-200">Reason:</strong> {alert.reason}
                  </p>
                  <p className="text-xs text-emerald-300/95 leading-relaxed">
                    <strong>Recommended Mitigation:</strong> {alert.mitigation}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <time className="text-[11px] text-slate-400">
                    {new Date(alert.detected_at).toLocaleString()}
                  </time>
                  <button
                    type="button"
                    onClick={() => handleAck(alert.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      alert.acknowledged
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                        : "border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400/50 hover:text-white"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {alert.acknowledged ? "Acknowledged" : "Acknowledge"}
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}

