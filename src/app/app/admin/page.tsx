"use client";

import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";

export default function AdminPage() {
  const [markupPercent, setMarkupPercent] = useState(40);
  const [vndToBrlRate, setVndToBrlRate] = useState(4800);
  const [minDepositBrl, setMinDepositBrl] = useState(2000);
  const [providerBalance, setProviderBalance] = useState<number | null>(null);
  const [stats, setStats] = useState({ users: 0, orders: 0, deposits: 0 });
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("10");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/config");
    if (res.status === 403) {
      setForbidden(true);
      return;
    }
    const data = await res.json();
    setMarkupPercent(data.config.markupPercent);
    setVndToBrlRate(data.config.vndToBrlRate);
    setMinDepositBrl(data.config.minDepositBrl);
    setProviderBalance(data.providerBalance);
    setStats(data.stats);
  }

  useEffect(() => {
    load();
  }, []);

  async function saveConfig() {
    setMsg("");
    setError("");
    const res = await fetch("/api/admin/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markupPercent, vndToBrlRate, minDepositBrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao salvar");
      return;
    }
    setMsg("Configuração salva.");
  }

  async function credit(mode: "credit" | "debit") {
    setMsg("");
    setError("");
    const res = await fetch("/api/admin/credit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        amount: Number(amount),
        mode,
        reason: mode === "credit" ? "Crédito manual admin" : "Débito manual admin",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro");
      return;
    }
    setMsg(`Saldo do usuário agora: ${formatBRL(data.balance)}`);
  }

  if (forbidden) {
    return (
      <div className="mf-panel p-8 text-center text-[var(--text-muted)]">
        Acesso restrito a administradores.
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl space-y-6">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Admin
        </h1>
        <p className="mt-1 text-[var(--text-muted)]">
          Markup, conversão VND→BRL e crédito manual
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 animate-fade-up-delay">
        <StatCard label="Usuários" value={String(stats.users)} />
        <StatCard label="Pedidos" value={String(stats.orders)} />
        <StatCard label="Depósitos pagos" value={String(stats.deposits)} />
      </div>

      <div className="mf-panel space-y-4 p-5 animate-fade-up-delay">
        <h2 className="font-semibold">Precificação</h2>
        <p className="text-sm text-[var(--text-muted)]">
          Fórmula: (VND / taxa) × (1 + markup%). Taxa = VND por 1 BRL.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label="Markup %"
            value={markupPercent}
            onChange={setMarkupPercent}
          />
          <Field
            label="Taxa VND por BRL"
            value={vndToBrlRate}
            onChange={setVndToBrlRate}
          />
          <Field
            label="Depósito mín. (centavos)"
            value={minDepositBrl}
            onChange={setMinDepositBrl}
          />
        </div>
        <div className="text-sm text-[var(--text-muted)]">
          Saldo fornecedor OTPGmail:{" "}
          {providerBalance === null
            ? "não disponível (configure OTPGMAIL_API_KEY)"
            : `${providerBalance.toLocaleString("pt-BR")} VND`}
        </div>
        <button className="mf-btn mf-btn-primary" onClick={saveConfig}>
          Salvar config
        </button>
      </div>

      <div className="mf-panel space-y-4 p-5 animate-fade-up-delay-2">
        <h2 className="font-semibold">Crédito / débito manual</h2>
        <input
          className="mf-input"
          placeholder="email do usuário"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="mf-input"
          type="number"
          placeholder="valor em R$"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <div className="flex gap-2">
          <button className="mf-btn mf-btn-primary" onClick={() => credit("credit")}>
            Creditar
          </button>
          <button className="mf-btn mf-btn-ghost" onClick={() => credit("debit")}>
            Debitar
          </button>
        </div>
      </div>

      {msg && <p className="text-sm text-[var(--success)]">{msg}</p>}
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="mf-panel p-4">
      <div className="text-xs text-[var(--text-muted)]">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs text-[var(--text-muted)]">{label}</label>
      <input
        className="mf-input"
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
