/**
 * Fonte única da documentação da API v1: a página /app/docs e os arquivos
 * /docs/api-v1-*.md ("Copiar para IA") são gerados daqui.
 */

export type DocProductId = "inbox";

export type CodeSample = { curl: string; python: string; node: string };

export type DocStep = {
  title: string;
  method: string;
  path: string;
  summary: string;
  desc: string;
  code: CodeSample;
  response?: string;
};

export type DocParam = { name: string; in: string; type: string; required: boolean; desc: string };

export type DocEndpoint = {
  method: string;
  path: string;
  purpose: string;
  idempotency?: boolean;
  desc: string;
  params?: DocParam[];
  curl: string;
  response?: string;
  errors: string[];
};

export type DocRow = string[];

export type DocProduct = {
  id: DocProductId;
  tab: string;
  title: string;
  slug: string;
  intro: string;
  note?: string;
  stepsTitle: string;
  steps: DocStep[];
  after?: DocRow[];
  statuses: DocRow[];
  faq: { q: string; a: string }[];
  objectTitle: string;
  objectIntro: string;
  objectFields: DocRow[];
  errors: DocRow[];
  rules: string[];
  endpoints: DocEndpoint[];
};

export const REVISION = "2026-12-19";

const KEY = "mf_xxx...";

export function apiBase(origin: string) {
  return `${origin.replace(/\/$/, "")}/api/v1`;
}

export const sharedErrors: DocRow[] = [
  ["UNAUTHORIZED", "401", "false; null", "Chave de API ausente ou inválida."],
  ["VALIDATION_ERROR", "400", "false; null", "Parâmetros, body ou header inválidos (ex: falta o Idempotency-Key). `details` traz os campos."],
  ["INSUFFICIENT_BALANCE", "402", "false; null", "Saldo menor que o preço — nada cobrado, nenhum pedido criado."],
  ["NOT_FOUND", "404", "false; null", "Pedido não existe na sua conta."],
  ["PROVIDER_ERROR", "502 / 500", "true; 5", "Erro temporário no fornecedor — se houve cobrança, JÁ foi reembolsada. Tente de novo em alguns segundos."],
];

