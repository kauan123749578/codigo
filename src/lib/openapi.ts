export function getOpenApiSpec(baseUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "ZayonFlow Public API",
      version: "1.1.0",
      description:
        "API pública ZayonFlow para (1) alugar caixas Gmail/iCloud e receber códigos OTP por e-mail e (2) alugar números virtuais e receber códigos por SMS (WhatsApp, Telegram, Instagram etc.). Preços em BRL. Ideal para automações, bots e agentes de IA.",
      contact: { name: "ZayonOTP", email: "suporte@mailflow.app" },
    },
    servers: [{ url: `${baseUrl}/api/v1`, description: "API v1" }],
    security: [{ bearerAuth: [] }, { apiKeyQuery: [] }],
    tags: [
      { name: "Account", description: "Saldo e conta" },
      { name: "Catalog", description: "Serviços e preços" },
      { name: "Orders", description: "Gmail/iCloud: aluguel de caixas e OTP por e-mail" },
      { name: "Phone", description: "Números virtuais: aluguel e OTP por SMS" },
    ],
    paths: {
      "/balance": {
        get: {
          tags: ["Account"],
          summary: "Consultar saldo",
          operationId: "getBalance",
          responses: {
            "200": {
              description: "Saldo em BRL",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BalanceResponse" },
                  example: {
                    success: true,
                    data: { balance: 50.0, currency: "BRL", reserved: 0 },
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
          },
        },
      },
      "/services": {
        get: {
          tags: ["Catalog"],
          summary: "Listar serviços",
          operationId: "listServices",
          responses: {
            "200": {
              description: "Catálogo com preços BRL e estoque",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ServicesResponse" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
          },
        },
      },
      "/orders": {
        get: {
          tags: ["Orders"],
          summary: "Listar pedidos",
          operationId: "listOrders",
          description:
            "Lista pedidos do armazenamento local (não sincroniza OTP). Use POST /orders/status para polling em lote.",
          parameters: [
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["waiting_code", "completed", "cancelled", "expired"],
              },
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 200, default: 50 },
            },
            {
              name: "offset",
              in: "query",
              schema: { type: "integer", minimum: 0, default: 0 },
            },
          ],
          responses: {
            "200": {
              description: "Página de pedidos",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OrderListResponse" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
          },
        },
        post: {
          tags: ["Orders"],
          summary: "Alugar caixa(s)",
          operationId: "createOrders",
          description:
            "Cobra o saldo imediatamente e retorna email(s) aguardando OTP. Sempre envie Idempotency-Key.",
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              schema: { type: "string", format: "uuid" },
              description:
                "UUID único por pedido novo. Reutilize apenas em retry da mesma tentativa.",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateOrderRequest" },
                example: {
                  service: "ig",
                  domain: "gmail.com",
                  quantity: 1,
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Pedidos criados (pode ser parcial)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CreateOrderResponse" },
                },
              },
            },
            "400": { $ref: "#/components/responses/Error" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "402": { $ref: "#/components/responses/Error" },
            "409": { $ref: "#/components/responses/Error" },
            "502": { $ref: "#/components/responses/Error" },
          },
        },
      },
      "/orders/status": {
        post: {
          tags: ["Orders"],
          summary: "Status em lote",
          operationId: "batchOrderStatus",
          description:
            "Sincroniza e retorna até 100 pedidos. Preferível a N× GET /orders/{id}.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["orderIds"],
                  properties: {
                    orderIds: {
                      type: "array",
                      items: { type: "string" },
                      minItems: 1,
                      maxItems: 100,
                    },
                  },
                },
                example: { orderIds: ["clx...", "cly..."] },
              },
            },
          },
          responses: {
            "200": {
              description: "Pedidos atualizados",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OrdersArrayResponse" },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
          },
        },
      },
      "/orders/{orderId}": {
        get: {
          tags: ["Orders"],
          summary: "Consultar pedido",
          operationId: "getOrder",
          description:
            "Sincroniza OTP com o fornecedor. Faça poll a cada 3–5s até otp.length > 0 ou status completed.",
          parameters: [
            {
              name: "orderId",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Pedido",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OrderResponse" },
                },
              },
            },
            "404": { $ref: "#/components/responses/Error" },
          },
        },
      },
      "/orders/{orderId}/cancel": {
        post: {
          tags: ["Orders"],
          summary: "Cancelar e reembolsar",
          operationId: "cancelOrder",
          description:
            "Só funciona se status=waiting_code e ainda não chegou código. Reembolso 100%.",
          parameters: [
            {
              name: "orderId",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Cancelado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CancelResponse" },
                },
              },
            },
            "400": { $ref: "#/components/responses/Error" },
            "404": { $ref: "#/components/responses/Error" },
          },
        },
      },
      "/phone/services": {
        get: {
          tags: ["Phone"],
          summary: "Serviços, países e opções de número",
          operationId: "listPhoneServices",
          description:
            "Sem parâmetros: lista serviços SMS (code, name, fromPrice). Com ?service=wa: países (country ISO, price, stock). Com ?service=wa&country=BR: opções de provedor (provider, price, stock).",
          parameters: [
            { name: "service", in: "query", schema: { type: "string", example: "wa" } },
            { name: "country", in: "query", schema: { type: "string", example: "BR" } },
            { name: "q", in: "query", schema: { type: "string" }, description: "Busca por nome do serviço" },
          ],
          responses: {
            "200": { description: "Lista conforme os parâmetros" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "502": { $ref: "#/components/responses/Error" },
          },
        },
      },
      "/phone/orders": {
        get: {
          tags: ["Phone"],
          summary: "Listar números alugados",
          operationId: "listPhoneOrders",
          parameters: [
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["pending", "waiting", "received", "completed", "cancelled", "expired", "failed"],
              },
            },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
            { name: "offset", in: "query", schema: { type: "integer", minimum: 0, default: 0 } },
          ],
          responses: {
            "200": { description: "Página de números" },
            "401": { $ref: "#/components/responses/Unauthorized" },
          },
        },
        post: {
          tags: ["Phone"],
          summary: "Alugar número virtual",
          operationId: "createPhoneOrder",
          description:
            "Cobra o saldo e retorna o pedido. O número pode vir null com status=pending por alguns segundos; consulte GET /phone/orders/{orderId} até phone e depois code aparecerem.",
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              required: true,
              schema: { type: "string", format: "uuid" },
              description: "UUID único por compra. Reutilize só em retry da mesma tentativa.",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreatePhoneOrderRequest" },
                example: { service: "wa", country: "BR" },
              },
            },
          },
          responses: {
            "200": {
              description: "Número alugado",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/PhoneOrderResponse" } },
              },
            },
            "400": { $ref: "#/components/responses/Error" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "402": { $ref: "#/components/responses/Error" },
            "404": { $ref: "#/components/responses/Error" },
            "409": { $ref: "#/components/responses/Error" },
            "502": { $ref: "#/components/responses/Error" },
          },
        },
      },
      "/phone/orders/{orderId}": {
        get: {
          tags: ["Phone"],
          summary: "Consultar número e código SMS",
          operationId: "getPhoneOrder",
          description: "Sincroniza com o fornecedor. Faça poll a cada 3–5s até code != null.",
          parameters: [{ name: "orderId", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": {
              description: "Número",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/PhoneOrderResponse" } },
              },
            },
            "404": { $ref: "#/components/responses/Error" },
          },
        },
      },
      "/phone/orders/{orderId}/cancel": {
        post: {
          tags: ["Phone"],
          summary: "Cancelar número e reembolsar",
          operationId: "cancelPhoneOrder",
          description: "Só enquanto nenhum SMS chegou (canCancel=true). Reembolso 100%. scheduled=true quando o fornecedor conclui o cancelamento em seguida.",
          parameters: [{ name: "orderId", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "Cancelado ou agendado" },
            "404": { $ref: "#/components/responses/Error" },
            "409": { $ref: "#/components/responses/Error" },
          },
        },
      },
      "/phone/orders/{orderId}/next": {
        post: {
          tags: ["Phone"],
          summary: "Pedir outro SMS no mesmo número",
          operationId: "nextPhoneCode",
          description: "Grátis. Só quando canRequestNextCode=true (status=received). Depois faça poll até code mudar.",
          parameters: [{ name: "orderId", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "Pedido atualizado" },
            "404": { $ref: "#/components/responses/Error" },
            "409": { $ref: "#/components/responses/Error" },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Authorization: Bearer mf_xxx",
        },
        apiKeyQuery: {
          type: "apiKey",
          in: "query",
          name: "api_key",
          description: "Alternativa: ?api_key=mf_xxx",
        },
      },
      schemas: {
        Order: {
          type: "object",
          properties: {
            orderId: { type: "string" },
            service: { type: "string", example: "ig" },
            serviceName: { type: "string", example: "Instagram" },
            domain: { type: "string", enum: ["gmail.com", "icloud.com"] },
            email: { type: "string", nullable: true },
            status: {
              type: "string",
              enum: ["waiting_code", "completed", "cancelled", "expired"],
            },
            price: { type: "number", description: "Preço em BRL" },
            currency: { type: "string", enum: ["BRL"] },
            otp: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  code: { type: "string" },
                  receivedAt: { type: "integer", description: "Unix seconds" },
                },
              },
              description: "Códigos em ordem de chegada; o mais recente é o último",
            },
            warehouse: { type: "integer", nullable: true },
            codeDeadlineAt: {
              type: "integer",
              nullable: true,
              description: "Unix — prazo do 1º código",
            },
            rentExpiresAt: { type: "integer", nullable: true },
            createdAt: { type: "integer" },
          },
        },
        CreateOrderRequest: {
          type: "object",
          required: ["service"],
          properties: {
            service: { type: "string", example: "ig" },
            domain: {
              type: "string",
              enum: ["gmail.com", "icloud.com"],
              default: "gmail.com",
            },
            quantity: {
              type: "integer",
              minimum: 1,
              maximum: 50,
              default: 1,
            },
          },
        },
        PhoneOrder: {
          type: "object",
          properties: {
            orderId: { type: "string" },
            service: { type: "string", nullable: true, example: "wa" },
            serviceName: { type: "string", nullable: true, example: "WhatsApp" },
            country: {
              type: "object",
              properties: {
                iso: { type: "string", nullable: true, example: "BR" },
                name: { type: "string", nullable: true },
                callingCode: { type: "string", nullable: true, example: "55" },
              },
            },
            phone: { type: "string", nullable: true, example: "+5511982147402" },
            status: {
              type: "string",
              enum: ["pending", "waiting", "received", "completed", "cancelled", "expired", "failed"],
            },
            code: { type: "string", nullable: true, description: "Último código SMS recebido" },
            codes: { type: "array", items: { type: "string" }, description: "Todos os códigos, o mais recente por último" },
            canCancel: { type: "boolean" },
            canRequestNextCode: { type: "boolean" },
            waitingNextCode: { type: "boolean" },
            price: { type: "number", description: "Preço em BRL" },
            currency: { type: "string", enum: ["BRL"] },
            expiresAt: { type: "integer", nullable: true, description: "Unix — quando o número expira" },
            createdAt: { type: "integer" },
          },
        },
        CreatePhoneOrderRequest: {
          type: "object",
          required: ["service", "country"],
          properties: {
            service: { type: "string", example: "wa" },
            country: { type: "string", example: "BR", description: "ISO do país (de GET /phone/services?service=...)" },
            provider: { type: "string", description: "Opcional — chave de GET /phone/services?service=&country=" },
          },
        },
        PhoneOrderResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: { $ref: "#/components/schemas/PhoneOrder" },
          },
        },
        BalanceResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: {
              type: "object",
              properties: {
                balance: { type: "number" },
                currency: { type: "string" },
                reserved: { type: "number" },
              },
            },
          },
        },
        ServicesResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: { type: "array", items: { type: "object" } },
          },
        },
        OrderResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: { $ref: "#/components/schemas/Order" },
          },
        },
        OrdersArrayResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: {
              type: "array",
              items: { $ref: "#/components/schemas/Order" },
            },
          },
        },
        CreateOrderResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: {
              type: "array",
              items: { $ref: "#/components/schemas/Order" },
            },
            partial: {
              type: "object",
              nullable: true,
              description: "Presente se quantity não foi totalmente entregue",
            },
          },
        },
        OrderListResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: {
              type: "object",
              properties: {
                items: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Order" },
                },
                total: { type: "integer" },
                limit: { type: "integer" },
                offset: { type: "integer" },
                nextOffset: { type: "integer", nullable: true },
              },
            },
          },
        },
        CancelResponse: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            data: {
              allOf: [
                { $ref: "#/components/schemas/Order" },
                {
                  type: "object",
                  properties: { refunded: { type: "number" } },
                },
              ],
            },
          },
        },
        ErrorBody: {
          type: "object",
          properties: {
            success: { type: "boolean", enum: [false] },
            error: {
              type: "object",
              properties: {
                code: { type: "string" },
                message: { type: "string" },
                retryable: { type: "boolean" },
                retryAfterSec: { type: "integer", nullable: true },
              },
            },
          },
        },
      },
      responses: {
        Unauthorized: {
          description: "API key inválida",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorBody" },
            },
          },
        },
        Error: {
          description: "Erro",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorBody" },
            },
          },
        },
      },
    },
  };
}

