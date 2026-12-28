"use client";

import { Fragment, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  apiBase,
  balanceEndpoint,
  getDocProducts,
  productMarkdown,
  sharedErrors,
  type CodeSample,
  type DocEndpoint,
  type DocProduct,
  type DocProductId,
  type DocRow,
} from "@/lib/api-docs";

const TAB_ICONS: Record<DocProductId, ReactNode> = {
  inbox: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  ),
  phone: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M11 18h2" />
    </svg>
  ),
};

const noopSubscribe = () => () => {};

export default function DocsPage() {
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "http://localhost:3000");
  const urlTab = useSyncExternalStore(
    noopSubscribe,
    () => new URLSearchParams(window.location.search).get("tab"),
    () => null
  );
  const [picked, setPicked] = useState<DocProductId | null>(null);
  const tab: DocProductId = picked ?? (urlTab === "phone" ? "phone" : "inbox");

  const products = useMemo(() => getDocProducts(origin), [origin]);
  const product = products.find((p) => p.id === tab) ?? products[0];

  function selectTab(id: DocProductId) {
    setPicked(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="w-full space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight" style={{ fontFamily: "var(--font-syne), sans-serif" }}>
            Documentação API
          </h1>
          <p className="mt-1 text-[var(--text-secondary)]">
            Escolha o produto que você vai integrar — cada aba tem tudo o que é preciso para ele.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/v1/openapi"
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-white"
          >
            OpenAPI JSON
          </a>
          <a
            href="/llms.txt"
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-white"
          >
            llms.txt
          </a>
          <a
            href="/app/conta"
            className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-200"
          >
            Minha chave API
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {products.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => selectTab(p.id)}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition ${
              p.id === product.id
                ? "border-white/40 bg-white/[0.08] text-white shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
                : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
            }`}
          >
            {TAB_ICONS[p.id]}
            {p.tab}
          </button>
        ))}
      </div>

      <ProductDoc key={product.id} product={product} origin={origin} />
    </div>
  );
}

function ProductDoc({ product: p, origin }: { product: DocProduct; origin: string }) {
  const [copied, setCopied] = useState(false);

  async function copyForAi() {
    await navigator.clipboard.writeText(productMarkdown(p, origin));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4">
      <section className="mf-panel space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-xl font-semibold text-white">{p.title}</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyForAi}
              className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-200"
            >
              {copied ? "Copiado ✓" : "Copiar para IA"}
            </button>
            <a
              href={`/docs/api-v1-${p.slug}.md`}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-white"
            >
              Abrir .md
            </a>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{md(p.intro)}</p>
        {p.note && (
          <p className="rounded-xl border border-zinc-800 bg-white/[0.03] px-4 py-3 text-sm text-zinc-300">{md(p.note)}</p>
        )}
      </section>

      <QuickStart origin={origin} />

      <section className="mf-panel space-y-4 p-5">
        <h3 className="text-lg font-semibold">{p.stepsTitle}</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {p.steps.map((s, i) => (
            <a
              key={s.title}
              href={`#passo-${i + 1}`}
              className="rounded-xl border border-zinc-800 bg-white/[0.02] p-4 transition hover:border-zinc-600"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-xs font-bold text-zinc-900">
                {i + 1}
              </span>
              <p className="mt-3 font-semibold text-white">{s.title}</p>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                {s.method} {s.path}
              </p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">{s.summary}</p>
            </a>
          ))}
        </div>
      </section>

      {p.steps.map((s, i) => (
        <section key={s.title} id={`passo-${i + 1}`} className="mf-panel scroll-mt-24 space-y-3 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Passo {i + 1}</p>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold text-white">{s.title}</h3>
            <MethodPath method={s.method} path={s.path} />
          </div>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{md(s.desc)}</p>
          <CodeTabs code={s.code} />
          {s.response && <Collapsible label="Resposta 200">{s.response}</Collapsible>}
        </section>
      ))}

      {p.after?.length ? (
        <section className="mf-panel space-y-3 p-5">
          <h3 className="text-lg font-semibold">Depois do passo {p.steps.length}</h3>
          <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
            {p.after.map(([a, b]) => (
              <li key={a}>
                {md(a)} — {md(b)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mf-panel space-y-3 p-5">
        <h3 className="text-lg font-semibold">Status do pedido em palavras simples</h3>
        <Table head={["Status", "Valor", "Significado / o que fazer"]} rows={p.statuses} />
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h3 className="text-lg font-semibold">Perguntas comuns</h3>
        <div className="space-y-2">
          {p.faq.map((f) => (
            <details key={f.q} className="group rounded-xl border border-zinc-800 bg-white/[0.02] px-4 py-3">
              <summary className="cursor-pointer list-none text-sm font-medium text-white">
                <span className="mr-2 inline-block text-zinc-500 transition group-open:rotate-90">›</span>
                {f.q}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{md(f.a)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h3 className="text-lg font-semibold">{p.objectTitle}</h3>
        <p className="text-sm text-[var(--text-secondary)]">{md(p.objectIntro)}</p>
        <Table head={["Campo", "Tipo", "Significado"]} rows={p.objectFields} />
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h3 className="text-lg font-semibold">Códigos de erro</h3>
        <p className="text-sm text-[var(--text-secondary)]">
          {md(
            "Todo erro vem como `{\"success\": false, \"error\": {code, message, retryable, retryAfterSec}}`. Decida pelo `code`; `retryable` = true => espere `retryAfterSec` s e repita a mesma chamada."
          )}
        </p>
        <Table head={["Código", "HTTP", "retryable; retryAfterSec", "Significado"]} rows={[...p.errors, ...sharedErrors]} />
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h3 className="text-lg font-semibold">Regras</h3>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--text-secondary)]">
          {p.rules.map((r) => (
            <li key={r}>{md(r)}</li>
          ))}
        </ul>
      </section>

      <h3 className="pt-2 text-xl font-semibold text-white">Referência dos endpoints</h3>
      {p.endpoints.map((e) => (
        <EndpointBlock key={`${e.method} ${e.path}`} endpoint={e} />
      ))}
    </div>
  );
}

function QuickStart({ origin }: { origin: string }) {
  const balance = balanceEndpoint(origin);
  return (
    <section className="mf-panel space-y-4 p-5">
      <h3 className="text-lg font-semibold">Início rápido</h3>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Base URL</p>
          <Code>{apiBase(origin)}</Code>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">Autenticação</p>
          <Code>{"Authorization: Bearer mf_xxx..."}</Code>
        </div>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">
        {md(
          "Copie sua chave em **Minha conta** (prefixo `mf_`). A mesma chave e o mesmo saldo valem para todos os produtos. Dinheiro em reais (`2.5` = R$ 2,50); horários em Unix seconds."
        )}
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <MethodPath method={balance.method} path={balance.path} />
        <span className="text-sm text-[var(--text-secondary)]">{balance.purpose}</span>
      </div>
      <Code>{balance.curl}</Code>
      {balance.response && <Code>{balance.response}</Code>}
    </section>
  );
}

function EndpointBlock({ endpoint: e }: { endpoint: DocEndpoint }) {
  return (
    <section className="mf-panel space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <MethodPath method={e.method} path={e.path} />
        {e.idempotency && (
          <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-200">
            Idempotency-Key obrigatório
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{md(e.desc)}</p>
      {e.params?.length ? (
        <Table
          head={["Nome", "Em", "Tipo", "Obrigatório", "Descrição"]}
          rows={e.params.map((p) => [`\`${p.name}\``, p.in, p.type, p.required ? "sim" : "não", p.desc])}
        />
      ) : null}
      <Code>{e.curl}</Code>
      <p className="text-xs text-[var(--text-muted)]">
        Erros:{" "}
        {e.errors.map((c, i) => (
          <Fragment key={c}>
            {i > 0 && ", "}
            <code className="text-zinc-300">{c}</code>
          </Fragment>
        ))}
      </p>
    </section>
  );
}

function MethodPath({ method, path }: { method: string; path: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`rounded-md px-2 py-0.5 text-xs font-bold ${
          method === "GET" ? "bg-white text-zinc-900" : "bg-zinc-200/90 text-zinc-900"
        }`}
      >
        {method}
      </span>
      <code className="break-all text-sm text-zinc-200">{path}</code>
    </span>
  );
}

function CodeTabs({ code }: { code: CodeSample }) {
  const [lang, setLang] = useState<keyof CodeSample>("curl");
  const labels: Record<keyof CodeSample, string> = { curl: "cURL", python: "Python", node: "Node.js" };
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800">
      <div className="flex gap-1 border-b border-zinc-800 bg-white/[0.02] px-2 pt-2">
        {(Object.keys(labels) as (keyof CodeSample)[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setLang(k)}
            className={`rounded-t-lg px-3 py-1.5 text-xs transition ${
              lang === k ? "bg-zinc-800/80 text-white" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {labels[k]}
          </button>
        ))}
      </div>
      <Code flush>{code[lang]}</Code>
    </div>
  );
}

function Collapsible({ label, children }: { label: string; children: string }) {
  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-xs font-medium uppercase tracking-wide text-zinc-500 hover:text-zinc-300">
        <span className="mr-1 inline-block transition group-open:rotate-90">›</span>
        {label}
      </summary>
      <div className="mt-2">
        <Code>{children}</Code>
      </div>
    </details>
  );
}

function Table({ head, rows }: { head: string[]; rows: DocRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-500">
            {head.map((h) => (
              <th key={h} className="py-2 pr-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.join("|")} className="border-b border-zinc-800/60 align-top">
              {r.map((c, i) => (
                <td
                  key={i}
                  className={`py-2.5 pr-3 ${i === 0 ? "text-zinc-200" : "text-[var(--text-secondary)]"} ${
                    i === 0 && /^[A-Z_]+$/.test(c) ? "font-mono text-xs" : ""
                  }`}
                >
                  {md(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Code({ children, flush }: { children: string; flush?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group relative">
      <pre
        className={`overflow-x-auto whitespace-pre-wrap bg-[var(--bg)] p-3 pr-16 text-xs leading-relaxed text-[var(--text-secondary)] ${
          flush ? "" : "rounded-xl"
        }`}
      >
        {children}
      </pre>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(children);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-2 rounded-md border border-zinc-700 bg-zinc-900/80 px-2 py-1 text-[11px] text-zinc-400 opacity-0 transition hover:text-white group-hover:opacity-100"
      >
        {copied ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}

/** Renderiza `código` e **negrito** dos textos da documentação. */
function md(text: string): ReactNode {
  const parts = text.replace(/\\\|/g, "|").split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded bg-white/[0.06] px-1 py-0.5 text-[0.85em] text-zinc-200">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}