function inboxProduct(origin: string): DocProduct {
  const API = apiBase(origin);
  const orderJson = `{
  "orderId": "cm4k2x9q10001abcd",
  "service": "ig",
  "serviceName": "Instagram",
  "domain": "gmail.com",
  "email": "maria.silva8812@gmail.com",
  "status": "waiting_code",
  "price": 2,
  "currency": "BRL",
  "otp": [],
  "warehouse": 99,
  "codeDeadlineAt": 1797640500,
  "rentExpiresAt": 1797725400,
  "createdAt": 1797639000
}`;
  return {
    id: "inbox",
    tab: "Alugar caixa",
    title: "Alugar caixa (Gmail / iCloud)",
    slug: "gmail",
    intro:
      "Alugue uma caixa de e-mail Gmail ou iCloud para receber o código (OTP) de cadastro de um serviço (Instagram, TikTok, Facebook...). Você é cobrado UMA vez ao alugar; se nenhum código chegar você cancela e recebe 100 % de volta. Chegou código => sem reembolso.",
    note:
      "Use sempre o `code` que vem de `GET /api/v1/services` (ex: `ig`, `tt`, `fb`). Para iCloud envie `domain: \"icloud.com\"` — só funciona nos serviços em que `icloud` não é `null`.",
    stepsTitle: "Alugar uma caixa em 4 passos",
    steps: [
      {
        title: "Escolha o serviço",
        method: "GET",
        path: "/api/v1/services",
        summary: "Pegue o code do serviço + preço e estoque",
        desc: "Lista os serviços à venda. Cada um tem `code` (usado em todas as chamadas seguintes), `price` / `stock` do Gmail e o bloco `icloud` (`null` = sem iCloud para esse serviço).",
        code: {
          curl: `curl "${API}/services" \\\n  -H "Authorization: Bearer ${KEY}"`,
          python: `import requests\n\nAPI = "${API}"\nH = {"Authorization": "Bearer ${KEY}"}\n\nservices = requests.get(f"{API}/services", headers=H, timeout=30).json()["data"]\nfor s in services:\n    print(s["code"], s["name"], s["price"], "BRL", "estoque", s["stock"])`,
          node: `const API = "${API}";\nconst H = { Authorization: "Bearer ${KEY}" };\n\nconst { data: services } = await fetch(\`\${API}/services\`, { headers: H }).then((r) => r.json());\nfor (const s of services) console.log(s.code, s.name, s.price, "BRL", "estoque", s.stock);`,
        },
        response: `{
  "success": true,
  "data": [
    {
      "code": "ig",
      "name": "Instagram",
      "price": 2,
      "stock": 12000,
      "currency": "BRL",
      "icloud": { "price": 2, "stock": 800 },
      "offers": [{ "warehouse": 99, "domain": "gmail.com", "price": 2, "stock": 12000, "isDefault": true }]
    }
  ]
}`,
      },
      {
        title: "Alugue",
        method: "POST",
        path: "/api/v1/orders",
        summary: "Cobrado uma vez, você recebe o e-mail",
        desc: "Envie `{service, domain?, quantity?}` + o header `Idempotency-Key` (obrigatório; conexão caiu => reenvie com a MESMA chave). `data` é SEMPRE uma lista de pedidos (um por caixa). Use o `email` de cada pedido no cadastro do serviço.",
        code: {
          curl: `curl -X POST "${API}/orders" \\\n  -H "Authorization: Bearer ${KEY}" \\\n  -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -d '{"service":"ig","domain":"gmail.com","quantity":1}'`,
          python: `import uuid\n\nr = requests.post(\n    f"{API}/orders",\n    json={"service": "ig", "domain": "gmail.com", "quantity": 1},\n    headers={**H, "Idempotency-Key": str(uuid.uuid4())},  # reenvie a MESMA chave após timeout\n    timeout=60,\n).json()\nif not r["success"]:\n    raise SystemExit(r["error"]["code"])  # ex: OUT_OF_STOCK / INSUFFICIENT_BALANCE - nada cobrado\norder = r["data"][0]\nprint(order["orderId"], order["email"])  # use esse e-mail no cadastro`,
          node: `const r = await fetch(\`\${API}/orders\`, {\n  method: "POST",\n  headers: { ...H, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },\n  body: JSON.stringify({ service: "ig", domain: "gmail.com", quantity: 1 }),\n}).then((r) => r.json());\nif (!r.success) throw new Error(r.error.code); // nada cobrado\nconst order = r.data[0];\nconsole.log(order.orderId, order.email); // use esse e-mail no cadastro`,
        },
        response: `{\n  "success": true,\n  "data": [\n${orderJson.replace(/^/gm, "    ")}\n  ]\n}`,
      },
      {
        title: "Leia o código",
        method: "GET",
        path: "/api/v1/orders/{id}",
        summary: "Consulte a cada 4 s até o código chegar",
        desc: "Consulte o pedido a cada 4 segundos (mais rápido não traz o código antes). Código chegou => `otp` tem itens e `status` vira `completed`; o mais recente é o ÚLTIMO de `otp`. Muitos pedidos => `POST /api/v1/orders/status` (até 100 por chamada).",
        code: {
          curl: `curl "${API}/orders/cm4k2x9q10001abcd" \\\n  -H "Authorization: Bearer ${KEY}"`,
          python: `import time\n\nwhile True:\n    time.sleep(4)\n    o = requests.get(f"{API}/orders/{order['orderId']}", headers=H, timeout=30).json()["data"]\n    if o["otp"]:\n        print("código:", o["otp"][-1]["code"])\n        break\n    if o["status"] != "waiting_code":  # cancelled / expired => reembolsado\n        print(o["status"])\n        break`,
          node: `for (;;) {\n  await new Promise((r) => setTimeout(r, 4000));\n  const { data: o } = await fetch(\`\${API}/orders/\${order.orderId}\`, { headers: H }).then((r) => r.json());\n  if (o.otp.length) {\n    console.log("código:", o.otp[o.otp.length - 1].code);\n    break;\n  }\n  if (o.status !== "waiting_code") break; // cancelled / expired => reembolsado\n}`,
        },
        response: `{\n  "success": true,\n  "data": ${orderJson
          .replace('"status": "waiting_code"', '"status": "completed"')
          .replace('"otp": []', '"otp": [{ "code": "482913", "receivedAt": 1797639120 }]')
          .replace(/\n/g, "\n  ")}\n}`,
      },
      {
        title: "Sem código? Cancele",
        method: "POST",
        path: "/api/v1/orders/{id}/cancel",
        summary: "Antes do 1º código — reembolso 100 %",
        desc: "Não precisa mais ou o código não veio => cancele enquanto `status` = `waiting_code` e `otp` vazio. O valor volta 100 % para o saldo na hora.",
        code: {
          curl: `curl -X POST "${API}/orders/cm4k2x9q10001abcd/cancel" \\\n  -H "Authorization: Bearer ${KEY}"`,
          python: `r = requests.post(f"{API}/orders/{order['orderId']}/cancel", headers=H, timeout=30).json()\nprint(r["success"], r.get("data") or r["error"]["code"])`,
          node: `const c = await fetch(\`\${API}/orders/\${order.orderId}/cancel\`, { method: "POST", headers: H }).then((r) => r.json());\nconsole.log(c.success, c.data ?? c.error.code);`,
        },
      },
    ],
    statuses: [
      ["Aguardando código", "`waiting_code`", "Caixa pronta (`email`) — use no cadastro e consulte a cada 4 s. Pode cancelar => reembolso 100 %."],
      ["Código recebido", "`completed`", "Leia o último item de `otp`. Sem reembolso."],
      ["Cancelado — reembolsado", "`cancelled`", "Você cancelou antes de qualquer código — 100 % devolvido."],
      ["Expirado", "`expired`", "Passou de `codeDeadlineAt` sem código."],
    ],
    faq: [
      { q: "O código não chegou — e agora?", a: "Chame `POST /api/v1/orders/{id}/cancel` enquanto o status for `waiting_code` => 100 % de volta na hora." },
      { q: "Quando sou reembolsado?", a: "Todo pedido cancelado sem código volta 100 % para o saldo, uma única vez. Chegou código => sem reembolso." },
      { q: "Pedi várias caixas e veio menos?", a: "Entrega parcial: HTTP 200 com o campo `partial` ao lado de `data` (`requested`, `delivered`, `missing`). As que faltaram JÁ foram reembolsadas. Para tentar o resto, use um Idempotency-Key NOVO." },
      { q: "Tenho muitos pedidos abertos — como consulto?", a: "Não consulte um por um: `POST /api/v1/orders/status` com `{\"orderIds\": [...]}` (até 100) devolve todos atualizados numa chamada, a cada 4 s." },
      { q: "Quero iCloud em vez de Gmail", a: "Envie `\"domain\": \"icloud.com\"`. Se o serviço não tiver iCloud (`icloud: null` em /services) você recebe `DOMAIN_UNAVAILABLE`." },
    ],
    objectTitle: "Objeto pedido (caixa)",
    objectIntro: "Devolvido por `POST /api/v1/orders` (em lista), `GET /api/v1/orders/{id}`, `POST /api/v1/orders/status` e pela listagem.",
    objectFields: [
      ["`orderId`", "string", "ID do pedido — `GET /api/v1/orders/{id}`"],
      ["`service; serviceName`", "string", "Código do serviço; nome"],
      ["`domain`", "string", "`gmail.com` | `icloud.com`"],
      ["`email`", "string", "E-mail alugado — use no cadastro"],
      ["`status`", "string", "`waiting_code` (aberto) -> `completed` | `cancelled` | `expired`"],
      ["`otp`", "{code, receivedAt}[]", "Códigos recebidos, do mais antigo ao mais novo — use o ÚLTIMO"],
      ["`price; currency`", "number; string", "Valor cobrado em reais (BRL)"],
      ["`warehouse`", "number", "Estoque de origem da caixa (informativo)"],
      ["`codeDeadlineAt; rentExpiresAt; createdAt`", "number \\| null", "Unix seconds: prazo para o código; fim do aluguel; criação"],
    ],
    errors: [
      ["SERVICE_DISABLED", "400", "false; null", "Código de serviço inexistente ou desativado."],
      ["DOMAIN_UNAVAILABLE", "400", "false; null", "Gmail/iCloud indisponível para esse serviço."],
      ["OUT_OF_STOCK", "409", "true; 5", "Sem estoque agora — nada cobrado. Tente de novo em 5 s."],
      ["ORDER_NOT_CANCELLABLE", "400", "false; null", "Já chegou código ou o pedido não está em `waiting_code`."],
      ["NO_MAILS_AVAILABLE", "200 (partial)", "true; 5", "Vem em `partial.reason` quando o estoque acabou no meio de um aluguel com `quantity` > 1."],
    ],
    rules: [
      "**Idempotency-Key é OBRIGATÓRIO** em `POST /api/v1/orders` (sem ele => 400). Timeout / erro de rede => reenvie com a MESMA chave: você recebe os mesmos pedidos de volta, nunca uma segunda cobrança. Pedido novo => chave nova.",
      "`quantity` de 1 a 50 por chamada. Saldo insuficiente para quantity × preço => a chamada inteira é recusada, nada cobrado.",
      "Consulte no máximo a cada 3–4 s. Muitos pedidos => `POST /api/v1/orders/status` (até 100 IDs).",
      "O código mais recente é sempre o último item de `otp`.",
    ],
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/services",
        purpose: "Catálogo: code, preço e estoque (Gmail e iCloud)",
        desc: "Serviços à venda com preço em BRL e estoque. `icloud: null` = sem iCloud para o serviço. `offers[]` = estoques de origem (informativo).",
        curl: `curl "${API}/services" \\\n  -H "Authorization: Bearer ${KEY}"`,
        errors: ["UNAUTHORIZED"],
      },
      {
        method: "POST",
        path: "/api/v1/orders",
        purpose: "Aluga uma ou várias caixas — cobrado uma vez cada",
        idempotency: true,
        desc: "Aluga caixas: `{service, domain?, quantity?}`. `data` é sempre uma LISTA de pedidos. Estoque acabou no meio => entrega parcial (`partial`), o que faltou já é reembolsado.",
        params: [
          { name: "service", in: "body", type: "string", required: true, desc: "Código do serviço (`GET /api/v1/services`)" },
          { name: "domain", in: "body", type: "string", required: false, desc: "`gmail.com` (padrão) | `icloud.com`" },
          { name: "quantity", in: "body", type: "number", required: false, desc: "Quantas caixas (1–50, padrão 1)" },
          { name: "Idempotency-Key", in: "header", type: "string", required: true, desc: "UUID novo por aluguel; reutilize só para repetir após timeout" },
        ],
        curl: `curl -X POST "${API}/orders" \\\n  -H "Authorization: Bearer ${KEY}" \\\n  -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -d '{"service":"ig","domain":"gmail.com","quantity":1}'`,
        errors: ["UNAUTHORIZED", "VALIDATION_ERROR", "SERVICE_DISABLED", "DOMAIN_UNAVAILABLE", "OUT_OF_STOCK", "INSUFFICIENT_BALANCE", "PROVIDER_ERROR"],
      },
      {
        method: "GET",
        path: "/api/v1/orders/{id}",
        purpose: "Um pedido — lê o código (consulte a cada 4 s)",
        desc: "Busca o pedido e sincroniza o código com o fornecedor. Código = último item de `otp`.",
        params: [{ name: "id", in: "path", type: "string", required: true, desc: "`orderId`" }],
        curl: `curl "${API}/orders/cm4k2x9q10001abcd" \\\n  -H "Authorization: Bearer ${KEY}"`,
        errors: ["UNAUTHORIZED", "NOT_FOUND"],
      },
      {
        method: "POST",
        path: "/api/v1/orders/status",
        purpose: "Status de até 100 pedidos numa chamada",
        desc: "Envie `{\"orderIds\": [...]}` (1–100). Devolve os pedidos atualizados na mesma ordem; IDs que não são seus são omitidos.",
        params: [{ name: "orderIds", in: "body", type: "string[]", required: true, desc: "1 a 100 `orderId`" }],
        curl: `curl -X POST "${API}/orders/status" \\\n  -H "Authorization: Bearer ${KEY}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"orderIds":["ID_1","ID_2"]}'`,
        errors: ["UNAUTHORIZED", "VALIDATION_ERROR"],
      },
      {
        method: "GET",
        path: "/api/v1/orders",
        purpose: "Seus pedidos, mais novos primeiro",
        desc: "Lista local (não sincroniza o código — para isso use `/orders/{id}` ou `/orders/status`). Resposta: `{items, total, limit, offset, nextOffset}`.",
        params: [
          { name: "status", in: "query", type: "string", required: false, desc: "`waiting_code` | `completed` | `cancelled` | `expired`" },
          { name: "limit; offset", in: "query", type: "number", required: false, desc: "Página (limit até 200, padrão 50)" },
        ],
        curl: `curl "${API}/orders?status=waiting_code&limit=50" \\\n  -H "Authorization: Bearer ${KEY}"`,
        errors: ["UNAUTHORIZED", "VALIDATION_ERROR"],
      },
      {
        method: "POST",
        path: "/api/v1/orders/{id}/cancel",
        purpose: "Cancela antes do 1º código — reembolso 100 %",
        desc: "Só com `status` = `waiting_code` e `otp` vazio. Código chegou => `ORDER_NOT_CANCELLABLE`.",
        params: [{ name: "id", in: "path", type: "string", required: true, desc: "`orderId`" }],
        curl: `curl -X POST "${API}/orders/cm4k2x9q10001abcd/cancel" \\\n  -H "Authorization: Bearer ${KEY}"`,
        errors: ["UNAUTHORIZED", "NOT_FOUND", "ORDER_NOT_CANCELLABLE"],
      },
    ],
  };
}

