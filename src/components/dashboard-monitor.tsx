"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatBRL } from "@/lib/format";
import { ServiceIcon } from "@/lib/service-icons";

type GmailOrder = {
  id: string;
  serviceCode: string;
  serviceName: string;
  domain: string;
  email: string | null;
  status: string;
  priceBrl: number;
  createdAt: string;
  otp: Array<{ code: string; receivedAt: number }>;
  acceptsMoreCodes?: boolean;
  rentExpiresAt?: string | null;
  blockReason?: string | null;
};

type PhoneOrder = {
  id: string;
  title: string;
  status: string;
  priceBrl: number;
  createdAt: string;
  payload: {
    phone?: string | null;
    code?: string | null;
    codes?: string[];
    canCancel?: boolean;
    canRequestNextCode?: boolean;
    waitingNextCode?: boolean;
    service?: { code?: string; name?: string };
    country?: { iso?: string; name?: string; callingCode?: string };
  };
};

type Tab = "gmail" | "sms";
type Tone = "amber" | "emerald" | "violet" | "zinc";
type HistoryItem = { code: string; label: string; at: number };

const POLL_MS = 2000;
const PHONE_OPEN = ["pending", "waiting", "received"];

const GMAIL_STATUS: Record<string, { label: string; tone: Tone }> = {
  waiting_code: { label: "Aguardando", tone: "amber" },
  completed: { label: "Concluído", tone: "emerald" },
  cancelled: { label: "Reembolsado", tone: "zinc" },
  expired: { label: "Expirado", tone: "zinc" },
};

const PHONE_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Buscando número", tone: "amber" },
  waiting: { label: "Aguardando SMS", tone: "amber" },
  received: { label: "Código recebido", tone: "emerald" },
  completed: { label: "Concluído", tone: "emerald" },
  cancelled: { label: "Reembolsado", tone: "zinc" },
  expired: { label: "Expirado", tone: "zinc" },
  failed: { label: "Falhou", tone: "zinc" },
};

