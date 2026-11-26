"use client";

import { FileBarChart2, FileDown, FileJson, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppContext } from "@/components/AppContext";
import { StatusBadge } from "@/components/RiskBadge";
import { api } from "@/lib/api";
import type { ScanRecord } from "@/lib/types";

export default function ReportsPage() {
  const { refreshTick, loadDemo } = useAppContext();
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [selectedScanId, setSelectedScanId] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .listScans(true)
      .then((list) => {
        const completed = list.filter((s) => s.status === "completed");
        setScans(completed);
        if (completed.length > 0) {
          setSelectedScanId((prev) => prev ?? completed[0].id);
        }
      })
      .catch(() => setScans([]))
      .finally(() => setLoading(false));
  }, [refreshTick]);

  const selectedScan = scans.find((s) => s.id === selectedScanId) || scans[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Security Assessment Reports</h1>
        <p className="mt-1 text-sm text-slate-400">
          Generate formal PDF audit reports, CSV inventories, and structured JSON exports for
          faculty review and compliance documentation.
        </p>
      </div>

      {loading ? (
        <div className="soc-card rounded-2xl p-8 text-sm text-slate-400">Loading available scans...</div>
      ) : !selectedScan ? (
        <div className="soc-card rounded-2xl p-10 text-center space-y-4">
          <FileBarChart2 className="mx-auto h-10 w-10 text-cyan-400" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-white">No Completed Scans Available</h2>
          <p className="text-sm text-slate-400">
            Complete a network scan or load the Demo Mode dataset to generate PDF, CSV, and JSON
            reports.
          </p>
          <button
            type="button"
            onClick={loadDemo}
            className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Load Demo Mode Dataset
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Scan Selector & Export Actions */}
          <div className="lg:col-span-5 soc-card rounded-2xl p-6 space-y-5">
            <div>
              <label htmlFor="report-scan-select" className="block text-sm font-semibold text-white mb-2">
                Select Assessment Scan
              </label>
              <select
                id="report-scan-select"
                value={selectedScan.id}
                onChange={(e) => setSelectedScanId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2.5 text-sm text-white"
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.scan_uid} — {s.target} {s.is_demo ? "(DEMO)" : "(LIVE)"}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Data Source</span>
                <span
                  className={`font-semibold ${
                    selectedScan.is_demo ? "text-amber-300" : "text-emerald-300"
                  }`}
                >
                  {selectedScan.is_demo ? "Demo Mode Sample Dataset" : "Live Authorized Nmap Scan"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Target</span>
                <span className="font-mono-tech text-cyan-300">{selectedScan.target}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Hosts Up / Open Ports</span>
                <span className="text-white font-semibold">
                  {selectedScan.hosts_up} / {selectedScan.total_open_ports}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Risk Findings</span>
                <span className="text-orange-300 font-semibold">
                  {selectedScan.risk_findings_count}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Status</span>
                <StatusBadge status={selectedScan.status} />
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href={api.reportDownloadUrl("pdf", selectedScan.id)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 hover:from-cyan-400 hover:to-blue-500 transition-all"
              >
                <FileDown className="h-4 w-4" aria-hidden="true" />
                Download Formal PDF Report
              </a>
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={api.reportDownloadUrl("csv", selectedScan.id)}
                  className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  Export CSV
                </a>
                <a
                  href={api.reportDownloadUrl("json", selectedScan.id)}
                  className="flex items-center justify-center gap-2 rounded-xl border border-blue-500/40 bg-blue-500/15 px-3 py-2.5 text-xs font-semibold text-blue-200 hover:bg-blue-500/25"
                >
                  <FileJson className="h-4 w-4" aria-hidden="true" />
                  Export JSON
                </a>
              </div>
            </div>
          </div>

          {/* Right: Report Blueprint Preview */}
          <div className="lg:col-span-7 soc-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <p className="text-xs uppercase tracking-wider text-cyan-400 font-semibold">
                  Report Blueprint
                </p>
                <h2 className="text-lg font-bold text-white">
                  AUTHORIZED PORT AND SERVICE INVENTORY (APSI)
                </h2>
              </div>
              <ShieldCheck className="h-6 w-6 text-cyan-400" aria-hidden="true" />
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              The generated PDF document includes all required cybersecurity assessment sections:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {[
                "1. Project Title & Assessment Metadata",
                "2. Scan Summary & Telemetry Metrics",
                "3. Discovered Host Inventory",
                "4. Open Port & Service Version Table",
                "5. Policy-Based Security Risk Analysis",
                "6. Intended Baseline Comparison Table",
                "7. Prioritized Security Recommendations",
                "8. Executive Assessment Conclusion",
              ].map((section) => (
                <div
                  key={section}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5 text-slate-200"
                >
                  {section}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

