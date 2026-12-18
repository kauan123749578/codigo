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

  const orderSelect = {
    id: true,
    serviceCode: true,
    serviceName: true,
    email: true,
    otpJson: true,
    status: true,
    createdAt: true,
  } as const;

  const [
    wallet,
    recent,
    otpOrders,
    orderCount,
    waitingCount,
    user,
    otpSpent,
    shopSpent,
  ] = await Promise.all([
      prisma.wallet.findUnique({
        where: { userId },
        select: { balance: true, reserved: true },
      }),
      prisma.order.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: orderSelect,
      }),
      prisma.order.findMany({
        where: { userId, NOT: { otpJson: "[]" } },
        orderBy: { createdAt: "desc" },
        take: 24,
        select: orderSelect,
      }),
      prisma.order.count({ where: { userId } }),
      prisma.order.count({ where: { userId, status: "waiting_code" } }),
      prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
      prisma.order.aggregate({
        where: { userId, NOT: { status: "cancelled" } },
        _sum: { priceBrl: true },
      }),
      prisma.shopOrder.aggregate({
        where: { userId, NOT: { status: "cancelled" } },
        _sum: { priceBrl: true },
      }),
    ]);
  const totalSpent = (otpSpent._sum.priceBrl ?? 0) + (shopSpent._sum.priceBrl ?? 0);
  const memberSince = user?.createdAt
    ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(user.createdAt)
    : "—";
  const lastOrder = recent[0] ?? null;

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

      <DashboardMonitor />

      <section className="mf-panel grid gap-x-8 p-5 lg:grid-cols-2">
          <div className="flex items-center justify-between lg:col-span-2">
            <h2
              className="text-lg font-semibold text-white"
              style={{ fontFamily: "var(--font-syne), sans-serif" }}
            >
              Resumo
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
              Sua conta
            </span>
          </div>

          <dl className="mt-4 divide-y divide-white/[0.06] text-sm">
            <SummaryRow label="Preço por OTP" value="R$ 2,00" />
            <SummaryRow label="Gasto total" value={formatBRL(totalSpent)} />
            <SummaryRow
              label="Último pedido"
              value={lastOrder ? lastOrder.serviceName : "Nenhum ainda"}
            />
            <SummaryRow label="Cliente desde" value={memberSince} mono />
          </dl>

          <div className="flex flex-col">
          <div className="mt-4 flex items-end justify-between">
            <span className="text-sm text-zinc-400">Saldo</span>
            <span
              className="text-3xl font-bold tracking-tight text-white"
              style={{ fontFamily: "var(--font-syne), sans-serif" }}
            >
              {formatBRL(balance)}
            </span>
          </div>
          <p className="mt-1 text-right text-xs text-zinc-500">
            Dá para {Math.floor(balance / 200)} código{Math.floor(balance / 200) === 1 ? "" : "s"}
          </p>

          <div className="mt-4 flex flex-col gap-2">
            <Link
              href="/app/comprar"
              className="mf-btn mf-btn-primary h-11 w-full rounded-xl text-sm"
            >
              Comprar código →
            </Link>
            <OpenBalanceButton className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm">
              Adicionar saldo via PIX
            </OpenBalanceButton>
          </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t lg:col-span-2 border-white/[0.06] pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-600">
            <Link href="/app/historico" className="transition hover:text-white">
              Ver histórico
            </Link>
            <span>PIX instantâneo</span>
          </div>
      </section>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-zinc-400">{label}</dt>
      <dd className={`truncate font-semibold text-white ${mono ? "font-mono text-[13px]" : ""}`}>
        {value}
      </dd>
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