export function DashboardMonitor({ actions }: { actions?: React.ReactNode }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("gmail");
  const [gmailOrders, setGmailOrders] = useState<GmailOrder[]>([]);
  const [phoneOrders, setPhoneOrders] = useState<PhoneOrder[]>([]);
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const loadGmail = useCallback(
    () =>
      fetch("/api/orders")
        .then((r) => r.json())
        .then((d) => setGmailOrders(d.orders || []))
        .catch(() => {}),
    []
  );
  const loadPhones = useCallback(
    () =>
      fetch("/api/phone?orders=1")
        .then((r) => r.json())
        .then((d) => setPhoneOrders(d.orders || []))
        .catch(() => {}),
    []
  );

  useEffect(() => {
    loadGmail();
    loadPhones();
  }, [loadGmail, loadPhones]);

  const gmail = gmailOrders[0] ?? null;
  const phone = phoneOrders.find((o) => PHONE_OPEN.includes(o.status)) ?? phoneOrders[0] ?? null;

  const gmailWaiting = gmail?.status === "waiting_code" || !!gmail?.acceptsMoreCodes;
  const phoneWaiting =
    !!phone && PHONE_OPEN.includes(phone.status) && (!phone.payload?.code || !!phone.payload?.waitingNextCode);

  const refreshGmail = useCallback(async () => {
    if (!gmail) return;
    const res = await fetch(`/api/orders/${gmail.id}`);
    if (!res.ok) return;
    const data = await res.json();
    if (data.order) setGmailOrders((list) => list.map((o) => (o.id === data.order.id ? data.order : o)));
  }, [gmail]);

  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(() => {
      if (gmailWaiting) refreshGmail();
      if (phoneWaiting) loadPhones();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [auto, gmailWaiting, phoneWaiting, refreshGmail, loadPhones]);

  async function run(action: () => Promise<Response | void>) {
    setBusy(true);
    setErr("");
    try {
      const res = await action();
      if (res && !res.ok) {
        const data = await res.json().catch(() => ({}));
        setErr(data.error || "Não foi possível concluir");
      }
      await Promise.all([loadGmail(), loadPhones()]);
      router.refresh();
    } catch {
      setErr("Erro de conexão");
    } finally {
      setBusy(false);
    }
  }

  const history: HistoryItem[] = [
    ...gmailOrders.flatMap((o) =>
      o.otp.map((c) => ({
        code: c.code,
        label: `${o.serviceName} (${o.domain === "icloud.com" ? "iCloud" : "Gmail"})`,
        at: c.receivedAt ? c.receivedAt * 1000 : new Date(o.createdAt).getTime(),
      }))
    ),
    ...phoneOrders.flatMap((o) => {
      const codes = o.payload?.codes?.length ? o.payload.codes : o.payload?.code ? [o.payload.code] : [];
      const cc = o.payload?.country?.callingCode;
      return codes.map((code) => ({
        code,
        label: `${phoneServiceName(o)}${cc ? ` (+${cc})` : ""}`,
        at: new Date(o.createdAt).getTime(),
      }));
    }),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);

  const gmailCodes = gmail ? [...gmail.otp].reverse() : [];
  const latest = tab === "gmail" ? gmailCodes[0]?.code || null : phone?.payload?.code || null;
  const waiting = tab === "gmail" ? gmailWaiting : phoneWaiting;
  const hasOrder = tab === "gmail" ? !!gmail : !!phone;

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
      <div className="flex w-full max-w-sm rounded-xl border border-white/10 bg-white/[0.03] p-1">
        {(
          [
            ["gmail", "Gmail Real"],
            ["sms", "Número Virtual SMS"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setErr("");
            }}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
              tab === key
                ? "border border-white/15 bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                : "border border-transparent text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
        {actions}
      </div>

      <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
        <section className="mf-panel flex flex-col p-4 lg:min-h-0 lg:overflow-y-auto">
          {tab === "gmail" ? (
            <GmailActive
              order={gmail}
              phone={phone}
              busy={busy}
              onShowPhone={() => setTab("sms")}
              onCancel={() => gmail && run(() => fetch(`/api/orders/${gmail.id}/cancel`, { method: "POST" }))}
              onNext={() => gmail && run(() => fetch(`/api/orders/${gmail.id}/next-code`, { method: "POST" }))}
            />
          ) : (
            <PhoneActive
              order={phone}
              busy={busy}
              onCancel={() => phone && run(() => fetch(`/api/phone/${phone.id}/cancel`, { method: "POST" }))}
              onNext={() => phone && run(() => fetch(`/api/phone/${phone.id}/next`, { method: "POST" }))}
            />
          )}
          {err && <p className="mt-3 text-xs text-red-300">{err}</p>}
        </section>

        <section className="mf-panel flex flex-col p-4 lg:min-h-0">
          <h2 className="text-base font-semibold text-white">Monitor de OTP em Tempo Real</h2>

          <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.1em] text-zinc-400">
            {tab === "gmail" ? "Código de verificação recebido" : "Código SMS recebido"}
          </p>
          <div
            className={`mt-2 flex items-center gap-3 rounded-xl border px-4 py-2.5 transition ${
              latest
                ? "border-violet-400/60 bg-black/40 shadow-[0_0_24px_rgba(139,92,246,0.25),inset_0_0_18px_rgba(139,92,246,0.08)]"
                : "border-white/10 bg-black/30"
            }`}
          >
            <span
              className={`min-w-0 flex-1 truncate font-mono text-2xl font-bold tracking-[0.25em] ${
                latest ? "text-white" : "text-zinc-600"
              }`}
            >
              {latest || "––––––"}
            </span>
            <CopyButton value={latest} label="Copiar Código" primary />
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            {!hasOrder
              ? tab === "gmail"
                ? "Alugue um Gmail para começar a monitorar os códigos."
                : "Alugue um número para começar a monitorar os SMS."
              : latest
                ? tab === "gmail" && gmail?.acceptsMoreCodes
                  ? "Código recebido. Novos códigos desta caixa aparecem aqui sozinhos."
                  : "Código recebido. Pode copiar e colar no app."
                : waiting
                  ? tab === "gmail"
                    ? "Aguardando o e-mail com o código chegar na caixa…"
                    : "Aguardando o SMS com o código chegar no número…"
                  : "Este pedido não está mais aguardando código."}
          </p>

          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={auto}
              aria-label="Monitorar automaticamente"
              onClick={() => setAuto((v) => !v)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                auto ? "bg-violet-500 shadow-[0_0_14px_rgba(139,92,246,0.55)]" : "bg-white/15"
              }`}
            >
              <span
                className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${auto ? "left-6" : "left-1"}`}
              />
            </button>
            <span className="text-sm font-medium text-white">
              {auto ? "Monitorando automaticamente" : "Monitoramento pausado"}{" "}
              <span className="text-zinc-500">(2s)</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => run(async () => (tab === "gmail" ? refreshGmail() : loadPhones()))}
            disabled={!hasOrder || busy}
            className="mf-btn mf-btn-secondary mt-3 h-9 w-full shrink-0 rounded-xl text-sm"
          >
            {busy ? "Consultando…" : "Consultar código agora"}
          </button>

          <div className="mt-3 flex min-h-0 flex-1 flex-col border-t border-white/[0.08] pt-2.5">
            <p className="text-sm text-zinc-400">Histórico</p>
            {history.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-600">Nenhum código ainda.</p>
            ) : (
              <ul className="mt-2 max-h-32 space-y-2 overflow-y-auto lg:max-h-none lg:min-h-0 lg:flex-1">
                {history.map((h, i) => (
                  <li key={`${h.code}-${h.at}-${i}`} className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-zinc-400">
                      <span className="font-mono font-semibold text-white">{h.code}</span> - {h.label}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-zinc-500">
                      {new Date(h.at).toLocaleTimeString("pt-BR")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function GmailActive({
  order,
  phone,
  busy,
  onShowPhone,
  onCancel,
  onNext,
}: {
  order: GmailOrder | null;
  phone: PhoneOrder | null;
  busy: boolean;
  onShowPhone: () => void;
  onCancel: () => void;
  onNext: () => void;
}) {
  const status = order
    ? order.otp.length > 0
      ? order.acceptsMoreCodes
        ? { label: `${order.otp.length} código${order.otp.length > 1 ? "s" : ""} · recebendo`, tone: "violet" as Tone }
        : { label: "Código recebido", tone: "emerald" as Tone }
      : GMAIL_STATUS[order.status] || { label: order.status, tone: "zinc" as Tone }
    : null;
  const active = !!order && (order.status === "waiting_code" || !!order.acceptsMoreCodes);
  const kind = order?.domain === "icloud.com" ? "iCloud Real" : "Gmail Real";

  return (
    <>
      <ActiveHeader>
        {order && (
          <>
            {active && <Badge tone="emerald" dot>Ativo</Badge>}
            <Badge tone="zinc" dot>{kind}</Badge>
            {status && <Badge tone={status.tone}>{status.label}</Badge>}
          </>
        )}
      </ActiveHeader>

      {!order ? (
        <Empty text="Nenhum Gmail alugado ainda." href="/app/alugar" cta="Alugar Gmail" />
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          <ServiceHeader code={order.serviceCode} name={order.serviceName} title={kind} subtitle={`${order.serviceName} OTP`} />
          <DisplayBox label="E-mail display" value={order.email} placeholder="Gerando e-mail…" />

          {phone ? (
            <button
              type="button"
              onClick={onShowPhone}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-left transition hover:border-white/20"
            >
              <PhoneGlyph />
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">Número ativo</span>
                <span className="block truncate font-mono text-sm text-white">
                  {phone.payload?.phone || "Buscando número…"}
                </span>
              </span>
              <span className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] text-zinc-300">
                SMS Virtual
              </span>
              <ChevronRight />
            </button>
          ) : (
            <Link
              href="/app/sms"
              className="flex items-center gap-3 rounded-xl border border-dashed border-white/10 px-3 py-2.5 text-sm text-zinc-500 transition hover:border-white/20 hover:text-zinc-300"
            >
              <PhoneGlyph />
              <span className="flex-1">Nenhum número ativo</span>
              <span className="text-xs">Alugar número →</span>
            </Link>
          )}

          <dl className="text-sm">
            <Row label="Pedido" value={order.id.slice(-10)} mono />
            <Row label="Criado" value={formatDate(order.createdAt)} />
            <Row label="Códigos recebidos" value={String(order.otp.length)} />
            {order.acceptsMoreCodes && order.rentExpiresAt && (
              <Row label="Recebe códigos até" value={formatDate(order.rentExpiresAt)} />
            )}
            <Row label="Preço" value={formatBRL(order.priceBrl)} />
          </dl>

          {order.acceptsMoreCodes && (
            <button type="button" onClick={onNext} disabled={busy} className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm">
              Receber outro código
            </button>
          )}
          {!order.acceptsMoreCodes && order.otp.length > 0 && order.blockReason && (
            <p className="text-xs text-zinc-500">{order.blockReason}</p>
          )}

          {order.status === "waiting_code" && order.otp.length === 0 && (
            <button type="button" onClick={onCancel} disabled={busy} className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm">
              Cancelar e reembolsar
            </button>
          )}
        </div>
      )}
    </>
  );
}

function PhoneActive({
  order,
  busy,
  onCancel,
  onNext,
}: {
  order: PhoneOrder | null;
  busy: boolean;
  onCancel: () => void;
  onNext: () => void;
}) {
  const p = order?.payload || {};
  const status = order ? PHONE_STATUS[order.status] || { label: order.status, tone: "zinc" as Tone } : null;
  const active = !!order && PHONE_OPEN.includes(order.status);
  const name = order ? phoneServiceName(order) : "";
  const country = p.country ? `${p.country.name || p.country.iso}${p.country.callingCode ? ` (+${p.country.callingCode})` : ""}` : "—";
  const canCancel = !!order && (order.status === "waiting" || order.status === "pending") && p.canCancel !== false;

  return (
    <>
      <ActiveHeader>
        {order && (
          <>
            {active && <Badge tone="emerald" dot>Ativo</Badge>}
            <Badge tone="zinc" dot>SMS Virtual</Badge>
            {status && <Badge tone={status.tone}>{status.label}</Badge>}
          </>
        )}
      </ActiveHeader>

      {!order ? (
        <Empty text="Nenhum número alugado ainda." href="/app/sms" cta="Alugar número" />
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          <ServiceHeader code={phoneServiceCode(order)} name={name} title="Número Virtual" subtitle={`${name} SMS`} />
          <DisplayBox
            label="Número comprado"
            value={p.phone || null}
            placeholder={order.status === "pending" ? "Buscando número…" : "—"}
          />

          <dl className="text-sm">
            <Row label="Serviço" value={name} />
            <Row label="País" value={country} />
            <Row label="Pedido" value={order.id.slice(-10)} mono />
            <Row label="Criado" value={formatDate(order.createdAt)} />
            <Row label="Preço" value={formatBRL(order.priceBrl)} />
          </dl>

          {canCancel && (
            <button type="button" onClick={onCancel} disabled={busy} className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm">
              Cancelar e reembolsar
            </button>
          )}
          {order.status === "received" && p.canRequestNextCode && !p.waitingNextCode && (
            <button type="button" onClick={onNext} disabled={busy} className="mf-btn mf-btn-secondary h-10 w-full rounded-xl text-sm">
              Pedir outro código (grátis)
            </button>
          )}
        </div>
      )}
    </>
  );
}

function ActiveHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold text-white">Pedido Ativo</h2>
      <div className="flex flex-wrap justify-end gap-1.5">{children}</div>
    </div>
  );
}

function ServiceHeader({ code, name, title, subtitle }: { code: string; name: string; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3">
      <ServiceIcon code={code} name={name} size={22} className="h-10 w-10 rounded-xl" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-white">{title}</p>
        <p className="truncate text-xs text-zinc-500">({subtitle})</p>
      </div>
    </div>
  );
}

function DisplayBox({ label, value, placeholder }: { label: string; value: string | null; placeholder: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-zinc-500">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-white">{value || placeholder}</span>
        {value && <CopyButton value={value} label="Copiar" />}
      </div>
    </div>
  );
}

function Empty({ text, href, cta }: { text: string; href: string; cta: string }) {
  return (
    <div className="mt-3 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-4 py-6 text-center">
      <p className="text-sm font-semibold text-white">{text}</p>
      <Link href={href} className="mf-btn mf-btn-secondary mt-3 h-9 rounded-lg px-4 text-xs">
        {cta} →
      </Link>
    </div>
  );
}

function CopyButton({ value, label, primary = false }: { value: string | null; label: string; primary?: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const el = document.createElement("textarea");
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={copy}
      disabled={!value}
      className={`mf-btn shrink-0 rounded-lg text-xs ${primary ? "mf-btn-primary h-9 px-4" : "mf-btn-secondary h-8 px-3"}`}
    >
      {!primary && (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden>
          <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      )}
      {copied ? "Copiado!" : label}
    </button>
  );
}

function Badge({ tone, dot = false, children }: { tone: Tone; dot?: boolean; children: React.ReactNode }) {
  const tones: Record<Tone, string> = {
    amber: "border-amber-400/40 bg-amber-500/10 text-amber-300",
    emerald: "border-emerald-400/40 bg-emerald-500/10 text-emerald-300",
    violet: "border-violet-400/40 bg-violet-500/10 text-violet-300",
    zinc: "border-white/10 bg-white/[0.04] text-zinc-400",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${tones[tone]}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-zinc-400">{label}</dt>
      <dd className={`truncate text-white ${mono ? "font-mono text-[13px]" : "font-medium"}`}>{value}</dd>
    </div>
  );
}

function PhoneGlyph() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-300">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function ChevronRight() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0 text-zinc-500">
      <path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PHONE_SERVICE_NAMES: Record<string, string> = {
  wa: "WhatsApp",
  tg: "Telegram",
  ig: "Instagram",
  fb: "Facebook",
  go: "Google",
  tt: "TikTok",
  ds: "Discord",
  tw: "Twitter",
};

function phoneServiceCode(o: PhoneOrder) {
  return o.payload?.service?.code || o.payload?.service?.name || o.title.split(" · ")[1] || "";
}

function phoneServiceName(o: PhoneOrder) {
  const raw = o.payload?.service?.name || o.title.split(" · ")[1] || o.title;
  return PHONE_SERVICE_NAMES[raw.toLowerCase()] || raw;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