export function getDocProducts(origin: string): DocProduct[] {
  return [inboxProduct(origin)];
}

export function balanceEndpoint(origin: string): DocEndpoint {
  return {
    method: "GET",
    path: "/api/v1/balance",
    purpose: "Saldo da conta (BRL)",
    desc: "Saldo disponível e reservado (em reais) da chave usada. O mesmo saldo vale para todos os produtos.",
    curl: `curl "${apiBase(origin)}/balance" \\\n  -H "Authorization: Bearer ${KEY}"`,
    response: `{ "success": true, "data": { "balance": 50, "currency": "BRL", "reserved": 0 } }`,
    errors: ["UNAUTHORIZED"],
  };
}

function table(head: string[], rows: DocRow[]) {
  return [
    `| ${head.join(" | ")} |`,
    `|${head.map(() => "---").join("|")}|`,
    ...rows.map((r) => `| ${r.join(" | ")} |`),
  ].join("\n");
}

function fence(lang: string, body: string) {
  return "```" + lang + "\n" + body + "\n```";
}

function quickStart(origin: string) {
  const API = apiBase(origin);
  return [
    "## Início rápido para agentes",
    "",
    `- Base URL: \`${API}\` — os caminhos abaixo já incluem \`/api/v1\` (\`GET /api/v1/balance\` = \`GET ${API}/balance\`).`,
    `- Auth: header \`Authorization: Bearer <API_KEY>\` (ou query \`?api_key=<API_KEY>\`). As chaves começam com \`mf_\`; o dono da conta copia a dele em ${origin}/app/conta. Use só no servidor.`,
    '- Toda resposta é JSON: sucesso `{"success": true, "data": ...}`, erro `{"success": false, "error": {"code": "...", "message": "...", "retryable": false, "retryAfterSec": null}}`. Decida pelo `error.code` (estável); `error.retryable` = true => espere `error.retryAfterSec` segundos e repita a mesma chamada.',
    "- Dinheiro em reais (BRL, decimal: `2.5` = R$ 2,50); horários em Unix seconds.",
    "- A mesma chave e o mesmo saldo valem para todos os produtos (`GET /api/v1/balance`).",
  ].join("\n");
}

