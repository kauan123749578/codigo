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
            API pública ZayonFlow — Gmail/iCloud (código por e-mail) e números virtuais (código por SMS)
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
          Copie sua chave em <strong className="text-white">Minha conta</strong>{" "}
          (prefixo <code className="text-zinc-300">mf_</code>). A mesma chave vale
          para Gmail/iCloud e para números. Envie em todo request:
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
          Toda compra (<code className="text-white">POST /orders</code> e{" "}
          <code className="text-white">POST /phone/orders</code>) exige o header{" "}
          <code className="text-white">Idempotency-Key</code> (UUID). Se a
          conexão cair, reenvie com a <em>mesma</em> chave — a API devolve o
          resultado original sem cobrar de novo. Gere um UUID novo só para
          pedidos realmente novos.
        </p>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Fluxo Gmail/iCloud (código por e-mail)</h2>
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
        <h2 className="text-lg font-semibold">Fluxo número virtual (código por SMS)</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
          <li>
            <code className="text-white">GET /phone/services</code> — escolha o serviço (ex:{" "}
            <code className="text-white">wa</code> = WhatsApp)
          </li>
          <li>
            <code className="text-white">GET /phone/services?service=wa</code> — escolha o país (
            <code className="text-zinc-300">country</code>, ex: <code className="text-white">BR</code>) com estoque
          </li>
          <li>
            <code className="text-white">POST /phone/orders</code> com{" "}
            <code className="text-zinc-300">{`{ "service": "wa", "country": "BR" }`}</code> — guarde{" "}
            <code className="text-white">orderId</code>
          </li>
          <li>
            Poll a cada 3–5s: <code className="text-white">GET /phone/orders/{"{id}"}</code> até{" "}
            <code className="text-white">phone</code> aparecer (use no cadastro) e depois até{" "}
            <code className="text-white">code</code> aparecer
          </li>
          <li>
            Outro código no mesmo número: se <code className="text-white">canRequestNextCode</code>,{" "}
            <code className="text-white">POST /phone/orders/{"{id}"}/next</code> (grátis)
          </li>
          <li>
            Desistir antes do SMS: se <code className="text-white">canCancel</code>,{" "}
            <code className="text-white">POST /phone/orders/{"{id}"}/cancel</code> (reembolso 100%)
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

      <h2 className="pt-4 text-xl font-semibold text-white">Números virtuais (SMS)</h2>
      <DocBlock
        method="GET"
        path="/api/v1/phone/services"
        desc="Sem parâmetros: serviços SMS. ?service=wa: países com preço e estoque. ?service=wa&country=BR: opções de provedor."
        response={`{
  "success": true,
  "data": {
    "service": { "code": "wa", "name": "WhatsApp" },
    "countries": [
      { "country": "BR", "name": "Brasil", "callingCode": "55",
        "virtual": false, "price": 2.5, "stock": 340, "currency": "BRL" }
    ]
  }
}`}
        example={`curl "${base}/api/v1/phone/services?service=wa" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="POST"
        path="/api/v1/phone/orders"
        desc="Aluga um número. Body: service e country (obrigatórios), provider (opcional). Header Idempotency-Key obrigatório. phone pode vir null por alguns segundos (status pending)."
        response={`{
  "success": true,
  "data": {
    "orderId": "cm...",
    "service": "wa",
    "serviceName": "WhatsApp",
    "country": { "iso": "BR", "name": "Brasil", "callingCode": "55" },
    "phone": "+5511982147402",
    "status": "waiting",
    "code": null,
    "codes": [],
    "canCancel": true,
    "canRequestNextCode": false,
    "price": 2.5,
    "currency": "BRL",
    "expiresAt": 1730001200,
    "createdAt": 1729999400
  }
}`}
        example={`curl -X POST "${base}/api/v1/phone/orders" \\\n  -H "Authorization: Bearer mf_xxx" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -H "Content-Type: application/json" \\\n  -d '{"service":"wa","country":"BR"}'`}
      />
      <DocBlock
        method="GET"
        path="/api/v1/phone/orders"
        desc="Lista seus números. Query: status, limit (máx 100), offset. Sincroniza os abertos."
        example={`curl "${base}/api/v1/phone/orders?status=waiting" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="GET"
        path="/api/v1/phone/orders/{id}"
        desc="Detalhe + sincroniza o SMS. Poll 3–5s até code != null. codes[] tem todos os códigos."
        example={`curl "${base}/api/v1/phone/orders/ORDER_ID" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="POST"
        path="/api/v1/phone/orders/{id}/next"
        desc="Pede outro SMS no mesmo número (grátis). Só quando canRequestNextCode=true."
        example={`curl -X POST "${base}/api/v1/phone/orders/ORDER_ID/next" \\\n  -H "Authorization: Bearer mf_xxx"`}
      />
      <DocBlock
        method="POST"
        path="/api/v1/phone/orders/{id}/cancel"
        desc="Cancela enquanto nenhum SMS chegou (canCancel=true). Reembolso 100%."
        example={`curl -X POST "${base}/api/v1/phone/orders/ORDER_ID/cancel" \\\n  -H "Authorization: Bearer mf_xxx"`}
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
    ["COUNTRY_UNAVAILABLE", "404", "País indisponível para o serviço SMS", "não"],
    ["PROVIDER_UNAVAILABLE", "409", "Opção de provedor esgotou", "sim (5s)"],
    ["NEXT_CODE_UNAVAILABLE", "409", "Número não aceita outro SMS agora", "não"],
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
      <h3 className="mt-6 mb-2 font-semibold">status do pedido Gmail/iCloud</h3>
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
      <h3 className="mt-6 mb-2 font-semibold">status do número virtual</h3>
      <ul className="space-y-1 text-sm text-[var(--text-secondary)]">
        <li>
          <code className="text-white">pending</code> — buscando número
        </li>
        <li>
          <code className="text-white">waiting</code> — número pronto, aguardando SMS
        </li>
        <li>
          <code className="text-white">received</code> — código chegou (<code className="text-zinc-300">code</code>)
        </li>
        <li>
          <code className="text-white">completed</code> — finalizado
        </li>
        <li>
          <code className="text-white">cancelled</code> / <code className="text-white">expired</code> /{" "}
          <code className="text-white">failed</code> — sem SMS, reembolsado automaticamente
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
const KEY = process.env.ZAYON_API_KEY;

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
KEY = os.environ["ZAYON_API_KEY"]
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
        <h2 className="text-lg font-semibold">Número virtual (SMS) — Node.js</h2>
        <Code>{`async function smsOtp(service = "wa", country = "BR") {
  const created = await fetch(\`\${BASE}/phone/orders\`, {
    method: "POST",
    headers: { ...headers, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ service, country }),
  }).then((r) => r.json());

  if (!created.success) throw new Error(created.error.code);
  const orderId = created.data.orderId;
  let phone = created.data.phone;

  for (;;) {
    await new Promise((r) => setTimeout(r, 4000));
    const res = await fetch(\`\${BASE}/phone/orders/\${orderId}\`, { headers }).then((r) => r.json());
    const o = res.data;
    if (!phone && o.phone) phone = o.phone; // use o número no cadastro agora
    if (o.code) return { phone, code: o.code };
    if (["cancelled", "expired", "failed"].includes(o.status)) {
      throw new Error(\`número \${o.status}\`);
    }
  }
}`}</Code>
      </section>

      <section className="mf-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Número virtual (SMS) — Python</h2>
        <Code>{`def sms_otp(service="wa", country="BR"):
    r = requests.post(
        f"{BASE}/phone/orders",
        headers={**H, "Idempotency-Key": str(uuid.uuid4())},
        json={"service": service, "country": country},
        timeout=60,
    ).json()
    if not r.get("success"):
        raise RuntimeError(r["error"]["code"])
    order_id = r["data"]["orderId"]
    phone = r["data"]["phone"]
    while True:
        time.sleep(4)
        o = requests.get(f"{BASE}/phone/orders/{order_id}", headers=H, timeout=30).json()["data"]
        phone = phone or o["phone"]
        if o["code"]:
            return phone, o["code"]
        if o["status"] in ("cancelled", "expired", "failed"):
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
        <Code>{`Implemente um cliente HTTP para a ZayonFlow API.

Base: ${base}/api/v1
Auth: Authorization: Bearer <ZAYON_API_KEY> (chave começa com mf_)
Spec: ${base}/api/v1/openapi
Resumo: ${base}/llms.txt

Regras gerais:
- Moeda BRL; price é decimal. Timestamps em Unix seconds.
- Toda compra (POST /orders e POST /phone/orders) exige Idempotency-Key (UUID). Reutilize só em retry.
- Poll a cada 3–5s, nunca mais rápido.
- Trate error.retryable / retryAfterSec.
- Envelope: { success, data } ou { success:false, error:{code,message,retryable} }.

Gmail/iCloud (código por e-mail):
- GET /services → service code (ex: ig).
- POST /orders { service, domain: "gmail.com"|"icloud.com", quantity } → data[0].orderId e data[0].email.
- Poll GET /orders/{id} até otp.length > 0. Código = otp[otp.length - 1].code.
- Muitos pedidos: POST /orders/status com até 100 orderIds.
- Sem código: POST /orders/{id}/cancel (reembolso 100%, só waiting_code).

Número virtual (código por SMS):
- GET /phone/services → serviço (ex: wa). GET /phone/services?service=wa → country (ex: BR) com stock.
- POST /phone/orders { service, country } → data.orderId (phone pode vir null no início).
- Poll GET /phone/orders/{id} até phone != null e depois até code != null.
- Outro código no mesmo número: POST /phone/orders/{id}/next se canRequestNextCode.
- Desistir antes do SMS: POST /phone/orders/{id}/cancel se canCancel (reembolso 100%).
- status cancelled/expired/failed = encerrado e reembolsado.`}</Code>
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
