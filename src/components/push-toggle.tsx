"use client";

import { useEffect, useState } from "react";
import { ensureServiceWorker } from "@/lib/stock-notifications";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "loading" | "unsupported" | "server-off" | "off" | "on" | "denied";

export function PushToggle() {
  const [state, setState] = useState<State>("loading");
  const [publicKey, setPublicKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState("unsupported");
        return;
      }
      const info = await fetch("/api/push").then((r) => r.json()).catch(() => null);
      if (!info?.enabled || !info.publicKey) {
        setState("server-off");
        return;
      }
      setPublicKey(info.publicKey);
      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }
      const reg = await ensureServiceWorker();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, []);

  async function enable() {
    setBusy(true);
    setMsg("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await ensureServiceWorker();
      if (!reg) throw new Error("sw");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setMsg(d.error || "Não foi possível ativar.");
        return;
      }
      setState("on");
      setMsg("Ativado! Você deve receber uma notificação de teste.");
    } catch {
      setMsg("Não foi possível ativar neste navegador.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMsg("");
    try {
      const reg = await ensureServiceWorker();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  const text: Record<State, string> = {
    loading: "Verificando…",
    unsupported:
      "Este navegador não suporta notificações push. No iPhone, adicione o site à Tela de Início (Compartilhar → Adicionar à Tela de Início) e abra por lá.",
    "server-off": "Push não configurado no servidor (faltam VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY).",
    off: "Receba no celular/computador os alertas de ataque (IP do atacante) e de login no painel.",
    on: "Ativado neste aparelho. Alertas de segurança chegam aqui mesmo com o site fechado.",
    denied: "As notificações foram bloqueadas no navegador. Libere nas configurações do site e recarregue.",
  };

  return (
    <div className="mf-panel flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0 flex-1">
        <div className="text-xs text-zinc-500">Alertas de segurança no aparelho</div>
        <p className="mt-1 text-sm text-zinc-300">{text[state]}</p>
        {msg && <p className="mt-1 text-xs text-emerald-300">{msg}</p>}
      </div>
      {state === "off" && (
        <button className="mf-btn mf-btn-primary" onClick={enable} disabled={busy}>
          {busy ? "Ativando…" : "Ativar notificações"}
        </button>
      )}
      {state === "on" && (
        <button className="mf-btn" onClick={disable} disabled={busy}>
          Desativar
        </button>
      )}
    </div>
  );
}
