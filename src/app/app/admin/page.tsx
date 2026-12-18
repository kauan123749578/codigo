"use client";

import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/format";
import { AdminNotifications } from "@/components/admin-notifications";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  balance: number;
  reserved: number;
  orders: number;
  deposits: number;
};

type AdminSale = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  status: string;
  priceBrl: number;
  createdAt: string;
  userName: string;
  userEmail: string;
};

export default function AdminPage() {
  const [tab, setTab] = useState<"vendas" | "usuarios" | "notificacoes" | "config">("vendas");
  const [markupPercent, setMarkupPercent] = useState(40);
  const [vndToBrlRate, setVndToBrlRate] = useState(4800);
  const [minDepositBrl, setMinDepositBrl] = useState(2000);
  const [providerBalance, setProviderBalance] = useState<number | null>(null);
  const [stats, setStats] = useState({
    users: 0,
    sales: 0,
    salesTotal: 0,
    depositsPaid: 0,
    depositsTotal: 0,
  });
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [sales, setSales] = useState<AdminSale[]>([]);
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("10");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    const [configRes, overviewRes] = await Promise.all([
      fetch("/api/admin/config"),
      fetch("/api/admin/overview"),
    ]);
    if (configRes.status === 403 || overviewRes.status === 403) {
      setForbidden(true);
      setLoading(false);
      return;
    }
    const configData = await configRes.json();
    const overview = await overviewRes.json();
    setMarkupPercent(configData.config.markupPercent);
    setVndToBrlRate(configData.config.vndToBrlRate);
    setMinDepositBrl(configData.config.minDepositBrl);
    setProviderBalance(configData.providerBalance);
    setStats(overview.stats);
    setUsers(overview.users || []);
    setSales(overview.sales || []);
    setLoading(false);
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
    load();
  }

  if (forbidden) {
    return (
      <div className="mf-panel p-8 text-center text-[var(--text-muted)]">
        Acesso restrito a administradores.
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      <div className="animate-fade-up">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ fontFamily: "var(--font-syne), sans-serif" }}
        >
          Painel admin
        </h1>
        <p className="mt-1 text-zinc-400">Vendas, usuários e ajustes da loja.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Usuários" value={String(stats.users)} />
        <StatCard label="Vendas listadas" value={String(stats.sales)} />
        <StatCard label="Valor das vendas" value={formatBRL(stats.salesTotal)} />
        <StatCard label="Depósitos pagos" value={formatBRL(stats.depositsTotal)} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["vendas", "Vendas"],
            ["usuarios", "Usuários"],
            ["notificacoes", "Notificações"],
            ["config", "Configuração"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-full border px-4 py-1.5 text-sm transition ${
              tab === id
                ? "border-white/30 bg-white text-black"
                : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? <p className="text-zinc-500">Carregando...</p> : null}

      {!loading && tab === "vendas" ? (
        <div className="mf-panel overflow-hidden">
          <div className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold">
            Vendas recentes
          </div>
          {sales.length === 0 ? (
            <p className="px-4 py-8 text-sm text-zinc-500">Nenhuma venda ainda.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {sales.map((sale) => (
                <div
                  key={`${sale.kind}-${sale.id}`}
                  className="grid gap-1 px-4 py-3 md:grid-cols-[1.2fr_1.2fr_0.7fr_0.6fr_0.9fr] md:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{sale.title}</p>
                    <p className="truncate text-xs text-zinc-500">{sale.detail}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-zinc-200">{sale.userName}</p>
                    <p className="truncate text-xs text-zinc-500">{sale.userEmail}</p>
                  </div>
                  <p className="text-xs text-zinc-400">{statusLabel(sale.status)}</p>
                  <p className="text-sm font-semibold text-white">{formatBRL(sale.priceBrl)}</p>
                  <p className="text-xs text-zinc-500 md:text-right">
                    {new Date(sale.createdAt).toLocaleString("pt-BR")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === "usuarios" ? (
        <div className="mf-panel overflow-hidden">
          <div className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold">
            Usuários
          </div>
          <div className="divide-y divide-white/[0.06]">
            {users.map((user) => (
              <div
                key={user.id}
                className="grid gap-1 px-4 py-3 md:grid-cols-[1.3fr_0.7fr_0.6fr_0.6fr_0.8fr] md:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{user.name}</p>
                  <p className="truncate text-xs text-zinc-500">{user.email}</p>
                </div>
                <p className="text-xs text-zinc-400">{user.role}</p>
                <p className="text-sm font-semibold text-white">{formatBRL(user.balance)}</p>
                <p className="text-xs text-zinc-400">{user.orders} compras</p>
                <p className="text-xs text-zinc-500 md:text-right">
                  {new Date(user.createdAt).toLocaleDateString("pt-BR")}
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {!loading && tab === "notificacoes" ? <AdminNotifications /> : null}

      {!loading && tab === "config" ? (
        <div className="space-y-4">
          <div className="mf-panel space-y-4 p-5">
            <h2 className="font-semibold">Recarga e fornecedor</h2>
            <p className="text-sm text-zinc-500">
              Serviços OTP custam R$ 2,00 cada. Markup e taxa ficam para SMS e Gmail aquecido.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Markup %" value={markupPercent} onChange={setMarkupPercent} />
              <Field label="Taxa VND por BRL" value={vndToBrlRate} onChange={setVndToBrlRate} />
              <Field
                label="Depósito mín. (centavos)"
                value={minDepositBrl}
                onChange={setMinDepositBrl}
              />
            </div>
            <div className="text-sm text-zinc-500">
              Saldo fornecedor OTPGmail:{" "}
              {providerBalance === null
                ? "não disponível (configure OTPGMAIL_API_KEY)"
                : `${providerBalance.toLocaleString("pt-BR")} VND`}
            </div>
            <button className="mf-btn mf-btn-primary" onClick={saveConfig}>
              Salvar config
            </button>
          </div>

          <div className="mf-panel space-y-4 p-5">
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
        </div>
      ) : null}

      {msg && <p className="text-sm text-[var(--success)]">{msg}</p>}
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    waiting_code: "Aguardando",
    waiting: "Aguardando",
    completed: "Recebido",
    cancelled: "Cancelado",
    expired: "Expirado",
    pending: "Pendente",
    done: "Concluído",
    failed: "Falhou",
  };
  return labels[status] || status;
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="mf-panel p-4">
      <div className="text-xs text-zinc-500">{label}</div>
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
      <label className="mb-1 block text-xs text-zinc-500">{label}</label>
      <input
        className="mf-input"
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
