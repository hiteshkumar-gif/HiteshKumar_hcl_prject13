"use client";

import { AlertTriangle, Plus, Save, ShieldAlert, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { NmapStatus, RiskLevel, RiskPolicyRule, ScannerSettings, ScanType } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<ScannerSettings | null>(null);
  const [nmap, setNmap] = useState<NmapStatus | null>(null);
  const [policies, setPolicies] = useState<RiskPolicyRule[]>([]);
  const [newTarget, setNewTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getSettings(), api.listRiskPolicies()])
      .then(([cfg, pols]) => {
        setSettings(cfg.scanner);
        setNmap(cfg.nmap);
        setPolicies(pols);
      })
      .catch(() => {});
  }, []);

  const addAllowedTarget = () => {
    const trimmed = newTarget.trim();
    if (!trimmed || !settings) return;
    if (settings.explicit_allowed_targets.includes(trimmed)) return;
    setSettings({
      ...settings,
      explicit_allowed_targets: [...settings.explicit_allowed_targets, trimmed],
    });
    setNewTarget("");
  };

  const removeAllowedTarget = (entry: string) => {
    if (!settings) return;
    setSettings({
      ...settings,
      explicit_allowed_targets: settings.explicit_allowed_targets.filter((t) => t !== entry),
    });
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.scanner);
      setStatusMsg("Scanner security settings saved to allowed_targets.json.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const togglePolicy = async (rule: RiskPolicyRule) => {
    const updated = await api.updateRiskPolicy(rule.id, { enabled: !rule.enabled });
    setPolicies((prev) => prev.map((r) => (r.id === rule.id ? updated : r)));
  };

  const changePolicySeverity = async (rule: RiskPolicyRule, risk_level: RiskLevel) => {
    const updated = await api.updateRiskPolicy(rule.id, { risk_level });
    setPolicies((prev) => prev.map((r) => (r.id === rule.id ? updated : r)));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Scanner &amp; Security Policy Settings</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage authorized lab target allowlists, scan guardrails, risk classification rules, and
          baseline configuration.
        </p>
      </div>

      {/* Mandatory Authorization Legal/Ethics Warning */}
      <div
        role="alert"
        className="rounded-2xl border border-red-500/45 bg-red-500/10 p-5 flex items-start gap-3.5"
      >
        <AlertTriangle className="h-6 w-6 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-red-200">
            Authorized Use Only &mdash; Network Scanning Governance Warning
          </h2>
          <p className="text-xs leading-relaxed text-red-100/90">
            Port and service scanning must <strong>only</strong> be conducted against networks,
            hosts, and lab environments that you own or have explicit written authorization to
            assess. Unauthorized scanning of external or public networks may violate institutional
            acceptable-use policies and applicable cybersecurity laws.
          </p>
        </div>
      </div>

      {settings ? (
        <section className="soc-card rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Scanner Configuration &amp; Guardrails
              </h2>
              <p className="text-xs text-slate-400">
                Nmap Status:{" "}
                <span className={nmap?.installed ? "text-emerald-400" : "text-amber-300"}>
                  {nmap?.installed ? nmap.version || "Installed" : "Not installed on PATH"}
                </span>
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Saving..." : "Save Scanner Config"}
            </button>
          </div>

          {statusMsg ? (
            <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
              {statusMsg}
            </p>
          ) : null}
          {errorMsg ? (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              {errorMsg}
            </p>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Scan Timeout (seconds)
              </label>
              <input
                type="number"
                min={10}
                max={600}
                value={settings.scan_timeout_seconds}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    scan_timeout_seconds: Number(e.target.value) || 120,
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono-tech text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Maximum Target Limit per Scan
              </label>
              <input
                type="number"
                min={1}
                max={512}
                value={settings.max_targets_per_scan}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    max_targets_per_scan: Number(e.target.value) || 64,
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono-tech text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Default Scan Profile
              </label>
              <select
                value={settings.default_scan_profile}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    default_scan_profile: e.target.value as ScanType,
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
              >
                <option value="basic">Basic Port Scan</option>
                <option value="service_detection">Service Detection Scan</option>
                <option value="host_discovery">Lab Host Discovery</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-slate-200">
              <input
                type="checkbox"
                checked={settings.allow_localhost}
                onChange={(e) =>
                  setSettings({ ...settings, allow_localhost: e.target.checked })
                }
                className="accent-cyan-400"
              />
              Allow Localhost Loopback (127.0.0.1)
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-slate-200">
              <input
                type="checkbox"
                checked={settings.allow_private_rfc1918}
                onChange={(e) =>
                  setSettings({ ...settings, allow_private_rfc1918: e.target.checked })
                }
                className="accent-cyan-400"
              />
              Allow Private RFC1918 Lab Subnets
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-slate-200">
              <input
                type="checkbox"
                checked={settings.blocked_public_by_default}
                onChange={(e) =>
                  setSettings({ ...settings, blocked_public_by_default: e.target.checked })
                }
                className="accent-cyan-400"
              />
              Block Public Internet IPs by Default
            </label>
          </div>

          {/* Allowed Lab Networks */}
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Explicitly Allowlisted Lab Targets &amp; Networks (allowed_targets.json)
            </p>
            <div className="flex flex-wrap gap-2">
              {settings.explicit_allowed_targets.map((entry) => (
                <span
                  key={entry}
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 font-mono-tech text-xs text-cyan-200"
                >
                  {entry}
                  <button
                    type="button"
                    onClick={() => removeAllowedTarget(entry)}
                    aria-label={`Remove ${entry}`}
                    className="text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 max-w-md">
              <input
                type="text"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                placeholder="Add IP or CIDR (e.g. 192.168.100.0/24)"
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono-tech text-xs text-white"
              />
              <button
                type="button"
                onClick={addAllowedTarget}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Risk Policy Configuration */}
      <section className="soc-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-orange-400" aria-hidden="true" />
              Risk Policy Configuration
            </h2>
            <p className="text-xs text-slate-400">
              Enable, disable, or tune severity levels for policy-based service risk evaluation.
            </p>
          </div>
          <Link
            href="/baseline"
            className="rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            Edit Baseline Rules &rarr;
          </Link>
        </div>

        <div className="space-y-2.5">
          {policies.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white">{rule.title}</span>
                  {rule.port ? (
                    <span className="font-mono-tech rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-cyan-300">
                      Port {rule.port}
                    </span>
                  ) : null}
                </div>
                <p className="text-slate-400">{rule.reason}</p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <select
                  aria-label={`Severity for ${rule.title}`}
                  value={rule.risk_level}
                  onChange={(e) => changePolicySeverity(rule, e.target.value as RiskLevel)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {(["Critical", "High", "Medium", "Low", "Informational"] as const).map(
                    (lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    )
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => togglePolicy(rule)}
                  className={`rounded-lg border px-3 py-1.5 font-semibold transition-colors ${
                    rule.enabled
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                      : "border-slate-700 bg-slate-800 text-slate-400"
                  }`}
                >
                  {rule.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

