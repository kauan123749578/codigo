"use client";

import { useCallback, useEffect, useState } from "react";

type SentNotification = {
  id: string;
  title: string;
  body: string;
  target: string;
  createdAt: string;
};

export function AdminNotifications() {
  const [items, setItems] = useState<SentNotification[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      fetch("/api/admin/notifications")
        .then((r) => r.json())
        .then((d) => setItems(d.items || []))
        .catch(() => {}),
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  async function send() {
    setSending(true);
    setMsg("");
    setError("");
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Falha ao enviar");
        return;
      }
      setMsg(email.trim() ? `Enviado para ${email.trim()}.` : "Enviado para todos os usuários.");
      setTitle("");
      setBody("");
      load();
    } finally {
      setSending(false);
    }
  }

  async function remove(id: string) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    await fetch(`/api/admin/notifications?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="mf-panel space-y-3 p-5">
        <div>
          <h2 className="font-semibold">Enviar notificação</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Aparece no sino, na aba Admin, de todos os usuários ou de um só.
          </p>
        </div>
        <input
          className="mf-input"
          placeholder="Título (ex.: Estoque do Instagram reposto)"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="mf-input min-h-28 resize-y"
          placeholder="Mensagem"
          value={body}
          maxLength={1000}
          onChange={(e) => setBody(e.target.value)}
        />
        <input
          className="mf-input"
          placeholder="E-mail do usuário (deixe vazio para enviar a todos)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button
          type="button"
          className="mf-btn mf-btn-primary w-full"
          disabled={sending || title.trim().length < 2 || body.trim().length < 2}
          onClick={send}
        >
          {sending ? "Enviando..." : email.trim() ? "Enviar para o usuário" : "Enviar para todos"}
        </button>
        {msg && <p className="text-sm text-emerald-300">{msg}</p>}
        {error && <p className="text-sm text-red-300">{error}</p>}
      </div>

      <div className="mf-panel overflow-hidden">
        <div className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold">Enviadas</div>
        {items.length === 0 ? (
          <p className="px-4 py-8 text-sm text-zinc-500">Nenhuma notificação enviada ainda.</p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {items.map((n) => (
              <li key={n.id} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-zinc-400">{n.body}</p>
                  <p className="mt-1 text-[11px] text-zinc-600">
                    {n.target} · {new Date(n.createdAt).toLocaleString("pt-BR")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => remove(n.id)}
                  className="shrink-0 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-zinc-400 transition hover:border-red-400/40 hover:text-red-300"
                >
                  Apagar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
