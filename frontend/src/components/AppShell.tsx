"use client";

import {
  Activity,
  Bell,
  FileBarChart2,
  GitCompare,
  History,
  LayoutDashboard,
  Menu,
  Radar,
  Search,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useAppContext } from "./AppContext";
import { RiskBadge } from "./RiskBadge";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/scanner", label: "Network Scanner", icon: Radar },
  { href: "/hosts", label: "Host Inventory", icon: Server },
  { href: "/inventory", label: "Service Inventory", icon: Activity },
  { href: "/alerts", label: "Risk Analysis", icon: ShieldAlert },
  { href: "/baseline", label: "Baseline Comparison", icon: GitCompare },
  { href: "/history", label: "Scan History", icon: History },
  { href: "/reports", label: "Reports", icon: FileBarChart2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { activeScan, nmapStatus, recentAlerts, isDemoData } = useAppContext();

  const [searchQuery, setSearchQuery] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const drawerId = useId();

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    router.push(`/inventory?q=${encodeURIComponent(q)}`);
  };

  const isNavActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const highAlertCount = recentAlerts.filter((a) =>
    ["Critical", "High"].includes(a.risk_level)
  ).length;

  const navLinks = (
    <ul className="space-y-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isNavActive(href);
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                active
                  ? "border border-cyan-400/40 bg-cyan-500/15 text-cyan-200 shadow-[inset_3px_0_0_0_#22d3ee]"
                  : "border border-transparent text-slate-300 hover:border-slate-700/80 hover:bg-slate-800/60 hover:text-white"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? "text-cyan-300" : "text-slate-400 group-hover:text-cyan-300"
                }`}
                aria-hidden="true"
              />
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/90 bg-[#060d1b]/95 backdrop-blur-xl z-30">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800/80 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-gradient-to-br from-cyan-500/25 to-blue-600/25 text-cyan-300">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-wider text-white">APSI SOC</p>
            <p className="truncate text-[11px] text-cyan-400/90">
              Port &amp; Service Inventory
            </p>
          </div>
        </div>

        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4">
          {navLinks}
        </nav>

        <div className="border-t border-slate-800/80 p-4 space-y-2.5">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
            <div className="flex items-center justify-between text-slate-300">
              <span className="font-medium">Scanner Engine</span>
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  nmapStatus?.installed ? "text-emerald-400" : "text-amber-400"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    nmapStatus?.installed ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                  aria-hidden="true"
                />
                {nmapStatus?.installed ? "Nmap Ready" : "Demo / Setup"}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400 truncate">
              {nmapStatus?.installed
                ? nmapStatus.version || "Nmap installed"
                : "Nmap not found on PATH"}
            </p>
          </div>
          <p className="text-[11px] leading-snug text-slate-500">
            Authorized lab networks only. Public IPs blocked by policy.
          </p>
        </div>
      </aside>

      {/* Mobile Modal Navigation Drawer (native <dialog>) */}
      <dialog
        ref={drawerRef}
        id={drawerId}
        aria-label="Mobile Navigation"
        className="apsi-dialog m-0 h-dvh max-h-none w-72 max-w-[82vw] rounded-none border-r border-slate-800 bg-[#060d1b] text-slate-100"
        onCancel={(e) => {
          e.preventDefault();
          setDrawerOpen(false);
        }}
        onClick={(e) => {
          if (e.target === drawerRef.current) setDrawerOpen(false);
        }}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <span className="font-bold tracking-wider text-white">APSI SOC</span>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Mobile Primary" className="flex-1 overflow-y-auto px-3 py-4">
            {navLinks}
          </nav>
        </div>
      </dialog>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#060d1b]/85 px-4 sm:px-6 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              className="lg:hidden rounded-lg border border-slate-700/80 bg-slate-900 p-2 text-slate-300 hover:text-white"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 lg:hidden">
              <ShieldCheck className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <span className="font-bold text-sm text-white">APSI</span>
            </div>

            {/* Global Quick Search */}
            <form onSubmit={handleSearch} className="relative hidden sm:block max-w-md flex-1">
              <label htmlFor="global-soc-search" className="visually-hidden">
                Search hosts, ports, or services
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="global-soc-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search host IP, service, or port..."
                className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 py-1.5 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Scan Status Pill */}
            <Link
              href="/scanner"
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                activeScan
                  ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-200"
                  : isDemoData
                    ? "border-amber-400/45 bg-amber-500/15 text-amber-200"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeScan
                    ? "animate-pulse bg-cyan-400"
                    : isDemoData
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                }`}
                aria-hidden="true"
              />
              <span className="hidden md:inline">
                {activeScan
                  ? `Scanning ${activeScan.target} (${activeScan.progress}%)`
                  : isDemoData
                    ? "Demo Mode Active"
                    : "Scanner Idle"}
              </span>
              <span className="md:hidden">
                {activeScan ? `${activeScan.progress}%` : isDemoData ? "Demo" : "Idle"}
              </span>
            </Link>

            {/* Notifications Button + Dropdown */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label={`Security notifications (${highAlertCount} high or critical)`}
                aria-expanded={notifOpen}
                className="relative rounded-xl border border-slate-700/80 bg-slate-900/90 p-2 text-slate-300 hover:border-cyan-500/50 hover:text-white transition-colors"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {highAlertCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {highAlertCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-700/90 bg-[#0b1426] p-4 shadow-2xl z-50">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <h2 className="text-sm font-semibold text-white">Security Alerts</h2>
                    <Link
                      href="/alerts"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                    >
                      View all
                    </Link>
                  </div>
                  <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto">
                    {recentAlerts.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        No alerts recorded yet.
                      </p>
                    ) : (
                      recentAlerts.slice(0, 5).map((alert) => (
                        <div
                          key={alert.id}
                          className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-tech font-semibold text-slate-200">
                              {alert.ip_address}
                              {alert.port ? `:${alert.port}` : ""}
                            </span>
                            <RiskBadge level={alert.risk_level} />
                          </div>
                          <p className="mt-1 font-medium text-slate-200">{alert.title}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {/* User Profile Placeholder */}
            <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300">
                <User className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-slate-100">SOC Analyst</p>
                <p className="text-[10px] text-slate-400">Lab Admin</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

