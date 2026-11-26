import type {
  AlertRecord,
  Baseline,
  BaselineComparisonRow,
  BaselineRule,
  DashboardResponse,
  DataMode,
  HostRecord,
  NmapStatus,
  RiskPolicyRule,
  ScanDetail,
  ScannerSettings,
  ScanRecord,
  ScanType,
  ServiceRecord,
} from "./types";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // keep default status error
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getDashboard: (mode: DataMode = "auto") =>
    apiFetch<DashboardResponse>(`/api/dashboard?mode=${mode}`),

  getScanProfiles: () =>
    apiFetch<{
      nmap: NmapStatus;
      profiles: { id: ScanType; label: string; summary: string }[];
    }>("/api/scans/profiles"),

  startScan: (target: string, scan_type: ScanType) =>
    apiFetch<ScanRecord>("/api/scans/start", {
      method: "POST",
      body: JSON.stringify({ target, scan_type }),
    }),

  stopScan: (scanId: number) =>
    apiFetch<{ scan_id: number; stopped: boolean }>(`/api/scans/${scanId}/stop`, {
      method: "POST",
    }),

  deleteScan: (scanId: number) =>
    apiFetch<{ deleted: boolean; scan_id: number }>(`/api/scans/${scanId}`, {
      method: "DELETE",
    }),

  listScans: (includeDemo = true) =>
    apiFetch<ScanRecord[]>(`/api/scans?include_demo=${includeDemo}`),

  getScanDetail: (scanId: number) => apiFetch<ScanDetail>(`/api/scans/${scanId}`),

  loadDemoDataset: () =>
    apiFetch<ScanRecord>("/api/scans/demo/load", { method: "POST" }),

  clearDemoDataset: () =>
    apiFetch<{ removed_demo_scans: number }>("/api/scans/demo/clear", {
      method: "DELETE",
    }),

  listHosts: (mode: DataMode | "all" = "auto", scanId?: number) => {
    const params = new URLSearchParams({ mode });
    if (scanId !== undefined) params.set("scan_id", String(scanId));
    return apiFetch<HostRecord[]>(`/api/hosts?${params.toString()}`);
  },

  getHostDetail: (ip: string, scanId?: number) => {
    const params = scanId !== undefined ? `?scan_id=${scanId}` : "";
    return apiFetch<{
      host: HostRecord;
      services: ServiceRecord[];
      alerts: AlertRecord[];
      scan_history: ScanRecord[];
    }>(`/api/hosts/${encodeURIComponent(ip)}${params}`);
  },

  listServices: (filters?: {
    mode?: DataMode | "all";
    host?: string;
    port?: string;
    service?: string;
    risk_level?: string;
    scan_id?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.mode) params.set("mode", filters.mode);
    if (filters?.host) params.set("host", filters.host);
    if (filters?.port) params.set("port", filters.port);
    if (filters?.service) params.set("service", filters.service);
    if (filters?.risk_level && filters.risk_level !== "All") {
      params.set("risk_level", filters.risk_level);
    }
    if (filters?.scan_id !== undefined) params.set("scan_id", String(filters.scan_id));
    return apiFetch<ServiceRecord[]>(`/api/services?${params.toString()}`);
  },

  listAlerts: (filters?: {
    mode?: DataMode | "all";
    risk_level?: string;
    host?: string;
    scan_id?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.mode) params.set("mode", filters.mode);
    if (filters?.risk_level && filters.risk_level !== "All") {
      params.set("risk_level", filters.risk_level);
    }
    if (filters?.host) params.set("host", filters.host);
    if (filters?.scan_id !== undefined) params.set("scan_id", String(filters.scan_id));
    return apiFetch<AlertRecord[]>(`/api/alerts?${params.toString()}`);
  },

  acknowledgeAlert: (alertId: number) =>
    apiFetch<AlertRecord>(`/api/alerts/${alertId}/acknowledge`, { method: "POST" }),

  listRiskPolicies: () => apiFetch<RiskPolicyRule[]>("/api/alerts/policies"),

  updateRiskPolicy: (
    ruleId: number,
    payload: Partial<Pick<RiskPolicyRule, "risk_level" | "enabled" | "reason" | "mitigation">>
  ) =>
    apiFetch<RiskPolicyRule>(`/api/alerts/policies/${ruleId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listBaselines: () => apiFetch<Baseline[]>("/api/baselines"),

  createBaseline: (payload: {
    name: string;
    target_host: string;
    description: string;
    is_active: boolean;
    rules: BaselineRule[];
  }) =>
    apiFetch<Baseline>("/api/baselines", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateBaseline: (
    id: number,
    payload: {
      name?: string;
      target_host?: string;
      description?: string;
      is_active?: boolean;
      rules?: BaselineRule[];
    }
  ) =>
    apiFetch<Baseline>(`/api/baselines/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteBaseline: (id: number) =>
    apiFetch<{ deleted: boolean }>(`/api/baselines/${id}`, { method: "DELETE" }),

  compareBaseline: (params?: {
    scan_id?: number;
    baseline_id?: number;
    host?: string;
    mode?: DataMode;
  }) => {
    const q = new URLSearchParams();
    if (params?.scan_id !== undefined) q.set("scan_id", String(params.scan_id));
    if (params?.baseline_id !== undefined) q.set("baseline_id", String(params.baseline_id));
    if (params?.host) q.set("host", params.host);
    if (params?.mode) q.set("mode", params.mode);
    return apiFetch<BaselineComparisonRow[]>(`/api/baselines/compare?${q.toString()}`);
  },

  getSettings: () =>
    apiFetch<{ scanner: ScannerSettings; nmap: NmapStatus }>("/api/settings"),

  updateSettings: (payload: ScannerSettings) =>
    apiFetch<{ scanner: ScannerSettings; nmap: NmapStatus }>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  reportDownloadUrl: (format: "pdf" | "csv" | "json", scanId?: number) => {
    const q = scanId !== undefined ? `?scan_id=${scanId}` : "";
    return `/api/reports/${format}${q}`;
  },
};

