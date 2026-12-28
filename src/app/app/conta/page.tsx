"use client";

import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { ApiKeyCard } from "@/components/api-key-card";

type Account = {
  name: string;
  email: string;
  createdAt: string;
  gmailCount: number;
  numberCount: number;
  codeCount: number;
};

type Feedback = { ok: boolean; text: string } | null;

export default function AccountPage() {
  const { update } = useSession();
  const [account, setAccount] = useState<Account | null>(null);
  const [name, setName] = useState("");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameMsg, setNameMsg] = useState<Feedback>(null);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState<Feedback>(null);

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((d: Account) => {
        setAccount(d);
        setName(d.name || "");
      })
      .catch(() => {});
  }, []);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setNameBusy(true);
    setNameMsg(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNameMsg({ ok: false, text: data.error || "Não foi possível salvar" });
        return;
      }
      await update({ name: data.name });
      setNameMsg({ ok: true, text: "Nome atualizado." });
    } catch {
      setNameMsg({ ok: false, text: "Erro de conexão" });
    } finally {
      setNameBusy(false);
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPassBusy(true);
    setPassMsg(null);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPassMsg({ ok: false, text: data.error || "Não foi possível trocar a senha" });
        return;
      }
      setCurrent("");
      setNext("");
      setPassMsg({ ok: true, text: "Senha atualizada. Sua chave de API antiga foi revogada — copie a nova." });
    } catch {
      setPassMsg({ ok: false, text: "Erro de conexão" });
    } finally {
      setPassBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <div>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-500">
          Perfil • Segurança
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Minha <span className="bg-gradient-to-r from-violet-300 to-violet-500 bg-clip-text text-transparent">conta.</span>
        </h1>
        <p className="mt-1 text-sm text-zinc-500">Atualize seus dados, sua senha e veja sua chave de API.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={saveName} className="mf-panel flex flex-col p-5">
          <h2 className="text-base font-semibold text-white">Dados da conta</h2>

          <Field label="Nome">
            <input
              className="mf-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
            />
          </Field>
          <Field label="E-mail">
            <input className="mf-input cursor-not-allowed opacity-70" value={account?.email || ""} readOnly />
          </Field>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              disabled={nameBusy || !account || name.trim() === account.name}
              className="mf-btn mf-btn-primary h-10 rounded-xl px-5 text-sm"
            >
              {nameBusy ? "Salvando…" : "Salvar nome"}
            </button>
            <Message msg={nameMsg} />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-white/[0.08] pt-4 sm:grid-cols-4">
            <Stat label="Cliente desde" value={account ? new Date(account.createdAt).toLocaleDateString("pt-BR") : "—"} />
            <Stat label="Gmails comprados" value={account ? String(account.gmailCount) : "—"} />
            <Stat label="Números comprados" value={account ? String(account.numberCount) : "—"} />
            <Stat label="Códigos recebidos" value={account ? String(account.codeCount) : "—"} />
          </div>
        </form>

        <form onSubmit={savePassword} className="mf-panel flex flex-col p-5">
          <h2 className="text-base font-semibold text-white">Trocar senha</h2>

          <Field label="Senha atual">
            <input
              className="mf-input"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
          </Field>
          <Field label="Nova senha">
            <input
              className="mf-input"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              minLength={8}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              required
            />
          </Field>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="submit"
              disabled={passBusy || !current || next.length < 6}
              className="mf-btn mf-btn-primary h-10 rounded-xl px-5 text-sm"
            >
              {passBusy ? "Atualizando…" : "Atualizar senha"}
            </button>
            <Message msg={passMsg} />
          </div>

          <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-3 text-xs text-zinc-500">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-amber-400">
              <rect x="5" y="10" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.7" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.7" />
            </svg>
            Nunca compartilhe sua senha. O suporte nunca pede seu código OTP.
          </div>

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="mf-btn mf-btn-secondary mt-3 h-10 w-full rounded-xl text-sm"
          >
            Sair da conta
          </button>
        </form>
      </div>

      <ApiKeyCard />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="mt-4 block">
      <span className="mb-1.5 block text-sm text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className="mt-1 font-mono text-sm font-semibold text-white">{value}</p>
    </div>
  );
}

function Message({ msg }: { msg: Feedback }) {
  if (!msg) return null;
  return <span className={`text-xs ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</span>;
}
