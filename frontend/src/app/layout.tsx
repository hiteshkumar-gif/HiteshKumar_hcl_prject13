import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/AppContext";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "APSI | Authorized Port and Service Inventory",
  description:
    "Network security monitoring, authorized Nmap port & service inventory, policy-based risk analysis, and baseline compliance dashboard.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
