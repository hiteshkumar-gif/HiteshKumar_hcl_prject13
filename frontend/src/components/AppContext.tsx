"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import type { AlertRecord, DataMode, NmapStatus } from "@/lib/types";

interface AppContextValue {
  mode: DataMode;
  setMode: (mode: DataMode) => void;
  refreshTick: number;
  triggerRefresh: () => void;
  activeScan: {
    id: number;
    scan_uid: string;
    target: string;
    status: string;
    progress: number;
    progress_message: string;
  } | null;
  nmapStatus: NmapStatus | null;
  recentAlerts: AlertRecord[];
  isDemoData: boolean;
  hasRealScans: boolean;
  hasDemoScans: boolean;
  loadingDemo: boolean;
  loadDemo: () => Promise<void>;
  clearDemo: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<DataMode>("auto");
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeScan, setActiveScan] = useState<AppContextValue["activeScan"]>(null);
  const [nmapStatus, setNmapStatus] = useState<NmapStatus | null>(null);
  const [recentAlerts, setRecentAlerts] = useState<AlertRecord[]>([]);
  const [isDemoData, setIsDemoData] = useState(false);
  const [hasRealScans, setHasRealScans] = useState(false);
  const [hasDemoScans, setHasDemoScans] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const fetchShellState = useCallback(async () => {
    try {
      const dash = await api.getDashboard(mode);
      setActiveScan(dash.active_scan);
      setNmapStatus(dash.nmap);
      setRecentAlerts(dash.security_alerts);
      setIsDemoData(dash.is_demo_data);
      setHasRealScans(dash.has_real_scans);
      setHasDemoScans(dash.has_demo_scans);
    } catch {
      // Backend might still be booting
    }
  }, [mode]);

  useEffect(() => {
    fetchShellState();
  }, [fetchShellState, refreshTick]);

  useEffect(() => {
    if (!activeScan) return;
    const timer = setInterval(() => {
      fetchShellState();
      triggerRefresh();
    }, 2000);
    return () => clearInterval(timer);
  }, [activeScan, fetchShellState, triggerRefresh]);

  const loadDemo = useCallback(async () => {
    setLoadingDemo(true);
    try {
      await api.loadDemoDataset();
      setMode("demo");
      triggerRefresh();
    } finally {
      setLoadingDemo(false);
    }
  }, [triggerRefresh]);

  const clearDemo = useCallback(async () => {
    setLoadingDemo(true);
    try {
      await api.clearDemoDataset();
      setMode("auto");
      triggerRefresh();
    } finally {
      setLoadingDemo(false);
    }
  }, [triggerRefresh]);

  return (
    <AppContext.Provider
      value={{
        mode,
        setMode,
        refreshTick,
        triggerRefresh,
        activeScan,
        nmapStatus,
        recentAlerts,
        isDemoData,
        hasRealScans,
        hasDemoScans,
        loadingDemo,
        loadDemo,
        clearDemo,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppContext must be used inside AppProvider");
  return ctx;
}

