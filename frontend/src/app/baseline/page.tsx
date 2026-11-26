"use client";

import { GitCompare, Plus, Save, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useAppContext } from "@/components/AppContext";
import { StatusBadge } from "@/components/RiskBadge";
import { SortableTable, type ColumnDef } from "@/components/SortableTable";
import { api } from "@/lib/api";
import type { Baseline, BaselineComparisonRow, BaselineRule } from "@/lib/types";

export default function BaselinePage() {
  const { mode, refreshTick, triggerRefresh, isDemoData } = useAppContext();

  const [baselines, setBaselines] = useState<Baseline[]>([]);
  const [selectedBaselineId, setSelectedBaselineId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editTargetHost, setEditTargetHost] = useState("default");
  const [editDesc, setEditDesc] = useState("");
  const [editRules, setEditRules] = useState<BaselineRule[]>([]);

  const [newPort, setNewPort] = useState("443");
  const [newService, setNewService] = useState("https");
  const [newProto, setNewProto] = useState<"tcp" | "udp">("tcp");
  const [newReview, setNewReview] = useState(false);

  const [comparison, setComparison] = useState<BaselineComparisonRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("All");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [blList, compRows] = await Promise.all([
        api.listBaselines(),
        api.compareBaseline({ mode }),
      ]);
      setBaselines(blList);
      setComparison(compRows);
      if (blList.length > 0 && selectedBaselineId === null) {
        const first = blList[0];
        setSelectedBaselineId(first.id);
        setEditName(first.name);
        setEditTargetHost(first.target_host);
        setEditDesc(first.description);
        setEditRules(first.rules);
      }
    } catch {
      // ignore
    }
  }, [mode, selectedBaselineId]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshTick]);

  const selectBaseline = (b: Baseline) => {
    setSelectedBaselineId(b.id);
    setEditName(b.name);
    setEditTargetHost(b.target_host);
    setEditDesc(b.description);
    setEditRules(b.rules);
    setMessage(null);
  };

  const addRule = () => {
    const portNum = Number(newPort);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535 || !newService.trim()) {
      return;
    }
    setEditRules((prev) => [
      ...prev,
      {
        port: portNum,
        protocol: newProto,
        expected_service: newService.trim().toLowerCase(),
        expected_state: "open",
        review_required: newReview,
        notes: "",
      },
    ]);
    setNewPort("");
    setNewService("");
    setNewReview(false);
  };

  const removeRule = (idx: number) => {
    setEditRules((prev) => prev.filter((_, i) => i !== idx));
  };

  const saveBaseline = async () => {
    if (selectedBaselineId === null) return;
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateBaseline(selectedBaselineId, {
        name: editName,
        target_host: editTargetHost,
        description: editDesc,
        rules: editRules.map((r) => ({
          port: r.port,
          protocol: r.protocol,
          expected_service: r.expected_service,
          expected_state: r.expected_state,
          review_required: r.review_required,
          notes: r.notes || "",
        })),
      });
      setBaselines((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      const refreshedComp = await api.compareBaseline({ mode });
      setComparison(refreshedComp);
      triggerRefresh();
      setMessage("Baseline saved and comparison re-evaluated.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save baseline");
    } finally {
      setSaving(false);
    }
  };

  const createNewBaseline = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const created = await api.createBaseline({
        name: "Custom Lab Host Baseline",
        target_host: "127.0.0.1",
        description: "Custom expected port & service profile",
        is_active: true,
        rules: [
          {
            port: 22,
            protocol: "tcp",
            expected_service: "ssh",
            expected_state: "open",
            review_required: true,
          },
        ],
      });
      setBaselines((prev) => [...prev, created]);
      selectBaseline(created);
      setMessage("Created new host baseline profile.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to create baseline");
    } finally {
      setSaving(false);
    }
  };

  const filteredComparison =
    statusFilter === "All"
      ? comparison
      : comparison.filter((r) => r.status === statusFilter);

  const columns: ColumnDef<BaselineComparisonRow>[] = [
    {
      key: "host",
      label: "Host",
      sortable: true,
      sortValue: (r) => r.host,
      render: (r) => (
        <div>
          <span className="font-mono-tech font-semibold text-cyan-300">{r.host}</span>
          {r.hostname ? <p className="text-[11px] text-slate-400">{r.hostname}</p> : null}
        </div>
      ),
    },
    {
      key: "port",
      label: "Port",
      sortable: true,
      type: "number",
      sortValue: (r) => r.port,
      render: (r) => (
        <span className="font-mono-tech font-bold text-white">
          {r.port}/{r.protocol}
        </span>
      ),
    },
    {
      key: "expected",
      label: "Expected Service",
      sortable: true,
      sortValue: (r) => r.expected_service || "",
      render: (r) => (
        <span className="font-mono-tech text-xs text-slate-300">
          {r.expected_service || "-"}
        </span>
      ),
    },
    {
      key: "detected",
      label: "Detected Service",
      sortable: true,
      sortValue: (r) => r.detected_service || "",
      render: (r) => (
        <div>
          <span className="font-mono-tech text-xs font-semibold text-cyan-200">
            {r.detected_service || "-"}
          </span>
          {r.detected_version ? (
            <p className="text-[11px] text-slate-400">{r.detected_version}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "recommendation",
      label: "Recommendation",
      render: (r) => <p className="text-xs text-slate-300 max-w-md">{r.recommendation}</p>,
    },
  ];

  const stats = {
    Match: comparison.filter((c) => c.status === "Match").length,
    Unexpected: comparison.filter((c) => c.status === "Unexpected").length,
    Missing: comparison.filter((c) => c.status === "Missing").length,
    "Review Required": comparison.filter((c) => c.status === "Review Required").length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white">
              Intended Environment &amp; Baseline Comparison
            </h1>
            {isDemoData ? (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                DEMO DATASET
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Define expected ports and services per lab host and automatically detect unexpected,
            missing, or mismatched services.
          </p>
        </div>
        <button
          type="button"
          onClick={createNewBaseline}
          className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Host Baseline
        </button>
      </div>

      {/* Baseline Editor */}
      <section className="soc-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {baselines.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => selectBaseline(b)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selectedBaselineId === b.id
                    ? "border border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                    : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white"
                }`}
              >
                {b.name} ({b.target_host})
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={saveBaseline}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving..." : "Save Baseline Policy"}
          </button>
        </div>

        {message ? (
          <p className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200">
            {message}
          </p>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Baseline Name</label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Target Host (IP or &quot;default&quot;)
            </label>
            <input
              type="text"
              value={editTargetHost}
              onChange={(e) => setEditTargetHost(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono-tech text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Description</label>
            <input
              type="text"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        {/* Rules List */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Expected Ports &amp; Services
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {editRules.map((rule, idx) => (
              <div
                key={`${rule.port}-${rule.protocol}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono-tech font-bold text-cyan-300">
                    {rule.port}/{rule.protocol}
                  </span>{" "}
                  <span className="font-semibold text-white">&mdash; {rule.expected_service}</span>
                  {rule.review_required ? (
                    <span className="ml-2 rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] text-orange-300">
                      Review
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => removeRule(idx)}
                  aria-label={`Remove rule for port ${rule.port}`}
                  className="text-slate-400 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <input
              type="number"
              min={1}
              max={65535}
              value={newPort}
              onChange={(e) => setNewPort(e.target.value)}
              placeholder="Port (e.g. 443)"
              className="w-32 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono-tech text-xs text-white"
            />
            <select
              value={newProto}
              onChange={(e) => setNewProto(e.target.value as "tcp" | "udp")}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            >
              <option value="tcp">TCP</option>
              <option value="udp">UDP</option>
            </select>
            <input
              type="text"
              value={newService}
              onChange={(e) => setNewService(e.target.value)}
              placeholder="Expected service (e.g. https)"
              className="w-52 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            />
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 px-2">
              <input
                type="checkbox"
                checked={newReview}
                onChange={(e) => setNewReview(e.target.checked)}
                className="accent-cyan-400"
              />
              Requires Review
            </label>
            <button
              type="button"
              onClick={addRule}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Rule
            </button>
          </div>
        </div>
      </section>

      {/* Comparison Summary & Table */}
      <section className="soc-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            Baseline Comparison Results
          </h2>
          <div className="flex flex-wrap gap-2">
            {(["All", "Match", "Unexpected", "Missing", "Review Required"] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === st
                      ? "border border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                      : "border border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white"
                  }`}
                >
                  {st}
                  {st !== "All" ? ` (${stats[st]})` : ` (${comparison.length})`}
                </button>
              )
            )}
          </div>
        </div>

        <SortableTable
          caption="Baseline comparison between expected and detected services"
          rows={filteredComparison}
          columns={columns}
          rowKey={(r, i) => `${r.host}-${r.port}-${r.status}-${i}`}
          emptyMessage="Run a scan or load Demo Mode to compare actual services against your baseline."
        />
      </section>
    </div>
  );
}

