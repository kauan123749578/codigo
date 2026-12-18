"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type NotificationItem = {
  id: string;
  kind: "admin" | "system";
  title: string;
  body: string;
  createdAt: string;
  unread: boolean;
};

const POLL_MS = 60_000;

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"admin" | "system">("admin");
  const [items, setItems] = useState<NotificationItem[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    () =>
      fetch("/api/notifications")
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setItems(d.items || []))
        .catch(() => {}),
    []
  );

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const unreadAdmin = items.filter((n) => n.kind === "admin" && n.unread).length;
  const unreadSystem = items.filter((n) => n.kind === "system" && n.unread).length;
  const unread = unreadAdmin + unreadSystem;
  const visible = items.filter((n) => n.kind === tab);

  function toggle() {
    if (!open) {
      load();
      if (unreadAdmin === 0 && unreadSystem > 0) setTab("system");
    }
    setOpen((v) => !v);
  }

  async function markAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, unread: false })));
    await fetch("/api/notifications", { method: "POST" }).catch(() => {});
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={toggle}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-300 backdrop-blur-xl transition hover:border-zinc-400/40 hover:text-white sm:h-11 sm:w-11"
        aria-label="Notificações"
        aria-expanded={open}
      >
        <BellIcon />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white shadow-[0_0_12px_rgba(239,68,68,0.45)]">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="mf-notif-in fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl border border-white/15 bg-[#0b0b0d] shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+0.5rem)] sm:w-[24rem]">
          <div className="flex items-end justify-between gap-2 border-b border-white/10 px-4 pt-3">
            <div className="flex gap-5">
              <TabButton active={tab === "admin"} count={unreadAdmin} onClick={() => setTab("admin")}>
                Admin
              </TabButton>
              <TabButton active={tab === "system"} count={unreadSystem} onClick={() => setTab("system")}>
                Sistema
              </TabButton>
            </div>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread === 0}
              className="mb-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 transition hover:text-white disabled:text-zinc-600"
            >
              <CheckIcon />
              Marcar como lidas
            </button>
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-3">
            {visible.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-zinc-500">
                {tab === "admin" ? "Nenhum aviso da equipe por enquanto." : "Nenhuma notificação do sistema."}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {visible.map((n, i) => (
                  <li
                    key={n.id}
                    className={`mf-notif-in rounded-xl border px-3.5 py-3 ${
                      n.unread ? "border-white/15 bg-white/[0.06]" : "border-white/[0.06] bg-white/[0.02]"
                    }`}
                    style={{ animationDelay: `${i * 30}ms` }}
                  >
                    <div className="flex items-start gap-2">
                      {n.unread && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white">{n.title}</p>
                        <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-zinc-400">{n.body}</p>
                        <p className="mt-1.5 text-[11px] text-zinc-600">
                          {new Date(n.createdAt).toLocaleString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-sm transition ${
        active ? "border-white font-semibold text-white" : "border-transparent text-zinc-500 hover:text-zinc-300"
      }`}
    >
      {children}
      {count > 0 && (
        <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
          {count}
        </span>
      )}
    </button>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="m5 12 5 5 9-10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4 1.5 5.5 1.5 5.5H5s1.5-1.5 1.5-5.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M10 18.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
