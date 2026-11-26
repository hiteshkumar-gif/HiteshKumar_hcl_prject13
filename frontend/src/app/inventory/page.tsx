"use client";

import { Download, FileJson, Filter, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useAppContext } from "@/components/AppContext";
import { RiskBadge, StatusBadge } from "@/components/RiskBadge";
import { SortableTable, type ColumnDef } from "@/components/SortableTable";
import { api } from "@/lib/api";
import type { ServiceRecord } from "@/lib/types";

function ServiceInventoryContent() {
  const { mode, refreshTick, isDemoData } = useAppContext();
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "";

  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchText, setSearchText] = useState(initialQ);
  const [hostFilter, setHostFilter] = useState("");
  const [portFilter, setPortFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState("All");

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.listServices({
        mode,
        host: hostFilter || undefined,
        port: portFilter || undefined,
        service: serviceFilter || undefined,
        risk_level: riskFilter,
      });
      setServices(rows);
    } catch {
      setServices([]);
    } finally {
      setLoading(false);
    }
  }, [mode, hostFilter, portFilter, serviceFilter, riskFilter]);

  useEffect(() => {
    loadServices();
  }, [loadServices, refreshTick]);

  const filteredServices = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return services;
    return services.filter(
      (s) =>
        s.ip_address.toLowerCase().includes(q) ||
        (s.hostname || "").toLowerCase().includes(q) ||
        String(s.port).includes(q) ||
        s.service_name.toLowerCase().includes(q) ||
        (s.product || "").toLowerCase().includes(q) ||
        (s.version || "").toLowerCase().includes(q)
    );
  }, [services, searchText]);

  const exportClientCsv = () => {
    const header = [
      "Host",
      "Port",
      "Protocol",
      "Service Name",
      "Product",
      "Version",
      "Risk",
      "Status",
    ];
    const lines = [
      header.join(","),
      ...filteredServices.map((s) =>
        [
          s.ip_address,
          s.port,
          s.protocol,
          `"${(s.service_name || "").replace(/"/g, '""')}"`,
          `"${(s.product || "").replace(/"/g, '""')}"`,
          `"${(s.version || "").replace(/"/g, '""')}"`,
          s.risk_level,
          `"${s.status}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "apsi_service_inventory.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportClientJson = () => {
    const blob = new Blob([JSON.stringify(filteredServices, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "apsi_service_inventory.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: ColumnDef<ServiceRecord>[] = [
    {
      key: "host",
      label: "Host",
      sortable: true,
      sortValue: (r) => r.ip_address,
      render: (r) => (
        <div>
          <Link
            href={`/hosts/${encodeURIComponent(r.ip_address)}`}
            className="font-mono-tech font-semibold text-cyan-300 hover:underline"
          >
            {r.ip_address}
          </Link>
          {r.hostname ? (
            <p className="text-[11px] text-slate-400">{r.hostname}</p>
          ) : null}
        </div>
      ),
    },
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
      label: "Service Name",
      sortable: true,
      sortValue: (r) => r.service_name,
      render: (r) => <span className="font-medium text-cyan-200">{r.service_name}</span>,
    },
    {
      key: "version",
      label: "Version",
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-white">Service Inventory</h1>
            {isDemoData ? (
              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                DEMO DATASET
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Searchable, sortable inventory of detected open ports, daemon products, versions, and
            policy status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportClientCsv}
            disabled={filteredServices.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={exportClientJson}
            disabled={filteredServices.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-500/15 px-3.5 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/25 disabled:opacity-40"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="soc-card rounded-2xl p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          <Filter className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          Filter &amp; Search Inventory
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <label htmlFor="inv-search" className="visually-hidden">
              Quick search
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="inv-search"
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Quick search..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>
          <input
            aria-label="Filter by host IP"
            type="text"
            value={hostFilter}
            onChange={(e) => setHostFilter(e.target.value)}
            placeholder="Host IP (e.g. 192.168)"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono-tech text-xs text-white placeholder:text-slate-500"
          />
          <input
            aria-label="Filter by port"
            type="number"
            min={1}
            max={65535}
            value={portFilter}
            onChange={(e) => setPortFilter(e.target.value)}
            placeholder="Port (e.g. 22)"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono-tech text-xs text-white placeholder:text-slate-500"
          />
          <input
            aria-label="Filter by service name"
            type="text"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            placeholder="Service (e.g. ssh, http)"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />
          <select
            aria-label="Filter by risk level"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          >
            {["All", "Critical", "High", "Medium", "Low", "Informational"].map((lvl) => (
              <option key={lvl} value={lvl}>
                Risk: {lvl}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="soc-card rounded-2xl p-5">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">Loading service inventory...</p>
        ) : (
          <SortableTable
            caption="Detected ports and services inventory"
            rows={filteredServices}
            columns={columns}
            rowKey={(r) => r.id}
            emptyMessage="No services match the current filter criteria."
          />
        )}
      </div>
    </div>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="soc-card rounded-2xl p-8 text-sm text-slate-400">Loading...</div>}>
      <ServiceInventoryContent />
    </Suspense>
  );
}

