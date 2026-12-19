"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { BalanceModalProvider, useBalanceModal } from "./balance-modal-context";
import { StockWatcher } from "./stock-watcher";

const Starfield = dynamic(
  () => import("./starfield").then((m) => m.Starfield),
  { ssr: false }
);

function ShellInner({
  pendingOrders,
  inboxCount,
  children,
}: {
  pendingOrders: number;
  inboxCount: number;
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
    <div className="relative flex min-h-screen flex-col bg-[#050505]">
      <Topbar
        balance={balance}
        onMenu={() => setMobileOpen(true)}
        onAddBalance={openBalanceModal}
      />
      <div className="relative flex min-w-0 flex-1">
        <Sidebar
          pendingOrders={pendingOrders}
          inboxCount={inboxCount}
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
        />
        <main className="relative min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3 sm:p-4 md:p-5 lg:p-6">
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            <Starfield />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/zayon-logo.png"
              alt=""
              className="absolute left-1/2 top-[22%] h-[min(70vh,640px)] w-auto -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.08]"
            />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_28%,rgba(5,5,5,0.55)_78%)]" />
            <div className="absolute -right-20 -top-10 h-[280px] w-[280px] rounded-full bg-white/[0.035] blur-[100px] sm:h-[420px] sm:w-[420px]" />
            <div className="absolute left-[-80px] top-40 h-[220px] w-[220px] rounded-full bg-white/[0.03] blur-[90px] sm:h-[320px] sm:w-[320px]" />
          </div>
          <div className="relative z-10 min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function AppShell({
  balance,
  pendingOrders,
  inboxCount,
  children,
}: {
  balance: number;
  pendingOrders: number;
  inboxCount: number;
  children: React.ReactNode;
}) {
  return (
    <BalanceModalProvider initialBalance={balance}>
      <StockWatcher />
      <ShellInner pendingOrders={pendingOrders} inboxCount={inboxCount}>
        {children}
      </ShellInner>
    </BalanceModalProvider>
  );
}
