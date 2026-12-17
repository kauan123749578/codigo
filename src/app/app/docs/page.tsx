"use client";

import { useMemo, useState } from "react";

type Tab = "overview" | "endpoints" | "errors" | "examples" | "ai";

export default function DocsPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const base = useMemo(() => {
    if (typeof window === "undefined") return "http://localhost:3000";
    return window.location.origin;
  }, []);

  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: "Visão geral" },
    { id: "endpoints", label: "Endpoints" },
    { id: "errors", label: "Erros" },
    { id: "examples", label: "Exemplos" },
    { id: "ai", label: "Para IAs" },
  ];

  return (
    <div className="w-full space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1
            className="text-3xl font-semibold tracking-tight"
            style={{ fontFamily: "var(--font-syne), sans-serif" }}
          >
            Documentação API
          </h1>
          <p className="mt-1 text-[var(--text-secondary)]">
            API pública MailFlow — alugue Gmail/iCloud e receba OTP via HTTP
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
            href="/app/api-keys"
            className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-200"
          >
            Gerar chave API
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-zinc-800 pb-px">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-t-lg px-3 py-2 text-sm transition ${
              tab === t.id
                ? "bg-zinc-800/80 text-white"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && <Overview base={base} />}
      {tab === "endpoints" && <Endpoints base={base} />}
      {tab === "errors" && <Errors />}
      {tab === "examples" && <Examples base={base} />}
      {tab === "ai" && <AiSection base={base} />}
    </div>
  );
}

function Overview({ base }: { base: string }) {
  return (
    <div className="space-y-4">
      <section className="mf-panel space-y-4 p-5">
        <h2 className="text-lg font-semibold">Base URL</h2>
        <Code>{`${base}/api/v1`}</Code>
        <h2 className="pt-2 text-lg font-semibold">Autenticação</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Gere uma chave em <strong className="text-white">Chaves de API</strong>{" "}
          (prefixo <code className="text-zinc-300">mf_</code>). Envie em todo
          request:
        </p>
        <Code>{`Authorization: Bearer mf_xxx...`}</Code>
        <p className="text-sm text-[var(--text-muted)]">
          Alternativa (menos segura):{" "}
          <code className="text-zinc-300">?api_key=mf_xxx</code>
        </p>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Idempotency-Key</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Todo <code className="text-white">POST /orders</code> exige o header{" "}
          <code className="text-white">Idempotency-Key</code> (UUID). Se a
          conexão cair, reenvie com a <em>mesma</em> chave — a API devolve o
          resultado original sem cobrar de novo. Gere um UUID novo só para
          pedidos realmente novos.
        </p>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Fluxo de automação</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
          <li>
            <code className="text-white">GET /services</code> — escolha o{" "}
            <code className="text-zinc-300">code</code> (ex:{" "}
            <code className="text-white">ig</code>)
          </li>
          <li>
            <code className="text-white">GET /balance</code> — confira saldo em
            BRL
          </li>
          <li>
            <code className="text-white">POST /orders</code> — alugue a caixa;
            guarde <code className="text-white">orderId</code> e{" "}
            <code className="text-white">email</code>
          </li>
          <li>
            Poll a cada 3–5s:{" "}
            <code className="text-white">GET /orders/{"{id}"}</code> ou{" "}
            <code className="text-white">POST /orders/status</code>
          </li>
          <li>
            Quando <code className="text-white">otp.length &gt; 0</code>, use{" "}
            <code className="text-white">otp[otp.length - 1].code</code>
          </li>
          <li>
            Sem código a tempo:{" "}
            <code className="text-white">POST /orders/{"{id}"}/cancel</code>{" "}
            (reembolso 100% antes do 1º código)
          </li>
        </ol>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Envelope JSON</h2>
        <p className="text-sm text-[var(--text-secondary)]">Sucesso:</p>
        <Code>{`{ "success": true, "data": { ... } }`}</Code>
        <p className="text-sm text-[var(--text-secondary)]">Erro:</p>
        <Code>{`{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Saldo insuficiente",
    "retryable": false,
    "retryAfterSec": null
  }
}`}</Code>
      </section>
    </div>
  );
}

