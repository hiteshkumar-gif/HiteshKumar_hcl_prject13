"use client";

import { Eye, FileDown, FileJson, FileSpreadsheet, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAppContext } from "@/components/AppContext";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { RiskBadge, StatusBadge } from "@/components/RiskBadge";
import { api } from "@/lib/api";
import type { ScanDetail, ScanRecord } from "@/lib/types";

export default function ScanHistoryPage() {
  const { refreshTick, triggerRefresh } = useAppContext();
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDetail, setSelectedDetail] = useState<ScanDetail | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScanRecord | null>(null);

  const loadScans = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.listScans(true);
      setScans(list);
    } catch {
      setScans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadScans();
  }, [loadScans, refreshTick]);

  const handleViewDetail = async (id: number) => {
    try {
      const detail = await api.getScanDetail(id);
      setSelectedDetail(detail);
    } catch {
      // ignore
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await api.deleteScan(deleteTarget.id);
    if (selectedDetail?.id === deleteTarget.id) {
      setSelectedDetail(null);
    }
    setDeleteTarget(null);
    triggerRefresh();
    loadScans();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Scan History</h1>
        <p className="mt-1 text-sm text-slate-400">
          Persistent SQLite audit trail of all live Nmap scans and Demo Mode snapshots.
        </p>
      </div>

      <div className="soc-card rounded-2xl p-5">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">Loading scan history...</p>
        ) : scans.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">
            No scans recorded in database yet.
          </p>
        ) : (
          <div className="table-wrapper border border-slate-800 bg-slate-950/50" tabIndex={0}>
            <table className="apsi-table text-left text-sm">
              <caption className="visually-hidden">Completed and active scan history</caption>
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-300">
                  <th className="px-4 py-3">Scan ID</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Scan Type</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Open Ports</th>
                  <th className="px-4 py-3">Risk Findings</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {scans.map((scan) => (
                  <tr key={scan.id} className="hover:bg-cyan-500/5">
                    <td className="px-4 py-3 font-mono-tech text-xs font-semibold text-white">
                      <div className="flex items-center gap-2">
                        <span>{scan.scan_uid}</span>
                        {scan.is_demo ? (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                            DEMO
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-xs text-cyan-300">{scan.target}</td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-300">
                      {scan.scan_type.replace("_", " ")}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {new Date(scan.started_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-xs font-bold text-white">
                      {scan.total_open_ports}
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-xs font-bold text-orange-300">
                      {scan.risk_findings_count}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={scan.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleViewDetail(scan.id)}
                          title="View scan results"
                          aria-label={`View results for ${scan.scan_uid}`}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <a
                          href={api.reportDownloadUrl("pdf", scan.id)}
                          title="Download PDF"
                          aria-label={`Download PDF report for ${scan.scan_uid}`}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200"
                        >
                          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        <a
                          href={api.reportDownloadUrl("csv", scan.id)}
                          title="Export CSV"
                          aria-label={`Export CSV for ${scan.scan_uid}`}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        <a
                          href={api.reportDownloadUrl("json", scan.id)}
                          title="Export JSON"
                          aria-label={`Export JSON for ${scan.scan_uid}`}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-blue-400/50 hover:text-blue-200"
                        >
                          <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(scan)}
                          title="Delete scan"
                          aria-label={`Delete ${scan.scan_uid}`}
                          className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-red-500/50 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Selected Scan Preview Panel */}
      {selectedDetail ? (
        <section className="soc-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">
                Scan Snapshot: {selectedDetail.scan_uid}
              </h2>
              <p className="text-xs text-slate-400">
                Target: {selectedDetail.target} &bull; {selectedDetail.hosts_up} host(s) up &bull;{" "}
                {selectedDetail.total_open_ports} open port(s)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
            >
              Close Preview
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Discovered Services ({selectedDetail.services.length})
              </h3>
              <div className="max-h-64 overflow-y-auto space-y-1.5">
                {selectedDetail.services.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                  >
                    <span className="font-mono-tech text-slate-200">
                      {s.ip_address}:{s.port}/{s.protocol} ({s.service_name})
                    </span>
                    <RiskBadge level={s.risk_level} />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Security Alerts ({selectedDetail.alerts.length})
              </h3>
              <div className="max-h-64 overflow-y-auto space-y-1.5">
                {selectedDetail.alerts.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{a.title}</span>
                      <RiskBadge level={a.risk_level} />
                    </div>
                    <p className="mt-1 text-slate-400">{a.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Scan Record?"
        message={`Remove scan ${deleteTarget?.scan_uid || ""} (${deleteTarget?.target || ""}) and all associated host, service, and alert records from SQLite?`}
        confirmLabel="Delete Scan"
        destructive
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

