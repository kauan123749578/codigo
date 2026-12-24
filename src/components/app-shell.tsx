"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { BalanceModalProvider, useBalanceModal } from "./balance-modal-context";
import { StockWatcher } from "./stock-watcher";
import { BottomNav } from "./bottom-nav";
import { MAINTENANCE_TITLE } from "@/lib/maintenance";

const Starfield = dynamic(
  () => import("./starfield").then((m) => m.Starfield),
  { ssr: false }
);

function ShellInner({
  pendingOrders,
  inboxCount,
  maintenanceMessage,
  children,
}: {
  pendingOrders: number;
  inboxCount: number;
  maintenanceMessage: string | null;
  children: React.ReactNode;
}) {
  const { balance, openBalanceModal } = useBalanceModal();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem("mf-sidebar-collapsed");
    if (saved === "0") setCollapsed(false);
  }, []);

  function toggleCollapse() {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem("mf-sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  return (
    <div className="relative flex min-h-screen bg-[#050505]">
      <Sidebar
        pendingOrders={pendingOrders}
        inboxCount={inboxCount}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
      />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <Topbar
          balance={balance}
          onMenu={() => setMobileOpen(true)}
          onAddBalance={openBalanceModal}
        />
        {maintenanceMessage && (
          <div
            role="alert"
            className="sticky top-0 z-40 border-b-2 border-amber-400/60 bg-[#2a1d05] px-4 py-4 text-center shadow-lg shadow-black/40"
          >
            <p className="text-base font-bold text-amber-300 sm:text-lg">🔧 {MAINTENANCE_TITLE}</p>
            <p className="mt-1 text-sm text-amber-100/90">{maintenanceMessage}</p>
          </div>
        )}
        <main className="relative min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3 pb-24 sm:p-4 sm:pb-24 md:p-5 md:pb-24 lg:p-6">
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            <Starfield />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/zayon-logo.png"
              alt=""
              className="fixed left-1/2 top-[calc(50%+32px)] h-[min(86vh,820px)] w-auto -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.16] lg:left-[calc(50%+var(--sb-w)/2)]"
              style={{ "--sb-w": collapsed ? "60px" : "260px" } as React.CSSProperties}
            />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_28%,rgba(5,5,5,0.55)_78%)]" />
            <div className="absolute -right-20 -top-10 h-[280px] w-[280px] rounded-full bg-white/[0.035] blur-[100px] sm:h-[420px] sm:w-[420px]" />
            <div className="absolute left-[-80px] top-40 h-[220px] w-[220px] rounded-full bg-white/[0.03] blur-[90px] sm:h-[320px] sm:w-[320px]" />
          </div>
          <div className="relative z-10 min-w-0">{children}</div>
        </main>
        <BottomNav />
      </div>
    </div>
  );
}

export function AppShell({
  balance,
  pendingOrders,
  inboxCount,
  maintenanceMessage = null,
  children,
}: {
  balance: number;
  pendingOrders: number;
  inboxCount: number;
  maintenanceMessage?: string | null;
  children: React.ReactNode;
}) {
  return (
    <BalanceModalProvider initialBalance={balance}>
      <StockWatcher />
      <ShellInner
        pendingOrders={pendingOrders}
        inboxCount={inboxCount}
        maintenanceMessage={maintenanceMessage}
      >
        {children}
      </ShellInner>
    </BalanceModalProvider>
  );
}