function Endpoints({ base }: { base: string }) {
  return (
    <div className="space-y-4">
      <DocBlock
        method="GET"
        path="/api/v1/balance"
        desc="Retorna saldo e reservado em BRL."
        response={`{
  "success": true,
  "data": { "balance": 50.0, "currency": "BRL", "reserved": 0 }
}`}
        example={`curl "${base}/api/v1/balance" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="GET"
        path="/api/v1/services"
        desc="Catálogo com preço BRL, estoque, bloco icloud e offers[]."
        response={`{
  "success": true,
  "data": [
    {
      "code": "ig",
      "name": "Instagram",
      "price": 1.25,
      "stock": 12000,
      "currency": "BRL",
      "icloud": { "price": 1.8, "stock": 800 },
      "offers": [ ... ]
    }
  ]
}`}
        example={`curl "${base}/api/v1/services" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="POST"
        path="/api/v1/orders"
        desc="Aluga caixa(s). Body: service (obrigatório), domain (gmail.com|icloud.com), quantity (1–50). Header Idempotency-Key obrigatório."
        response={`{
  "success": true,
  "data": [
    {
      "orderId": "clx...",
      "service": "ig",
      "domain": "gmail.com",
      "email": "abc@gmail.com",
      "status": "waiting_code",
      "price": 1.25,
      "currency": "BRL",
      "otp": [],
      "codeDeadlineAt": 1730000000,
      "createdAt": 1729998500
    }
  ]
}`}
        example={`curl -X POST "${base}/api/v1/orders" \\\n  -H "Authorization: Bearer mf_xxx" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -H "Content-Type: application/json" \\\n  -d '{"service":"ig","domain":"gmail.com","quantity":1}'`}
      />
      <DocBlock
        method="GET"
        path="/api/v1/orders"
        desc="Lista pedidos locais. Query: status, limit (máx 200), offset. Não sincroniza OTP — use /orders/status."
        example={`curl "${base}/api/v1/orders?status=waiting_code&limit=50" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="POST"
        path="/api/v1/orders/status"
        desc="Status em lote (até 100 IDs). Ideal para bots com muitos pedidos."
        example={`curl -X POST "${base}/api/v1/orders/status" \\\n  -H "Authorization: Bearer mf_xxx" \\\n  -H "Content-Type: application/json" \\\n  -d '{"orderIds":["ORDER_ID_1","ORDER_ID_2"]}'`}
      />
      <DocBlock
        method="GET"
        path="/api/v1/orders/{id}"
        desc="Detalhe + sync OTP. Poll 3–5s. O código mais recente é otp[otp.length - 1]."
        example={`curl "${base}/api/v1/orders/ORDER_ID" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="POST"
        path="/api/v1/orders/{id}/cancel"
        desc="Cancela se waiting_code e sem OTP. Reembolso 100%."
        example={`curl -X POST "${base}/api/v1/orders/ORDER_ID/cancel" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
    </div>
  );
}

function Errors() {
  const rows = [
    ["UNAUTHORIZED", "401", "Chave ausente/inválida", "não"],
    ["VALIDATION_ERROR", "400", "Body/params/header inválidos", "não"],
    ["SERVICE_DISABLED", "400", "Código de serviço inexistente", "não"],
    ["DOMAIN_UNAVAILABLE", "400", "iCloud/Gmail indisponível p/ serviço", "não"],
    ["OUT_OF_STOCK", "409", "Sem estoque", "sim (5s)"],
    ["INSUFFICIENT_BALANCE", "402", "Saldo insuficiente", "não"],
    ["NOT_FOUND", "404", "Pedido não encontrado", "não"],
    ["ORDER_NOT_CANCELLABLE", "400", "Já tem código ou não está waiting", "não"],
    ["NO_MAILS_AVAILABLE", "200*", "Entrega parcial (campo partial)", "sim"],
    ["PROVIDER_ERROR", "502", "Falha upstream", "sim"],
  ];

  return (
    <section className="mf-panel overflow-x-auto p-5">
      <h2 className="mb-4 text-lg font-semibold">Catálogo de erros</h2>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-zinc-800 text-zinc-500">
            <th className="py-2 pr-3 font-medium">code</th>
            <th className="py-2 pr-3 font-medium">HTTP</th>
            <th className="py-2 pr-3 font-medium">Quando</th>
            <th className="py-2 font-medium">retryable</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([code, http, when, retry]) => (
            <tr key={code} className="border-b border-zinc-800/60">
              <td className="py-2.5 pr-3 font-mono text-xs text-zinc-300">
                {code}
              </td>
              <td className="py-2.5 pr-3 text-zinc-400">{http}</td>
              <td className="py-2.5 pr-3 text-[var(--text-secondary)]">{when}</td>
              <td className="py-2.5 text-zinc-400">{retry}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-[var(--text-muted)]">
        * Entrega parcial retorna HTTP 200 com{" "}
        <code className="text-zinc-300">partial</code> ao lado de{" "}
        <code className="text-zinc-300">data</code>. Reabra o restante com um{" "}
        <em>novo</em> Idempotency-Key.
      </p>
      <h3 className="mt-6 mb-2 font-semibold">status do pedido</h3>
      <ul className="space-y-1 text-sm text-[var(--text-secondary)]">
        <li>
          <code className="text-white">waiting_code</code> — aguardando 1º OTP
        </li>
        <li>
          <code className="text-white">completed</code> — código(s) recebidos
        </li>
        <li>
          <code className="text-white">cancelled</code> — cancelado / reembolsado
        </li>
        <li>
          <code className="text-white">expired</code> — prazo esgotado
        </li>
      </ul>
    </section>
  );
}

function Examples({ base }: { base: string }) {
  return (
    <div className="space-y-4">
      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Node.js / TypeScript</h2>
        <Code>{`const BASE = "${base}/api/v1";
const KEY = process.env.MAILFLOW_API_KEY;

const headers = {
  Authorization: \`Bearer \${KEY}\`,
  "Content-Type": "application/json",
};

async function rentOtp(service = "ig") {
  const created = await fetch(\`\${BASE}/orders\`, {
    method: "POST",
    headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ service, domain: "gmail.com", quantity: 1 }),
  }).then((r) => r.json());

  if (!created.success) throw new Error(created.error.code);
  const { orderId, email } = created.data[0];

  for (;;) {
    await new Promise((r) => setTimeout(r, 4000));
    const res = await fetch(\`\${BASE}/orders/\${orderId}\`, { headers }).then((r) => r.json());
    const order = res.data;
    if (order.otp?.length) {
      return { email, code: order.otp[order.otp.length - 1].code };
    }
    if (order.status !== "waiting_code") {
      throw new Error(\`pedido \${order.status}\`);
    }
  }
}`}</Code>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Python</h2>
        <Code>{`import os, time, uuid, requests

BASE = "${base}/api/v1"
KEY = os.environ["MAILFLOW_API_KEY"]
H = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}

def rent_otp(service="ig"):
    r = requests.post(
        f"{BASE}/orders",
        headers={**H, "Idempotency-Key": str(uuid.uuid4())},
        json={"service": service, "domain": "gmail.com", "quantity": 1},
        timeout=60,
    ).json()
    if not r.get("success"):
        raise RuntimeError(r["error"]["code"])
    order_id = r["data"][0]["orderId"]
    email = r["data"][0]["email"]
    while True:
        time.sleep(4)
        o = requests.get(f"{BASE}/orders/{order_id}", headers=H, timeout=30).json()["data"]
        if o.get("otp"):
            return email, o["otp"][-1]["code"]
        if o["status"] != "waiting_code":
            raise RuntimeError(o["status"])`}</Code>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Status em lote</h2>
        <Code>{`curl -X POST "${base}/api/v1/orders/status" \\
  -H "Authorization: Bearer mf_xxx" \\
  -H "Content-Type: application/json" \\
  -d '{"orderIds":["id1","id2","id3"]}'`}</Code>
      </section>
    </div>
  );
}

function AiSection({ base }: { base: string }) {
  return (
    <div className="space-y-4">
      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Integração por agentes de IA</h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Aponte o agente para estes artefatos machine-readable — eles descrevem
          a API completa sem precisar scrapear a UI:
        </p>
        <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
          <li>
            OpenAPI 3.1:{" "}
            <a className="text-zinc-300 hover:underline" href="/api/v1/openapi">
              {base}/api/v1/openapi
            </a>
          </li>
          <li>
            llms.txt (resumo + fluxo + snippet):{" "}
            <a className="text-zinc-300 hover:underline" href="/llms.txt">
              {base}/llms.txt
            </a>
          </li>
        </ul>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Prompt pronto para colar</h2>
        <Code>{`Implemente um cliente HTTP para a MailFlow OTP API.

Base: ${base}/api/v1
Auth: Authorization: Bearer <MAILFLOW_API_KEY> (chave começa com mf_)
Spec: ${base}/api/v1/openapi
Resumo: ${base}/llms.txt

Regras:
- Moeda BRL; price é decimal.
- POST /orders exige Idempotency-Key (UUID). Reutilize só em retry.
- Após criar, poll GET /orders/{id} a cada 3–5s até otp.length > 0.
- Código atual = otp[otp.length - 1].code
- Muitos pedidos: POST /orders/status com até 100 orderIds.
- Sem código: POST /orders/{id}/cancel para reembolso 100% (só waiting_code).
- Trate error.retryable / retryAfterSec.
- Envelope: { success, data } ou { success:false, error:{code,message,retryable} }.`}</Code>
      </section>
    </div>
  );
}

function DocBlock({
  method,
  path,
  desc,
  example,
  response,
}: {
  method: string;
  path: string;
  desc: string;
  example: string;
  response?: string;
}) {
  return (
    <section className="mf-panel space-y-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-[#09090b]">
          {method}
        </span>
        <code className="break-all text-sm">{path}</code>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">{desc}</p>
      {response && (
        <>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Response
          </p>
          <Code>{response}</Code>
        </>
      )}
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        Example
      </p>
      <Code>{example}</Code>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl bg-[var(--bg)] p-3 text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
      {children}
    </pre>
  );
}
