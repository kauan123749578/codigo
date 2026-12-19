"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signOut, useSession } from "next-auth/react";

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
      setPassMsg({ ok: true, text: "Senha atualizada." });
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

function ApiKeyCard() {
  const [prefix, setPrefix] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/account/key")
      .then((r) => r.json())
      .then((d) => {
        setPrefix(d.prefix || "");
        setSecret(d.key ?? null);
      })
      .catch(() => setErr("Não foi possível carregar a chave"));
  }, []);

  async function regenerate() {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/account/key", { method: "POST" });
      const d = await res.json();
      if (!res.ok) {
        setErr(d.error || "Não foi possível gerar outra chave");
        return;
      }
      setPrefix(d.prefix);
      setSecret(d.key);
      setVisible(true);
      setConfirming(false);
    } catch {
      setErr("Erro de conexão");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
    } catch {
      const el = document.createElement("textarea");
      el.value = secret;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const shown = visible && secret ? secret : `${(prefix || "mf_").slice(0, 3)}${"•".repeat(10)}`;

  return (
    <section className="mf-panel p-5">
      <h2 className="text-base font-semibold text-white">Chave de API</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Use esta chave para integrar a obtenção de códigos de verificação ao seu próprio software.
      </p>

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-3">
        <span className="min-w-0 flex-1 truncate font-mono text-sm tracking-wide text-white">{shown}</span>
        <IconButton
          title={visible ? "Esconder chave" : "Mostrar chave"}
          onClick={() => setVisible((v) => !v)}
          disabled={!secret}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </IconButton>
        <IconButton title={copied ? "Copiado!" : "Copiar chave"} onClick={copy} disabled={!secret}>
          {copied ? <CheckIcon /> : <CopyIcon />}
        </IconButton>
        <IconButton title="Gerar nova chave" onClick={() => setConfirming(true)} disabled={busy}>
          <RefreshIcon />
        </IconButton>
      </div>

      {copied && <p className="mt-2 text-xs text-emerald-300">Copiado!</p>}
      {prefix && !secret && (
        <p className="mt-2 text-xs text-amber-300">
          Esta chave foi criada antes e não pode ser exibida. Gere uma nova para ver e copiar.
        </p>
      )}
      {err && <p className="mt-2 text-xs text-red-300">{err}</p>}

      {confirming && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-200">
          <span className="flex-1">A chave atual vai parar de funcionar. Gerar uma nova?</span>
          <button type="button" onClick={() => setConfirming(false)} className="mf-btn mf-btn-secondary h-8 rounded-lg px-3 text-xs">
            Cancelar
          </button>
          <button type="button" onClick={regenerate} disabled={busy} className="mf-btn mf-btn-primary h-8 rounded-lg px-3 text-xs">
            {busy ? "Gerando…" : "Gerar nova chave"}
          </button>
        </div>
      )}

      <Link href="/app/docs" className="mt-4 inline-block text-sm font-medium text-violet-300 transition hover:text-violet-200">
        Ver documentação da API →
      </Link>
    </section>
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

function IconButton({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-300 transition hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

const iconProps = { width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;

function EyeIcon() {
  return (
    <svg {...iconProps}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 4l16 16M10 6c.6-.1 1.3-.2 2-.2 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.3 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg {...iconProps}>
      <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg {...iconProps}>
      <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg {...iconProps}>
      <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4.5h-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
