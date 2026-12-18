import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatBRL } from "@/lib/format";
import { OpenBalanceButton } from "@/components/open-balance-button";
import { MailFlowStar } from "@/components/mailflow-logo";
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
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  })
    .format(now)
    .toUpperCase();

  const stats = [
    { label: "Saldo", value: formatBRL(balance), hint: reserved > 0 ? `${formatBRL(reserved)} reservado` : "Disponível agora" },
    { label: "Pedidos", value: String(orderCount), hint: "Total na conta" },
    { label: "Códigos", value: String(codeCount), hint: "OTPs recebidos" },
    { label: "Aguardando", value: String(waitingCount), hint: "Pedidos no fluxo" },
  ];

  return (
    <div className="flex w-full flex-col gap-5 md:gap-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center">
            <MailFlowStar size={42} />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              {dateLabel}
            </p>
            <h1
              className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-[2rem]"
              style={{ fontFamily: "var(--font-syne), sans-serif" }}
            >
              {greeting}, {firstName}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <OpenBalanceButton className="mf-btn mf-btn-secondary h-11 rounded-full px-4 text-sm">
            + Pix
          </OpenBalanceButton>
          <Link
            href="/app/comprar"
            className="mf-btn mf-btn-primary h-11 rounded-full px-5 text-sm"
          >
            Novo pedido
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="mf-panel px-4 py-4 sm:px-5">
            <p className="text-xs text-zinc-500">{stat.label}</p>
            <p
              className="mt-2 text-2xl font-semibold tracking-tight text-white"
              style={{ fontFamily: "var(--font-syne), sans-serif" }}
            >
              {stat.value}
            </p>
            <p className="mt-1 text-[11px] text-zinc-600">{stat.hint}</p>
          </div>
        ))}
      </div>

      <DashboardMonitor balance={balance} />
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
