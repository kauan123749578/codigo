import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatBRL } from "@/lib/format";
import { OpenBalanceButton } from "@/components/open-balance-button";
import { DashboardMonitor } from "@/components/dashboard-monitor";
type Otp = { code: string; receivedAt: number };

export default async function OverviewPage() {
  const session = await auth();
  const userId = session!.user.id;
  const firstName = (session!.user.name || "aí").split(" ")[0];

  const [wallet, otpOrders, orderCount, waitingCount] = await Promise.all([
    prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true, reserved: true },
    }),
    prisma.order.findMany({
      where: { userId, NOT: { otpJson: "[]" } },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: { otpJson: true },
    }),
    prisma.order.count({ where: { userId } }),
    prisma.order.count({ where: { userId, status: "waiting_code" } }),
  ]);

  const balance = wallet?.balance ?? 0;
  const reserved = wallet?.reserved ?? 0;

  const codeCount = otpOrders.reduce((n, order) => n + safeOtp(order.otpJson).length, 0);
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("pt-BR", {
      hour: "numeric",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    }).format(now)
  );
  const greeting =
    hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const dateLabel = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(now);

  const stats = [
    { label: "Saldo", value: formatBRL(balance), hint: reserved > 0 ? `${formatBRL(reserved)} reservado` : "Disponível agora", href: "/app/carteira" },
    { label: "Pedidos", value: String(orderCount), hint: "Total na conta", href: "/app/pedidos" },
    { label: "Códigos OTP", value: String(codeCount), hint: "Recebidos", href: "/app/inbox" },
    { label: "Aguardando", value: String(waitingCount), hint: "Pedidos no fluxo", href: "/app/pedidos" },
  ];

  return (
    <div className="flex w-full flex-col gap-4 md:gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-white sm:text-[1.75rem]">
          <SparkleIcon />
          {greeting}, {firstName}
        </h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-zinc-400">{dateLabel}</span>
          <Link
            href="/app/alugar"
            className="mf-btn mf-btn-primary h-10 rounded-xl px-4 text-sm"
          >
            <span className="text-lg leading-none">+</span> Novo pedido
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="mf-panel px-4 py-4 sm:px-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-zinc-300">{stat.label}</p>
              <Link
                href={stat.href}
                className="text-zinc-400 transition hover:text-white"
                aria-label={`Abrir ${stat.label}`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M5 12h14m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
            <div className="mt-2 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-full truncate text-2xl font-semibold tracking-tight text-white">{stat.value}</p>
              {stat.label === "Saldo" && (
                <OpenBalanceButton className="mf-btn mf-btn-secondary h-8 shrink-0 rounded-lg px-3 text-xs">
                  + Deposita
                </OpenBalanceButton>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-500">{stat.hint}</p>
          </div>
        ))}
      </div>

      <DashboardMonitor balance={balance} />
    </div>
  );
}

function SparkleIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden className="shrink-0 drop-shadow-[0_0_8px_rgba(250,204,21,0.45)]">
      <path d="M10 2.5c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7Z" fill="#fde68a" />
      <path d="M18.5 14c.3 2 1.2 2.9 3.2 3.2-2 .3-2.9 1.2-3.2 3.2-.3-2-1.2-2.9-3.2-3.2 2-.3 2.9-1.2 3.2-3.2Z" fill="#fcd34d" />
    </svg>
  );
}

function safeOtp(json: string): Otp[] {
  try {
    return JSON.parse(json || "[]");
  } catch {
    return [];
  }
}
