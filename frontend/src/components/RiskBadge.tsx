import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
} from "lucide-react";

const RISK_STYLES: Record<
  string,
  { bg: string; text: string; border: string; Icon: typeof AlertOctagon }
> = {
  Critical: {
    bg: "bg-red-500/15",
    text: "text-red-300",
    border: "border-red-500/45",
    Icon: AlertOctagon,
  },
  High: {
    bg: "bg-orange-500/15",
    text: "text-orange-300",
    border: "border-orange-500/45",
    Icon: ShieldAlert,
  },
  Medium: {
    bg: "bg-amber-500/15",
    text: "text-amber-300",
    border: "border-amber-500/45",
    Icon: AlertTriangle,
  },
  Low: {
    bg: "bg-sky-500/15",
    text: "text-sky-300",
    border: "border-sky-500/45",
    Icon: Info,
  },
  Informational: {
    bg: "bg-emerald-500/15",
    text: "text-emerald-300",
    border: "border-emerald-500/45",
    Icon: CheckCircle2,
  },
};

export function RiskBadge({ level }: { level: string }) {
  const style = RISK_STYLES[level] || RISK_STYLES.Informational;
  const { Icon } = style;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{level}</span>
    </span>
  );
}

const STATUS_STYLES: Record<string, string> = {
  Match: "bg-emerald-500/15 text-emerald-300 border-emerald-500/45",
  Approved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/45",
  Active: "bg-cyan-500/15 text-cyan-300 border-cyan-500/45",
  completed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/45",
  running: "bg-cyan-500/15 text-cyan-300 border-cyan-500/45",
  queued: "bg-blue-500/15 text-blue-300 border-blue-500/45",
  Unexpected: "bg-red-500/15 text-red-300 border-red-500/45",
  failed: "bg-red-500/15 text-red-300 border-red-500/45",
  "Review Required": "bg-orange-500/15 text-orange-300 border-orange-500/45",
  Missing: "bg-amber-500/15 text-amber-300 border-amber-500/45",
  stopped: "bg-slate-500/20 text-slate-300 border-slate-500/45",
};

export function StatusBadge({ status }: { status: string }) {
  const cls =
    STATUS_STYLES[status] || "bg-slate-500/15 text-slate-300 border-slate-500/40";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${cls}`}
    >
      {status}
    </span>
  );
}