export function getLlmsTxt(baseUrl: string) {
  return `# ZayonFlow API

> API pública para receber códigos de verificação (OTP) de duas formas:
> 1. **Gmail/iCloud** — aluga uma caixa de e-mail e o código chega por e-mail.
> 2. **Número virtual** — aluga um número de telefone e o código chega por SMS.
> Preços em BRL (reais). Feita para automações, bots e agentes de IA.

Base URL: ${baseUrl}/api/v1
OpenAPI JSON: ${baseUrl}/api/v1/openapi
Docs: ${baseUrl}/app/docs
Chave de API: ${baseUrl}/app/conta (prefixo mf_)

## Autenticação
- Header: Authorization: Bearer mf_SUA_CHAVE
- Alternativa (menos segura): ?api_key=mf_SUA_CHAVE

## Envelope de resposta
- Sucesso: { "success": true, "data": ... }
- Erro: { "success": false, "error": { "code", "message", "retryable", "retryAfterSec" } }
- Se retryable=true, espere retryAfterSec segundos e tente de novo com a MESMA Idempotency-Key.

## Regras gerais
- Moeda BRL; price é decimal (1.5 = R$ 1,50). Timestamps em Unix seconds.
- Toda compra (POST /orders e POST /phone/orders) exige header Idempotency-Key (UUID novo por compra; reutilize só em retry).
- Faça poll a cada 3–5 segundos, nunca mais rápido.
- Confira o saldo em GET /balance antes de comprar. Sem saldo → 402 INSUFFICIENT_BALANCE.

---

## Produto 1 — Gmail/iCloud (OTP por e-mail)

### Fluxo
1. GET /services → escolha o code do serviço (ex.: ig = Instagram). Veja price, stock e icloud.
2. POST /orders  headers: Idempotency-Key  body: { "service": "ig", "domain": "gmail.com", "quantity": 1 }
   - domain: "gmail.com" (padrão) ou "icloud.com".
3. Guarde data[0].orderId e use data[0].email no cadastro do site/app.
4. Poll: GET /orders/{orderId} (ou POST /orders/status { "orderIds": [...] } para até 100 de uma vez).
5. Quando otp.length > 0 → o código é otp[otp.length - 1].code.
6. Sem código até codeDeadlineAt → o pedido expira e é reembolsado. Para desistir antes: POST /orders/{orderId}/cancel (reembolso 100%, só sem código).

### Endpoints
| Método | Caminho | Descrição |
| GET | /balance | Saldo em BRL |
| GET | /services | Serviços de e-mail (price, stock, icloud, offers por armazém) |
| POST | /orders | Alugar caixa(s) — Idempotency-Key obrigatório |
| GET | /orders | Listar (?status&limit&offset) — dados locais |
| POST | /orders/status | Sincronizar até 100 pedidos |
| GET | /orders/{orderId} | Detalhe + sincroniza OTP |
| POST | /orders/{orderId}/cancel | Cancelar + reembolso 100% |

### Order (e-mail)
{ orderId, service, serviceName, domain, email, status, price, currency, otp: [{ code, receivedAt }], warehouse, codeDeadlineAt, rentExpiresAt, createdAt }
status: waiting_code | completed | cancelled | expired

### Exemplo (Node)
\`\`\`js
const BASE = "${baseUrl}/api/v1";
const h = { Authorization: \`Bearer \${process.env.ZAYON_API_KEY}\`, "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gmailOtp(service = "ig") {
  const res = await fetch(\`\${BASE}/orders\`, {
    method: "POST",
    headers: { ...h, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ service, domain: "gmail.com", quantity: 1 }),
  }).then((r) => r.json());
  if (!res.success) throw new Error(res.error.code);
  const { orderId, email } = res.data[0];
  // use \`email\` no cadastro agora
  for (;;) {
    await sleep(4000);
    const { data: o } = await fetch(\`\${BASE}/orders/\${orderId}\`, { headers: h }).then((r) => r.json());
    if (o.otp.length) return { email, code: o.otp[o.otp.length - 1].code };
    if (o.status !== "waiting_code") throw new Error(o.status);
  }
}
\`\`\`

---

## Produto 2 — Número virtual (OTP por SMS)

### Fluxo
1. GET /phone/services → serviços SMS (code, name, fromPrice). Ex.: wa = WhatsApp.
2. GET /phone/services?service=wa → países (country ISO, price, stock). Escolha um com stock > 0.
3. (Opcional) GET /phone/services?service=wa&country=BR → opções de provedor (provider, price, stock).
4. POST /phone/orders  headers: Idempotency-Key  body: { "service": "wa", "country": "BR", "provider"?: "..." }
5. Guarde data.orderId. O número pode vir phone=null com status=pending por alguns segundos.
6. Poll: GET /phone/orders/{orderId} até phone != null (use o número no cadastro) e depois até code != null.
7. Código recebido → status=received e code tem o último SMS. codes[] tem todos.
8. Precisa de outro código no mesmo número? Se canRequestNextCode=true → POST /phone/orders/{orderId}/next (grátis) e volte ao poll até code mudar.
9. Desistir antes do SMS: se canCancel=true → POST /phone/orders/{orderId}/cancel (reembolso 100%). Se expirar sem SMS, o reembolso é automático.

### Endpoints
| Método | Caminho | Descrição |
| GET | /phone/services | Serviços SMS; ?service= países; ?service=&country= provedores |
| POST | /phone/orders | Alugar número — Idempotency-Key obrigatório |
| GET | /phone/orders | Listar números (?status&limit&offset) |
| GET | /phone/orders/{orderId} | Detalhe + sincroniza SMS |
| POST | /phone/orders/{orderId}/cancel | Cancelar + reembolso 100% (sem SMS) |
| POST | /phone/orders/{orderId}/next | Pedir outro SMS no mesmo número (grátis) |

### PhoneOrder
{ orderId, service, serviceName, country: { iso, name, callingCode }, phone, status, code, codes[], canCancel, canRequestNextCode, waitingNextCode, price, currency, expiresAt, createdAt }
status: pending (buscando número) | waiting (aguardando SMS) | received (código chegou) | completed | cancelled | expired | failed
Reembolso automático em cancelled, expired e failed sem código.

### Exemplo (Node)
\`\`\`js
async function smsOtp(service = "wa", country = "BR") {
  const res = await fetch(\`\${BASE}/phone/orders\`, {
    method: "POST",
    headers: { ...h, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ service, country }),
  }).then((r) => r.json());
  if (!res.success) throw new Error(res.error.code);
  const orderId = res.data.orderId;
  let phone = res.data.phone;
  for (;;) {
    await sleep(4000);
    const { data: o } = await fetch(\`\${BASE}/phone/orders/\${orderId}\`, { headers: h }).then((r) => r.json());
    if (!phone && o.phone) phone = o.phone; // use o número no cadastro agora
    if (o.code) return { phone, code: o.code };
    if (["cancelled", "expired", "failed"].includes(o.status)) throw new Error(o.status);
  }
}
\`\`\`

---

## Códigos de erro
UNAUTHORIZED, VALIDATION_ERROR, NOT_FOUND, INSUFFICIENT_BALANCE, SERVICE_DISABLED, DOMAIN_UNAVAILABLE, OUT_OF_STOCK, NO_MAILS_AVAILABLE, ORDER_NOT_CANCELLABLE, COUNTRY_UNAVAILABLE, PROVIDER_UNAVAILABLE, NEXT_CODE_UNAVAILABLE, PROVIDER_ERROR
`;
}
