export type ScanType = "basic" | "service_detection" | "host_discovery";
export type RiskLevel = "Critical" | "High" | "Medium" | "Low" | "Informational";
export type DataMode = "auto" | "real" | "demo";

export interface NmapStatus {
  installed: boolean;
  binary_path: string | null;
  version: string | null;
}

export interface ScanRecord {
  id: number;
  scan_uid: string;
  target: string;
  scan_type: ScanType | string;
  status: "queued" | "running" | "completed" | "failed" | "stopped" | string;
  progress: number;
  progress_message: string;
  is_demo: boolean;
  total_hosts: number;
  hosts_up: number;
  total_open_ports: number;
  total_services: number;
  risk_findings_count: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  info_count: number;
  command_summary: string;
  error_message: string | null;
  duration_seconds: number | null;
  started_at: string;
  completed_at: string | null;
}

export interface HostRecord {
  id: number;
  scan_id: number;
  ip_address: string;
  hostname: string | null;
  mac_address: string | null;
  vendor: string | null;
  status: string;
  os_name: string | null;
  os_accuracy: number | null;
  open_ports_count: number;
  risk_score: number;
  highest_risk: RiskLevel | string;
  is_demo: boolean;
  last_seen_at: string;
}

export interface ServiceRecord {
  id: number;
  scan_id: number;
  host_id: number;
  ip_address: string;
  hostname: string | null;
  port: number;
  protocol: string;
  state: string;
  service_name: string;
  product: string | null;
  version: string | null;
  extrainfo: string | null;
  risk_level: RiskLevel | string;
  status: string;
  is_demo: boolean;
  detected_at: string;
}

export interface AlertRecord {
  id: number;
  scan_id: number;
  host_id: number | null;
  ip_address: string;
  port: number | null;
  protocol: string | null;
  service_name: string;
  risk_level: RiskLevel | string;
  rule_id: string;
  title: string;
  reason: string;
  mitigation: string;
  acknowledged: boolean;
  is_demo: boolean;
  detected_at: string;
}

export interface ScanDetail extends ScanRecord {
  hosts: HostRecord[];
  services: ServiceRecord[];
  alerts: AlertRecord[];
}

export interface DashboardResponse {
  has_data: boolean;
  is_demo_data: boolean;
  has_real_scans: boolean;
  has_demo_scans: boolean;
  selected_scan_id?: number;
  selected_scan_uid?: string;
  nmap: NmapStatus;
  active_scan: {
    id: number;
    scan_uid: string;
    target: string;
    status: string;
    progress: number;
    progress_message: string;
  } | null;
  stats: {
    total_hosts_scanned: number;
    total_open_ports: number;
    services_detected: number;
    high_risk_services: number;
    scans_completed: number;
    last_scan_timestamp: string | null;
  };
  charts: {
    open_ports_distribution: { name: string; count: number }[];
    services_distribution: { name: string; count: number }[];
    risk_classification: { name: string; value: number }[];
    host_discovery_overview: {
      host: string;
      hostname: string;
      openPorts: number;
      riskScore: number;
    }[];
  };
  recent_scans: ScanRecord[];
  security_alerts: AlertRecord[];
  host_summary: HostRecord[];
}

export interface BaselineRule {
  id?: number;
  baseline_id?: number;
  port: number;
  protocol: "tcp" | "udp";
  expected_service: string;
  expected_state: "open" | "filtered" | "closed";
  review_required: boolean;
  notes?: string | null;
}

export interface Baseline {
  id: number;
  name: string;
  target_host: string;
  description: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  rules: BaselineRule[];
}

export interface BaselineComparisonRow {
  host: string;
  hostname: string | null;
  port: number;
  protocol: string;
  expected_service: string | null;
  detected_service: string | null;
  detected_version: string | null;
  status: "Match" | "Unexpected" | "Missing" | "Review Required";
  risk_level: string;
  recommendation: string;
  baseline_name: string;
}

export interface RiskPolicyRule {
  id: number;
  rule_key: string;
  port: number | null;
  service_pattern: string | null;
  risk_level: RiskLevel;
  title: string;
  reason: string;
  mitigation: string;
  enabled: boolean;
  flag_unapproved_ports: boolean;
}

export interface ScannerSettings {
  allow_localhost: boolean;
  allow_private_rfc1918: boolean;
  explicit_allowed_targets: string[];
  blocked_public_by_default: boolean;
  scan_timeout_seconds: number;
  max_targets_per_scan: number;
  default_scan_profile: ScanType;
}

