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

  const [wallet, otpOrders, mailCount, shopCount, mailWaiting, phoneWaiting, phoneWithCode] = await Promise.all([
    prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true, reserved: true },
    }),
    prisma.order.findMany({
      where: { userId, NOT: { otpJson: "[]" } },
      select: { otpJson: true },
    }),
    prisma.order.count({ where: { userId } }),
    prisma.shopOrder.count({ where: { userId } }),
    prisma.order.count({ where: { userId, status: "waiting_code" } }),
    prisma.shopOrder.count({ where: { userId, kind: "phone", status: { in: ["pending", "waiting"] } } }),
    prisma.shopOrder.findMany({
      where: { userId, kind: "phone", status: { in: ["received", "completed"] } },
      select: { payloadJson: true },
    }),
  ]);

  const balance = wallet?.balance ?? 0;
  const reserved = wallet?.reserved ?? 0;
  const orderCount = mailCount + shopCount;
  const waitingCount = mailWaiting + phoneWaiting;

  const codeCount =
    otpOrders.reduce((n, order) => n + safeOtp(order.otpJson).length, 0) +
    phoneWithCode.reduce((n, order) => n + phoneCodeCount(order.payloadJson), 0);
  const now = new Date();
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
    <div className="flex w-full flex-col gap-3 lg:h-[calc(100dvh-7rem)]">
      <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="mf-panel px-4 py-3 sm:px-5">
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
            <div className="mt-1 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-full truncate text-xl font-semibold tracking-tight text-white">{stat.value}</p>
              {stat.label === "Saldo" && (
                <OpenBalanceButton className="mf-btn mf-btn-secondary h-8 shrink-0 rounded-lg px-3 text-xs">
                  + Deposita
                </OpenBalanceButton>
              )}
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">{stat.hint}</p>
          </div>
        ))}
      </div>

      <DashboardMonitor
        actions={
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-zinc-400 sm:inline">{dateLabel}</span>
            <Link href="/app/alugar" className="mf-btn mf-btn-primary h-9 rounded-xl px-4 text-sm">
              <span className="text-lg leading-none">+</span> Novo pedido
            </Link>
          </div>
        }
      />
    </div>
  );
}

function safeOtp(json: string): Otp[] {
  try {
    return JSON.parse(json || "[]");
  } catch {
    return [];
  }
}

function phoneCodeCount(json: string | null): number {
  try {
    const p = JSON.parse(json || "{}") as { code?: string | null; codes?: string[] };
    return p.codes?.length || (p.code ? 1 : 0);
  } catch {
    return 0;
  }
}
