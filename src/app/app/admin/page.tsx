"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { formatBRL } from "@/lib/format";
import { AdminNotifications } from "@/components/admin-notifications";
import { PushToggle } from "@/components/push-toggle";
import { emailPriceCentavos, smsPriceCentavos } from "@/lib/pricing";

const PRICE_EXAMPLES = [
  { label: "Instagram Gmail · armazém 1", vnd: 2500, kind: "email" },
  { label: "Instagram Gmail · armazém 4", vnd: 1860, kind: "email" },
  { label: "Discord Gmail · armazém 1", vnd: 250, kind: "email" },
  { label: "WhatsApp SMS (país mais barato)", vnd: 2760, kind: "sms" },
] as const;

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

const ROLE_LABEL: Record<string, string> = { owner: "Dono", admin: "Admin", user: "Usuário" };

export default function AdminPage() {
  const { data: session } = useSession();
  const isOwner = session?.user?.role === "owner";
  const [roleEmail, setRoleEmail] = useState("");
  const [tab, setTab] = useState<"vendas" | "usuarios" | "notificacoes" | "config">("vendas");
  const [markupPercent, setMarkupPercent] = useState(40);
  const [vndToBrlRate, setVndToBrlRate] = useState(4800);
  const [minDepositBrl, setMinDepositBrl] = useState(2000);
  const [emailMarkupPercent, setEmailMarkupPercent] = useState(300);
  const [emailMinBrl, setEmailMinBrl] = useState(150);
  const [smsMarkupPercent, setSmsMarkupPercent] = useState(200);
  const [smsMinBrl, setSmsMinBrl] = useState(100);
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
    setEmailMarkupPercent(configData.config.emailMarkupPercent);
    setEmailMinBrl(configData.config.emailMinBrl);
    setSmsMarkupPercent(configData.config.smsMarkupPercent);
    setSmsMinBrl(configData.config.smsMinBrl);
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
      body: JSON.stringify({
        markupPercent,
        vndToBrlRate,
        minDepositBrl,
        emailMarkupPercent,
        emailMinBrl,
        smsMarkupPercent,
        smsMinBrl,
      }),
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

  async function setRole(targetEmail: string, role: "admin" | "user") {
    setMsg("");
    setError("");
    const res = await fetch("/api/admin/role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: targetEmail, role }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao mudar cargo");
      return;
    }
    setMsg(role === "admin" ? `${data.email} agora é admin.` : `${data.email} não é mais admin.`);
    setRoleEmail("");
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

      {isOwner && <ProviderBalanceCard vnd={providerBalance} onRefresh={load} />}

      <PushToggle />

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
          {isOwner && (
            <div className="flex flex-col gap-2 border-b border-white/[0.06] px-4 py-3 sm:flex-row sm:items-center">
              <input
                className="mf-input sm:max-w-sm"
                placeholder="e-mail do sócio (ele precisa ter conta)"
                value={roleEmail}
                onChange={(e) => setRoleEmail(e.target.value)}
              />
              <button
                type="button"
                className="mf-btn mf-btn-primary h-10 rounded-xl px-4 text-sm"
                disabled={!roleEmail.trim()}
                onClick={() => setRole(roleEmail.trim(), "admin")}
              >
                Tornar admin
              </button>
            </div>
          )}
          <div className="divide-y divide-white/[0.06]">
            {users.map((user) => (
              <div
                key={user.id}
                className="grid gap-1 px-4 py-3 md:grid-cols-[1.3fr_0.9fr_0.6fr_0.6fr_0.8fr] md:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{user.name}</p>
                  <p className="truncate text-xs text-zinc-500">{user.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      user.role === "owner"
                        ? "border-amber-400/40 bg-amber-500/10 text-amber-300"
                        : user.role === "admin"
                          ? "border-violet-400/40 bg-violet-500/10 text-violet-300"
                          : "border-white/10 bg-white/[0.04] text-zinc-400"
                    }`}
                  >
                    {ROLE_LABEL[user.role] || user.role}
                  </span>
                  {isOwner && user.role !== "owner" && (
                    <button
                      type="button"
                      className="text-[11px] text-zinc-400 underline-offset-2 hover:text-white hover:underline"
                      onClick={() => setRole(user.email, user.role === "admin" ? "user" : "admin")}
                    >
                      {user.role === "admin" ? "Remover admin" : "Tornar admin"}
                    </button>
                  )}
                </div>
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
            <h2 className="font-semibold">Preços de venda</h2>
            <p className="text-sm text-zinc-500">
              Preço = custo do fornecedor ÷ taxa × (1 + margem), arredondado para cima de 10 em 10
              centavos e nunca abaixo do mínimo. Vale por armazém (e-mail) e por país/operadora (SMS).
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Margem e-mail %" value={emailMarkupPercent} onChange={setEmailMarkupPercent} />
              <Field label="Mínimo e-mail (centavos)" value={emailMinBrl} onChange={setEmailMinBrl} />
              <Field label="Margem SMS %" value={smsMarkupPercent} onChange={setSmsMarkupPercent} />
              <Field label="Mínimo SMS (centavos)" value={smsMinBrl} onChange={setSmsMinBrl} />
            </div>
            <div className="grid gap-1 rounded-lg border border-white/10 bg-white/[0.02] p-3 text-xs text-zinc-400 sm:grid-cols-2">
              {PRICE_EXAMPLES.map((ex) => {
                const cfg = { vndToBrlRate, emailMarkupPercent, emailMinBrl, smsMarkupPercent, smsMinBrl };
                const cost = Math.ceil((ex.vnd / (vndToBrlRate || 1)) * 100);
                const sale =
                  vndToBrlRate > 0
                    ? ex.kind === "email"
                      ? emailPriceCentavos(ex.vnd, cfg)
                      : smsPriceCentavos(ex.vnd, cfg)
                    : 0;
                return (
                  <p key={ex.label}>
                    {ex.label}: custo {formatBRL(cost)} → vende{" "}
                    <span className="font-semibold text-white">{formatBRL(sale)}</span>
                  </p>
                );
              })}
            </div>
            <button className="mf-btn mf-btn-primary" onClick={saveConfig}>
              Salvar preços
            </button>
          </div>

          <div className="mf-panel space-y-4 p-5">
            <h2 className="font-semibold">Recarga e fornecedor</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Markup % (outros)" value={markupPercent} onChange={setMarkupPercent} />
              <Field label="Taxa VND por BRL" value={vndToBrlRate} onChange={setVndToBrlRate} />
              <Field
                label="Depósito mín. (centavos)"
                value={minDepositBrl}
                onChange={setMinDepositBrl}
              />
            </div>
            {isOwner && (
              <div className="text-sm text-zinc-500">
                Saldo fornecedor OTPGmail:{" "}
                {providerBalance === null
                  ? "não disponível (configure OTPGMAIL_API_KEY)"
                  : `${providerBalance.toLocaleString("pt-BR")} VND`}
              </div>
            )}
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

const VND_PER_USD = 26195;
const LOW_BALANCE_USD = 5;

function ProviderBalanceCard({ vnd, onRefresh }: { vnd: number | null; onRefresh: () => void }) {
  const usd = vnd === null ? null : vnd / VND_PER_USD;
  const low = usd !== null && usd < LOW_BALANCE_USD;
  return (
    <div
      className={`mf-panel flex flex-wrap items-center justify-between gap-3 p-4 ${
        low ? "border-amber-500/40 bg-amber-500/[0.06]" : ""
      }`}
    >
      <div>
        <div className="text-xs text-zinc-500">Saldo OTPGmail · visível só para você</div>
        {vnd === null ? (
          <div className="mt-1 text-sm text-zinc-400">Não disponível (verifique OTPGMAIL_API_KEY)</div>
        ) : (
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-2xl font-semibold">≈ US$ {usd!.toFixed(2)}</span>
            <span className="text-sm text-zinc-500">{vnd.toLocaleString("pt-BR")} VND</span>
          </div>
        )}
        {low && (
          <div className="mt-1 text-xs text-amber-400">Saldo baixo — recarregue na OTPGmail para não falhar pedidos.</div>
        )}
      </div>
      <div className="flex gap-2">
        <button className="mf-btn" onClick={onRefresh}>
          Atualizar
        </button>
        <a className="mf-btn mf-btn-primary" href="https://otpgmail.net" target="_blank" rel="noopener noreferrer">
          Recarregar
        </a>
      </div>
    </div>
  );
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
