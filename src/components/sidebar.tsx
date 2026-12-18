"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { MailFlowLogo } from "./mailflow-logo";

const accountLinks = [
  { href: "/app", label: "Visão geral", icon: OverviewIcon },
  { href: "/app/alugar", label: "Alugar caixa", icon: GmailTempIcon },
  { href: "/app/comprar", label: "Serviços", icon: BuyIcon },
  { href: "/app/lote", label: "Aluguel em lote", icon: LoteIcon },
  { href: "/app/gmail-temp", label: "Gmail temporário", icon: GmailTempIcon },
  { href: "/app/sms", label: "Alugar número SMS", icon: SmsIcon },
  { href: "/app/inbox", label: "Caixa de entrada", icon: InboxIcon },
  { href: "/app/pedidos", label: "Meus pedidos", icon: OrdersIcon },
  { href: "/app/historico", label: "Histórico", icon: HistoryIcon },
  { href: "/app/carteira", label: "Minha carteira", icon: WalletIcon },
];

const devLinks = [
  { href: "/app/docs", label: "Documentação API", icon: DocsIcon },
  { href: "/app/api-keys", label: "Chaves de API", icon: KeyIcon },
];

const COLLAPSED_W = 72;
const EXPANDED_W = 260;

export function Sidebar({
  pendingOrders = 0,
  inboxCount = 0,
  mobileOpen,
  onMobileClose,
  collapsed,
  onToggleCollapse,
}: {
  pendingOrders?: number;
  inboxCount?: number;
  mobileOpen: boolean;
  onMobileClose: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const pathname = usePathname();
  const { data } = useSession();
  const isAdmin = data?.user?.role === "admin";
  const [hoverExpand, setHoverExpand] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ícones only quando recolhido e sem hover
  const showIconsOnly = collapsed && !hoverExpand;

  useEffect(() => {
    return () => {
      if (leaveTimer.current) clearTimeout(leaveTimer.current);
    };
  }, []);

  // se expandir de verdade, limpa hover
  useEffect(() => {
    if (!collapsed) setHoverExpand(false);
  }, [collapsed]);

  function handleEnter() {
    if (!collapsed) return;
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    setHoverExpand(true);
  }

  function handleLeave() {
    if (!collapsed) return;
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => setHoverExpand(false), 120);
  }

  return (
    <>
      {/* Overlay mobile */}
      <div
        className={`fixed inset-0 z-40 bg-black/70 backdrop-blur-sm transition-opacity lg:hidden ${
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onMobileClose}
      />

      {/* Desktop sidebar — largura no fluxo do flex (sem buraco) */}
      <aside
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col overflow-x-hidden border-r border-white/[0.04] bg-[#050505] py-4 transition-[width] duration-300 ease-out lg:flex ${
          hoverExpand && collapsed ? "z-40 shadow-[12px_0_40px_rgba(0,0,0,0.55)]" : ""
        }`}
        style={{
          // reserva no layout = estado fixo (collapsed/expanded)
          // no hover, cresce visualmente e empurra um pouco OU usa width hover
          width: showIconsOnly ? COLLAPSED_W : EXPANDED_W,
          paddingLeft: showIconsOnly ? 8 : 12,
          paddingRight: showIconsOnly ? 8 : 12,
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <SidebarNav
            compact={showIconsOnly}
            pathname={pathname}
            pendingOrders={pendingOrders}
            inboxCount={inboxCount}
            isAdmin={isAdmin}
            userName={data?.user?.name}
            collapsed={collapsed}
            onToggleCollapse={() => {
              setHoverExpand(false);
              onToggleCollapse();
            }}
            onNavigate={onMobileClose}
            showCollapseBtn
          />
        </div>
      </aside>

      {/* Mobile drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-[260px] flex-col border-r border-white/[0.04] bg-[#050505] px-3 py-4 transition-transform duration-300 ease-out lg:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-2 flex shrink-0 justify-end">
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400"
            onClick={onMobileClose}
            aria-label="Fechar"
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <SidebarNav
            compact={false}
            pathname={pathname}
            pendingOrders={pendingOrders}
            inboxCount={inboxCount}
            isAdmin={isAdmin}
            userName={data?.user?.name}
            collapsed={false}
            onToggleCollapse={onToggleCollapse}
            onNavigate={onMobileClose}
            showCollapseBtn={false}
          />
        </div>
      </aside>
    </>
  );
}

function SidebarNav({
  compact,
  pathname,
  pendingOrders,
  inboxCount,
  isAdmin,
  userName,
  collapsed,
  onToggleCollapse,
  onNavigate,
  showCollapseBtn,
}: {
  compact: boolean;
  pathname: string;
  pendingOrders: number;
  inboxCount: number;
  isAdmin: boolean;
  userName?: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate: () => void;
  showCollapseBtn: boolean;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Bloco superior: logo + conta + nav */}
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
        <div className={`flex items-center ${compact ? "justify-center" : "px-1"}`}>
          <MailFlowLogo collapsed={compact} onClick={onNavigate} />
        </div>

        <UserAccountCard
          compact={compact}
          userName={userName}
          onNavigate={onNavigate}
        />

        <div>
          {!compact && (
            <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
              Sua Conta
            </p>
          )}
          <nav className="space-y-1">
            {accountLinks.map((link) => {
              const active =
                pathname === link.href ||
                (link.href !== "/app" && pathname.startsWith(link.href));
              const badge =
                link.href === "/app/pedidos"
                  ? pendingOrders
                  : link.href === "/app/inbox"
                    ? inboxCount
                    : 0;
              return (
                <NavItem
                  key={link.href}
                  href={link.href}
                  label={link.label}
                  active={active}
                  compact={compact}
                  badge={badge}
                  onClick={onNavigate}
                  icon={<link.icon active={active} />}
                />
              );
            })}
          </nav>
        </div>

        <div>
          {!compact && (
            <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
              Desenvolvedor
            </p>
          )}
          <nav className="space-y-1">
            {devLinks.map((link) => {
              const active = pathname.startsWith(link.href);
              return (
                <NavItem
                  key={link.href}
                  href={link.href}
                  label={link.label}
                  active={active}
                  compact={compact}
                  onClick={onNavigate}
                  icon={<link.icon active={active} />}
                />
              );
            })}
            {isAdmin && (
              <NavItem
                href="/app/admin"
                label="Admin"
                active={pathname.startsWith("/app/admin")}
                compact={compact}
                onClick={onNavigate}
                icon={<AdminIcon active={pathname.startsWith("/app/admin")} />}
              />
            )}
          </nav>
        </div>
      </div>

      {/* Rodapé: só recolher */}
      {showCollapseBtn && (
        <div className="mt-auto border-t border-white/[0.06] pt-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`flex w-full items-center rounded-xl px-2 py-2.5 text-zinc-400 transition hover:bg-zinc-800/40 hover:text-white ${
              compact ? "justify-center" : "gap-2.5"
            }`}
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            <SidebarPanelIcon collapsed={collapsed} />
            {!compact && (
              <span className="text-sm">{collapsed ? "Expandir" : "Recolher"}</span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

function UserAccountCard({
  compact,
  userName,
  onNavigate,
}: {
  compact: boolean;
  userName?: string | null;
  onNavigate: () => void;
}) {
  const [openMenu, setOpenMenu] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const initial = (userName || "U").slice(0, 1).toUpperCase();
  const displayName = userName || "Usuário";

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpenMenu(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-2">
        <div
          className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-700 bg-[#141418] text-sm font-bold text-white"
          title={displayName}
        >
          {initial}
        </div>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-900/50 bg-[#1a1010] text-red-500 transition hover:border-red-500/60 hover:bg-red-950/40"
          title="Sair"
        >
          <PowerIcon />
        </button>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1a1a1f] text-sm font-bold text-white">
          {initial}
        </div>
        <div className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight text-white">
          {displayName}
        </div>
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#3a1a1a] bg-[#141010] text-[#ef4444] transition hover:border-red-500/50 hover:bg-red-950/40"
          title="Sair"
        >
          <PowerIcon />
        </button>
      </div>

      <button
        type="button"
        onClick={() => setOpenMenu((v) => !v)}
        className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-[#0f0f12] px-3.5 py-2.5 text-left transition hover:border-zinc-700"
      >
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-400">
          Gerenciar contas
        </span>
        <ChevronDown open={openMenu} />
      </button>

      {openMenu && (
        <div className="absolute top-full left-0 right-0 z-50 mt-2 overflow-hidden rounded-xl border border-zinc-800 bg-[#0f0f12] shadow-xl shadow-black/50">
          <Link
            href="/app/carteira"
            onClick={() => {
              setOpenMenu(false);
              onNavigate();
            }}
            className="block px-3.5 py-2.5 text-sm text-zinc-300 transition hover:bg-zinc-800/60 hover:text-white"
          >
            Minha carteira
          </Link>
          <Link
            href="/app/api-keys"
            onClick={() => {
              setOpenMenu(false);
              onNavigate();
            }}
            className="block px-3.5 py-2.5 text-sm text-zinc-300 transition hover:bg-zinc-800/60 hover:text-white"
          >
            Chaves de API
          </Link>
          <Link
            href="/app/docs"
            onClick={() => {
              setOpenMenu(false);
              onNavigate();
            }}
            className="block px-3.5 py-2.5 text-sm text-zinc-300 transition hover:bg-zinc-800/60 hover:text-white"
          >
            Documentação
          </Link>
        </div>
      )}
    </div>
  );
}

function PowerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 3v9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M7.5 6.2a7.5 7.5 0 1 0 9 0"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ChevronDown({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      className={`text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path
        d="m6 9 6 6 6-6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NavItem({
  href,
  label,
  active,
  compact,
  badge = 0,
  icon,
  onClick,
}: {
  href: string;
  label: string;
  active: boolean;
  compact: boolean;
  badge?: number;
  icon: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      title={compact ? label : undefined}
      className={`relative flex items-center rounded-xl text-sm transition ${
        compact ? "justify-center px-0 py-2.5" : "gap-2.5 px-3 py-2.5"
      } ${
        active
          ? "bg-zinc-800/50 text-white"
          : "text-zinc-400 hover:bg-zinc-800/30 hover:text-white"
      }`}
    >
      {active && (
        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-white" />
      )}
      <span className="shrink-0">{icon}</span>
      {!compact && (
        <>
          <span className="flex-1 truncate">{label}</span>
          {badge > 0 && (
            <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-black">
              {badge}
            </span>
          )}
        </>
      )}
      {compact && badge > 0 && (
        <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-white" />
      )}
    </Link>
  );
}

function SidebarPanelIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M9 4v16" stroke="currentColor" strokeWidth="1.7" />
      {!collapsed && (
        <rect x="3.8" y="5" width="4.4" height="14" rx="1" fill="currentColor" opacity="0.35" />
      )}
    </svg>
  );
}

function OverviewIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function BuyIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M7 7h13l-1.5 9H8L7 7Zm0 0L6 4H3" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LoteIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 7h16M4 12h16M4 17h10" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinecap="round" />
      <path d="m16 15 2 2 3-4" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function GmailTempIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 7.5 12 13l8-5.5V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7.5Z" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M4 8l8 5 8-5" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function SmsIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <rect x="7" y="3" width="10" height="18" rx="2" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" />
      <path d="M10 18h4" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function InboxIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M4 13h4l2 3h4l2-3h4v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5Z" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M4 13 6.5 5h11L20 13" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function HistoryIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M4 12a8 8 0 1 0 2.3-5.6"
        stroke={active ? "#fff" : "currentColor"}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M4 5v4h4M12 8v4l2.5 1.5"
        stroke={active ? "#fff" : "currentColor"}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function OrdersIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function WalletIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H19a2 2 0 0 1 2 2v9.5A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-9Z" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" />
    </svg>
  );
}

function DocsIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" />
      <path d="M14 3v5h5" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" />
    </svg>
  );
}

function KeyIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <circle cx="8" cy="14" r="3.5" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" />
      <path d="M11 12.5 20 4m-3 0 2 2" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function AdminIcon({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M12 3 4 7v5c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V7l-8-4Z" stroke={active ? "#fff" : "currentColor"} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