function endpointMd(e: DocEndpoint) {
  const out = [`### ${e.method} ${e.path}`, "", e.desc, ""];
  if (e.params?.length) {
    out.push(
      "**Parâmetros**",
      "",
      table(
        ["Nome", "Em", "Tipo", "Obrigatório", "Descrição"],
        e.params.map((p) => [`\`${p.name}\``, p.in, p.type, p.required ? "sim" : "não", p.desc])
      ),
      ""
    );
  }
  out.push("**Exemplo**", "", fence("bash", e.curl), "");
  if (e.response) out.push("**Resposta 200**", "", fence("json", e.response), "");
  out.push(`**Erros:** ${e.errors.map((c) => `\`${c}\``).join(", ")}`, "");
  return out.join("\n");
}

function productBody(p: DocProduct) {
  const out: string[] = [`## ${p.title}`, "", p.intro, ""];
  if (p.note) out.push(`> ${p.note}`, "");
  out.push(`### ${p.stepsTitle}`, "");
  p.steps.forEach((s, i) => out.push(`${i + 1}. **${s.title}** - \`${s.method} ${s.path}\`: ${s.summary}`));
  out.push("");
  p.steps.forEach((s, i) => {
    out.push(
      `#### Passo ${i + 1}: ${s.title} - \`${s.method} ${s.path}\``,
      "",
      s.desc,
      "",
      fence("bash", s.code.curl),
      "",
      fence("python", s.code.python),
      "",
      fence("javascript", s.code.node),
      ""
    );
    if (s.response) out.push("**Resposta 200**", "", fence("json", s.response), "");
  });
  if (p.after?.length) {
    out.push(`**Depois do passo ${p.steps.length}**`, "", ...p.after.map(([a, b]) => `- ${a}: ${b}`), "");
  }
  out.push("### Status do pedido em palavras simples", "", table(["Status", "valor de status", "Significado / o que fazer"], p.statuses), "");
  out.push("### Perguntas comuns", "", ...p.faq.map((f) => `- **${f.q}** ${f.a}`), "");
  out.push(`### ${p.objectTitle}`, "", p.objectIntro, "", table(["Campo", "Tipo", "Significado"], p.objectFields), "");
  out.push("### Códigos de erro deste produto", "", table(["Código", "HTTP", "retryable; retryAfterSec", "Significado"], p.errors), "");
  out.push("### Regras", "", ...p.rules.map((r) => `- ${r}`), "");
  p.endpoints.forEach((e) => out.push(endpointMd(e)));
  return out.join("\n");
}

