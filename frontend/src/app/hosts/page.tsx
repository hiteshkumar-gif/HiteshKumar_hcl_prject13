"use client";

import { ArrowRight, Cpu, Server, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppContext } from "@/components/AppContext";
import { RiskBadge, StatusBadge } from "@/components/RiskBadge";
import { api } from "@/lib/api";
import type { HostRecord } from "@/lib/types";

export default function HostsPage() {
  const { mode, refreshTick, isDemoData, loadDemo } = useAppContext();
  const [hosts, setHosts] = useState<HostRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .listHosts(mode)
      .then(setHosts)
      .catch(() => setHosts([]))
      .finally(() => setLoading(false));
  }, [mode, refreshTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white">Host Inventory</h1>
            {isDemoData ? (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                DEMO DATASET
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Select any discovered host to inspect open ports, service versions, OS details, and
            risk history.
          </p>
        </div>

        <Link
          href="/scanner"
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
        >
          Discover More Hosts
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl bg-slate-900/70 border border-slate-800" />
          ))}
        </div>
      ) : hosts.length === 0 ? (
        <div className="soc-card rounded-2xl p-10 text-center space-y-4">
          <Server className="mx-auto h-10 w-10 text-cyan-400" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-white">No Hosts Inventoried Yet</h2>
          <p className="text-sm text-slate-400">
            Run a network scan or load the Demo Mode lab dataset to inspect host details.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href="/scanner"
              className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              Open Network Scanner
            </Link>
            <button
              type="button"
              onClick={loadDemo}
              className="rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              Load Demo Mode
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {hosts.map((host) => (
            <Link
              key={host.id}
              href={`/hosts/${encodeURIComponent(host.ip_address)}`}
              className="soc-card soc-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono-tech text-lg font-bold text-white">
                      {host.ip_address}
                    </p>
                    <p className="text-xs text-slate-400">
                      {host.hostname || "Hostname unresolved"}
                    </p>
                  </div>
                  <StatusBadge status={host.status} />
                </div>

                <div className="mt-4 space-y-2 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-3.5 w-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      OS: {host.os_name || "Not fingerprinted (non-privileged scan)"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-3.5 w-3.5 text-orange-400 shrink-0" aria-hidden="true" />
                    <span>
                      Risk Score: <strong className="text-white">{host.risk_score}/100</strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-800 pt-3">
                <div className="flex items-center gap-2">
                  <RiskBadge level={host.highest_risk} />
                  <span className="text-xs text-slate-400">
                    {host.open_ports_count} open port(s)
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300">
                  Details <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

