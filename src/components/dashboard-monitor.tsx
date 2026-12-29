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
  codeDeadlineAt?: string | null;
  rentExpiresAt?: string | null;
  blockReason?: string | null;
};

type Tone = "amber" | "emerald" | "violet" | "zinc";
type HistoryItem = { code: string; label: string; at: number };

const POLL_MS = 2000;

const GMAIL_STATUS: Record<string, { label: string; tone: Tone }> = {
  waiting_code: { label: "Aguardando", tone: "amber" },
  completed: { label: "Concluído", tone: "emerald" },
  cancelled: { label: "Reembolsado", tone: "zinc" },
  expired: { label: "Expirado", tone: "zinc" },
};

export function DashboardMonitor({ actions }: { actions?: React.ReactNode }) {
  const router = useRouter();
  const [gmailOrders, setGmailOrders] = useState<GmailOrder[]>([]);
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
  useEffect(() => {
    loadGmail();
  }, [loadGmail]);

  const gmail = gmailOrders[0] ?? null;
  const gmailWaiting = gmail?.status === "waiting_code" || !!gmail?.acceptsMoreCodes;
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
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [auto, gmailWaiting, refreshGmail]);

  async function run(action: () => Promise<Response | void>) {
    setBusy(true);
    setErr("");
    try {
      const res = await action();
      if (res && !res.ok) {
        const data = await res.json().catch(() => ({}));
        setErr(data.error || "Não foi possível concluir");
      }
      await loadGmail();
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
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);

  const gmailCodes = gmail ? [...gmail.otp].reverse() : [];
  const latest = gmailCodes[0]?.code || null;

  return (
    <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
        <div className="hidden sm:block">{actions}</div>
        <Link
          href="/app/alugar"
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-semibold text-black shadow-[0_8px_30px_rgba(255,255,255,0.12)] transition active:scale-[0.99] sm:hidden"
        >
          <span className="text-lg leading-none">+</span> Novo pedido
        </Link>
      </div>

      <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
        <MobileActive
          gmail={gmail}
          busy={busy}
          err={err}
          onCancelGmail={() => gmail && run(() => fetch(`/api/orders/${gmail.id}/cancel`, { method: "POST" }))}
          onNextGmail={() => gmail && run(() => fetch(`/api/orders/${gmail.id}/next-code`, { method: "POST" }))}
        />
        <QuickRent />

        <section className="mf-panel hidden flex-col p-4 lg:flex lg:min-h-0 lg:overflow-y-auto">
          <GmailActive
            order={gmail}
            busy={busy}
            onCancel={() => gmail && run(() => fetch(`/api/orders/${gmail.id}/cancel`, { method: "POST" }))}
            onNext={() => gmail && run(() => fetch(`/api/orders/${gmail.id}/next-code`, { method: "POST" }))}
          />
          {err && <p className="mt-3 text-xs text-red-300">{err}</p>}
        </section>

        <section className="mf-panel flex flex-col p-4 max-lg:!bg-[#0E0E12] max-lg:!backdrop-blur-none lg:min-h-0">
          <h2 className="text-base font-semibold text-white">Monitor de OTP em Tempo Real</h2>

          <p className="mt-3 text-[11px] font-medium uppercase tracking-[0.1em] text-zinc-400">
            Código de verificação recebido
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
            {!gmail
              ? "Alugue um Gmail para começar a monitorar os códigos."
              : latest
                ? gmail.acceptsMoreCodes
                  ? "Código recebido. Novos códigos desta caixa aparecem aqui sozinhos."
                  : "Código recebido. Pode copiar e colar no app."
                : gmailWaiting
                  ? "Aguardando o e-mail com o código chegar na caixa…"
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
            onClick={() => run(refreshGmail)}
            disabled={!gmail || busy}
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
  busy,
  onCancel,
  onNext,
}: {
  order: GmailOrder | null;
  busy: boolean;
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

function MobileActive({
  gmail,
  busy,
  err,
  onCancelGmail,
  onNextGmail,
}: {
  gmail: GmailOrder | null;
  busy: boolean;
  err: string;
  onCancelGmail: () => void;
  onNextGmail: () => void;
}) {
  const kind = gmail?.domain === "icloud.com" ? "iCloud" : "Gmail";
  const code = gmail?.otp.length ? gmail.otp[gmail.otp.length - 1].code : null;
  const codeCount = gmail?.otp.length || 0;
  const target = gmail?.email || null;

  const waitingFirst = !!gmail && gmail.status === "waiting_code" && gmail.otp.length === 0;
  const receiving = !!gmail?.acceptsMoreCodes;

  const deadline = waitingFirst ? gmail?.codeDeadlineAt : receiving ? gmail?.rentExpiresAt : null;

  const status = !gmail
    ? null
    : waitingFirst
      ? { label: "Aguardando código OTP", tone: "emerald" as Tone, dot: true }
      : receiving
        ? { label: `${codeCount} código${codeCount > 1 ? "s" : ""} · recebendo`, tone: "violet" as Tone, dot: true }
        : code
          ? { label: "Código recebido", tone: "emerald" as Tone, dot: false }
          : { ...(GMAIL_STATUS[gmail.status] || { label: gmail.status, tone: "zinc" as Tone }), dot: false };

  return (
    <section className="flex flex-col rounded-[20px] border border-[#1E1E26] bg-[#0E0E12] p-4 lg:hidden">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-white">
        <MailGlyph />
        <span className="truncate">
          Pedido Ativo · {kind} Alugado
        </span>
      </h2>

      {!gmail ? (
        <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-[#1E1E26] px-4 py-6 text-center">
          <p className="text-sm font-semibold text-white">
            Nenhum Gmail alugado ainda.
          </p>
          <Link
            href="/app/alugar"
            className="mf-btn mf-btn-secondary mt-3 h-9 rounded-xl px-4 text-xs"
          >
            Alugar Gmail →
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-center justify-between gap-2">
            {status && (
              <Badge tone={status.tone} dot={status.dot}>
                {status.label}
              </Badge>
            )}
            {deadline && <Countdown to={deadline} />}
          </div>

          <div className="mt-4">
            <p className="text-xs text-[#9A9AA3]">Rentado Conta:</p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[15px] font-semibold text-white">
                {target || "Gerando e-mail…"}
              </span>
              <CopyButton value={target} label="Copiar e-mail" />
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs text-[#9A9AA3]">
              Código OTP Recebido:{codeCount > 1 ? <span className="text-[#62626B]"> ({codeCount} no total)</span> : null}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <span
                className={`rounded-xl border px-3.5 py-2 font-mono text-2xl font-bold tabular-nums tracking-[0.12em] ${
                  code
                    ? "border-emerald-400/30 bg-emerald-500/[0.06] text-white shadow-[0_0_20px_rgba(34,197,94,0.12)]"
                    : "border-[#1E1E26] bg-black/40 text-[#62626B]"
                }`}
              >
                {code ? formatOtp(code) : "––– –––"}
              </span>
              <CopyButton value={code} label="Copiar OTP" />
            </div>
          </div>

          {gmail.acceptsMoreCodes && (
            <button type="button" onClick={onNextGmail} disabled={busy} className="mf-btn mf-btn-secondary mt-4 h-10 w-full rounded-xl text-sm">
              Receber outro código
            </button>
          )}
          {waitingFirst && (
            <button type="button" onClick={onCancelGmail} disabled={busy} className="mf-btn mf-btn-secondary mt-4 h-10 w-full rounded-xl text-sm">
              Cancelar e reembolsar
            </button>
          )}

          <p className="mt-4 border-t border-[#1E1E26] pt-3 text-[11px] leading-relaxed text-[#62626B]">
            {waitingFirst
              ? `${deadline ? "Expira quando o cronômetro zerar" : "Expira em 25 minutos"} · Reembolso automático se não chegar código.`
              : receiving
                ? "Novos códigos aparecem aqui sozinhos enquanto o aluguel estiver ativo."
                : code
                  ? "Código entregue. Copie e cole no app."
                  : "Pedido encerrado."}
          </p>
        </>
      )}
      {err && <p className="mt-3 text-xs text-red-300">{err}</p>}
    </section>
  );
}

function QuickRent() {
  return (
    <section className="rounded-[20px] border border-[#1E1E26] bg-[#0E0E12] p-4 lg:hidden">
      <h2 className="text-[15px] font-semibold text-white">Novo Aluguel Rápido</h2>
      <div className="mt-3 grid gap-2">
        <Link
          href="/app/alugar"
          className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#1E1E26] bg-[#111116] text-[13px] font-medium text-white transition hover:border-white/20"
        >
          Alugar Gmail <span aria-hidden>→</span>
        </Link>
      </div>
    </section>
  );
}

function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="font-mono text-xl font-semibold tabular-nums text-white">
      {h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`}
    </span>
  );
}

function formatOtp(code: string) {
  return /^\d{6}$/.test(code) ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

function MailGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
      <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