function errorsSection() {
  return [
    "## Códigos de erro",
    "",
    'Todo erro tem o mesmo formato: `{"success":false,"error":{"code":"...","message":"...","retryable":false,"retryAfterSec":null}}`',
    "",
    "`retryable` = true => a MESMA chamada pode dar certo depois: espere `retryAfterSec` segundos e envie de novo. `retryable` = false => repetir não ajuda até corrigir a causa (saldo, parâmetros, chave...).",
    "",
    table(["Código", "HTTP", "retryable; retryAfterSec", "Significado"], sharedErrors),
    "",
    "## Regras gerais",
    "",
    "- **Segurança**: nunca coloque a chave de API em código de navegador/app ou em repositório público; gerar uma chave nova em Minha conta revoga a antiga na hora.",
    "- **Idempotency-Key**: toda compra exige; repetir com a mesma chave devolve o mesmo resultado sem cobrar de novo.",
    "- **Polling**: não consulte mais rápido que o recomendado (4–5 s) — não traz o código antes.",
  ].join("\n");
}

export function productMarkdown(p: DocProduct, origin: string) {
  const all = getDocProducts(origin);
  const summary = table(
    ["Método", "Caminho", "Para quê", "Idempotency-Key"],
    [balanceEndpoint(origin), ...p.endpoints].map((e) => [e.method, `\`${e.path}\``, e.purpose, e.idempotency ? "obrigatório" : "-"])
  );
  return [
    `# ZayonOTP API v1 - ${p.title}: referência para agentes de IA`,
    "",
    `> UMA parte da API ZayonOTP: ${p.title.toLowerCase()}. Este arquivo sozinho basta para integrar: base URL, auth, formato de resposta e erro, o endpoint de saldo compartilhado, todos os endpoints desta parte com exemplos e os códigos de erro.`,
    `> Revisão ${REVISION}. Gerado da mesma fonte que a página ${origin}/app/docs?tab=${p.id}.`,
    `> Este arquivo: ${origin}/docs/api-v1-${p.slug}.md. Todos os produtos num arquivo: ${origin}/docs/api-v1.md. Outros: ${all
      .filter((o) => o.id !== p.id)
      .map((o) => `${origin}/docs/api-v1-${o.slug}.md`)
      .join(", ")}.`,
    "",
    quickStart(origin),
    "",
    "## Resumo dos endpoints",
    "",
    summary,
    "",
    "## Endpoint compartilhado",
    "",
    endpointMd(balanceEndpoint(origin)),
    productBody(p),
    errorsSection(),
    "",
  ].join("\n");
}

export function allProductsMarkdown(origin: string) {
  const products = getDocProducts(origin);
  const summary = table(
    ["Método", "Caminho", "Para quê", "Idempotency-Key"],
    [balanceEndpoint(origin), ...products.flatMap((p) => p.endpoints)].map((e) => [
      e.method,
      `\`${e.path}\``,
      e.purpose,
      e.idempotency ? "obrigatório" : "-",
    ])
  );
  return [
    "# ZayonOTP API v1 - referência para agentes de IA",
    "",
    `> Todos os produtos da API ZayonOTP: ${products.map((p) => p.title).join(" e ")}. Revisão ${REVISION}. Página: ${origin}/app/docs.`,
    "",
    quickStart(origin),
    "",
    "## Resumo dos endpoints",
    "",
    summary,
    "",
    "## Endpoint compartilhado",
    "",
    endpointMd(balanceEndpoint(origin)),
    ...products.map(productBody),
    errorsSection(),
    "",
  ].join("\n");
}
