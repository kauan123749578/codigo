"use client";

import { useCallback, useEffect, useState } from "react";

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  createdAt: string;
};

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [name, setName] = useState("Default");
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch("/api/keys");
    const data = await res.json();
    setKeys(data.keys || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createKey() {
    setError("");
    setSecret(null);
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao criar chave");
      return;
    }
    setSecret(data.key.secret);
    load();
  }

  async function revoke(id: string) {
    await fetch("/api/keys", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    load();
  }

  return (
    <div className="w-full max-w-3xl space-y-6">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Chaves de API
        </h1>
        <p className="mt-1 text-[var(--text-muted)]">
          Use no header{" "}
          <code className="text-zinc-300">Authorization: Bearer mf_xxx</code> —{" "}
          <a href="/app/docs" className="text-zinc-300 hover:underline">
            ver documentação
          </a>
        </p>
      </div>

      <div className="mf-panel p-5 animate-fade-up-delay">
        <div className="flex flex-wrap gap-3">
          <input
            className="mf-input max-w-xs"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome da chave"
          />
          <button className="mf-btn mf-btn-primary" onClick={createKey}>
            Gerar nova chave
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
        {secret && (
          <div className="mt-4 rounded-xl border border-[rgba(59,130,246,0.35)] bg-[rgba(59,130,246,0.08)] p-4">
            <div className="text-xs text-[var(--text-muted)]">
              Copie agora — não será mostrada de novo
            </div>
            <code className="mt-2 block break-all text-sm">{secret}</code>
            <button
              className="mf-btn mf-btn-ghost mt-3 text-xs"
              onClick={() => navigator.clipboard.writeText(secret)}
            >
              Copiar
            </button>
          </div>
        )}
      </div>

      <div className="mf-panel overflow-hidden animate-fade-up-delay-2">
        {loading ? (
          <div className="p-5 text-[var(--text-muted)]">Carregando...</div>
        ) : keys.length === 0 ? (
          <div className="p-5 text-[var(--text-muted)]">Nenhuma chave ativa.</div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {keys.map((k) => (
              <div key={k.id} className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <div className="font-medium">{k.name}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {k.keyPrefix}… · criada{" "}
                    {new Date(k.createdAt).toLocaleDateString("pt-BR")}
                  </div>
                </div>
                <button
                  className="mf-btn mf-btn-ghost text-xs text-[var(--danger)]"
                  onClick={() => revoke(k.id)}
                >
                  Revogar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
