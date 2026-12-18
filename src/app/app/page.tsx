import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";
import { CopyButton } from "@/components/copy-button";
import { OpenBalanceButton } from "@/components/open-balance-button";
import { MailFlowStar } from "@/components/mailflow-logo";
import { getCatalogServices } from "@/lib/services-catalog";

type Otp = { code: string; receivedAt: number };

const QUICK_CODES = [
  { match: "instagram", name: "Instagram", fallbackCode: "ig" },
  { match: "discord", name: "Discord", fallbackCode: "ds" },
  { match: "tiktok", name: "TikTok", fallbackCode: "lf" },
  { match: "claude", name: "Claude", fallbackCode: "acz" },
] as const;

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
    catalog,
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
        take: 6,
        select: orderSelect,
      }),
      prisma.order.findMany({
        where: { userId, NOT: { otpJson: "[]" } },
        orderBy: { createdAt: "desc" },
        take: 24,
        select: orderSelect,
      }),
      getCatalogServices(),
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

  const codesFeed: Array<{
    id: string;
    code: string;
    serviceName: string;
    serviceCode: string;
    email: string | null;
    at: number;
  }> = [];

  for (const order of otpOrders) {
    const otps = safeOtp(order.otpJson);
    for (let i = otps.length - 1; i >= 0; i--) {
      codesFeed.push({
        id: `${order.id}-${i}`,
        code: otps[i].code,
        serviceName: order.serviceName,
        serviceCode: order.serviceCode,
        email: order.email,
        at: otps[i].receivedAt || 0,
      });
    }
  }
  codesFeed.sort((a, b) => b.at - a.at);
  const latest = codesFeed[0] || null;
  const hasCode = Boolean(latest?.code);

  const quick = QUICK_CODES.map((item) => {
    const s = catalog.find((service) =>
      service.name.toLowerCase().includes(item.match)
    );
    return {
      ...item,
      code: s?.code || item.fallbackCode,
      price: s?.gmail.priceBrlCentavos ?? 200,
      available: s?.gmail.available ?? false,
    };
  });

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
    { label: "Códigos", value: String(codesFeed.length), hint: "OTPs recebidos" },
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

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
        <section className="mf-panel relative flex flex-col justify-between p-4 sm:p-5 xl:col-span-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/zayon-logo.png"
            alt=""
            className="pointer-events-none absolute -right-6 top-1/2 h-[140px] w-auto -translate-y-1/2 opacity-[0.07] sm:h-[170px]"
          />

          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {hasCode ? (
                  <ServiceIcon
                    code={latest!.serviceCode}
                    name={latest!.serviceName}
                    size={18}
                    className="h-9 w-9 rounded-xl"
                  />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-sm text-zinc-400">
                    ○
                  </span>
                )}
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    Ao vivo
                  </p>
                  <p className="text-sm font-semibold text-white">
                    {hasCode ? latest!.serviceName : "Aguardando próximo OTP"}
                  </p>
                </div>
              </div>
              {hasCode ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Código no fluxo
                </span>
              ) : null}
            </div>

            {hasCode && latest?.email ? (
              <p className="mt-3 truncate font-mono text-xs text-zinc-500">
                {latest.email}
              </p>
            ) : null}
          </div>

          <div className="relative my-4 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            <OtpSlots code={latest?.code || null} />
          </div>

          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {hasCode ? (
              <>
                <CopyButton
                  value={latest!.code}
                  label="Copiar código"
                  className="mf-btn mf-btn-primary h-11 rounded-full px-6 text-sm"
                />
                <Link
                  href="/app/inbox"
                  className="text-center text-sm font-medium text-zinc-400 transition hover:text-white sm:text-right"
                >
                  Ver inbox →
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/app/comprar"
                  className="mf-btn mf-btn-primary h-11 rounded-full px-6 text-sm"
                >
                  Fazer primeiro pedido
                </Link>
                <p className="text-center text-xs text-zinc-600 sm:text-right">
                  O OTP aparece aqui no instante em que chega
                </p>
              </>
            )}
          </div>
        </section>

        <aside className="mf-panel flex flex-col p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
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

          <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-600">
            <Link href="/app/historico" className="transition hover:text-white">
              Ver histórico
            </Link>
            <span>PIX instantâneo</span>
          </div>
        </aside>
      </div>

      {/* Ticker de serviços — uma faixa, não grade de cards */}
      <section className="mf-panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">Em alta agora</h2>
          <Link href="/app/comprar" className="text-xs text-zinc-500 hover:text-white">
            Ver catálogo
          </Link>
        </div>
        <div className="flex gap-0 overflow-x-auto">
          {quick.map((s, i) => (
            <Link
              key={s.code}
              href="/app/comprar"
              className={`group flex min-w-[180px] flex-1 items-center gap-3 px-5 py-4 transition hover:bg-white/[0.04] ${
                i > 0 ? "border-l border-white/[0.06]" : ""
              }`}
            >
              <ServiceIcon code={s.code} name={s.name} size={18} className="h-9 w-9 rounded-xl" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{s.name}</p>
                <p className="text-xs text-zinc-500">
                  {formatBRL(s.price)}
                  <span className="text-zinc-600"> · OTP</span>
                </p>
              </div>
              <span className="ml-auto text-zinc-600 opacity-0 transition group-hover:opacity-100 group-hover:text-white">
                →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Atividade */}
      <section className="mf-panel">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-sm font-semibold text-white">Pedidos recentes</h2>
          <Link href="/app/pedidos" className="text-xs text-zinc-500 hover:text-white">
            Ver todos
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="border-t border-white/[0.06] px-5 py-12 text-center text-sm text-zinc-500">
            Nenhum pedido ainda. Comece pelo catálogo.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {recent.map((order) => {
              const otp = safeOtp(order.otpJson);
              const last = otp[otp.length - 1];
              return (
                <div
                  key={order.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ServiceIcon
                      code={order.serviceCode}
                      name={order.serviceName}
                      size={16}
                      className="h-9 w-9 rounded-xl"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">
                        {order.serviceName}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        {order.email || "Aguardando e-mail…"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pl-12 sm:pl-0">
                    {last ? (
                      <>
                        <code className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-sm tracking-widest text-white">
                          {last.code}
                        </code>
                        <CopyButton value={last.code} />
                      </>
                    ) : (
                      <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                        Aguardando
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/** Slots escuros com glow — diferente das caixinhas brancas do concorrente */
function OtpSlots({ code }: { code: string | null }) {
  const digits = code
    ? code.replace(/\s/g, "").slice(0, 8).split("")
    : Array.from({ length: 6 }, () => "");
  const mid = Math.ceil(digits.length / 2);

  return (
    <>
      {digits.map((d, i) => (
        <span key={i} className="contents">
          {i === mid && digits.length > 3 ? (
            <span className="px-0.5 text-xl font-light text-zinc-600 sm:px-1" aria-hidden>
              ·
            </span>
          ) : null}
          <span
            className={`flex h-10 w-8 items-center justify-center rounded-xl border font-mono text-lg font-semibold sm:h-11 sm:w-9 sm:text-xl ${
              d
                ? "border-white/20 bg-gradient-to-b from-white/15 to-white/[0.04] text-white shadow-[0_0_24px_rgba(255,255,255,0.08),inset_0_1px_0_rgba(255,255,255,0.2)]"
                : "border-white/10 bg-white/[0.03] text-zinc-700"
            }`}
          >
            {d || "·"}
          </span>
        </span>
      ))}
    </>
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
