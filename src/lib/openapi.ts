export function getOpenApiSpec(baseUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "MailFlow Public API",
      version: "1.0.0",
      description:
        "API pública MailFlow para alugar caixas Gmail/iCloud e receber códigos OTP (Instagram, TikTok, X, Telegram, etc.). Preços em BRL. Ideal para automações, bots e integrações de IA.",
      contact: { name: "MailFlow", email: "suporte@mailflow.app" },
    },
    servers: [{ url: `${baseUrl}/api/v1`, description: "API v1" }],
    security: [{ bearerAuth: [] }, { apiKeyQuery: [] }],
    tags: [
      { name: "Account", description: "Saldo e conta" },
      { name: "Catalog", description: "Serviços e preços" },
      { name: "Orders", description: "Aluguel de caixas e OTP" },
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
  return `# MailFlow API

> API pública para alugar Gmail/iCloud temporários e receber códigos OTP (Instagram, TikTok, X, Telegram, etc.). Preços em BRL. Feita para automações e agentes de IA.

Base URL: ${baseUrl}/api/v1
OpenAPI JSON: ${baseUrl}/api/v1/openapi
Docs UI: ${baseUrl}/app/docs
API keys: ${baseUrl}/app/api-keys (gere chave mf_...)

## Auth
- Header: Authorization: Bearer mf_YOUR_KEY
- Ou query: ?api_key=mf_YOUR_KEY

## Fluxo recomendado (automação)
1. GET /services → escolher service code (ex: ig)
2. GET /balance → garantir saldo
3. POST /orders com Idempotency-Key UUID + body { service, domain?, quantity? }
4. Guardar orderId e email de data[0]
5. Poll a cada 3–5s: GET /orders/{orderId} OU POST /orders/status { orderIds: [...] }
6. Quando otp.length > 0 → usar otp[otp.length - 1].code
7. Se passar codeDeadlineAt sem código → cancelamento automático / ou POST /orders/{id}/cancel para reembolso 100% antes do 1º código

## Endpoints
| Method | Path | Descrição |
| GET | /balance | Saldo BRL |
| GET | /services | Catálogo (price BRL, stock, icloud) |
| POST | /orders | Alugar (Idempotency-Key obrigatório) |
| GET | /orders | Listar (?status &limit &offset) |
| POST | /orders/status | Status em lote (até 100) |
| GET | /orders/{id} | Detalhe + sync OTP |
| POST | /orders/{id}/cancel | Cancelar + reembolso 100% |

## Envelope
Sucesso: { "success": true, "data": ... }
Erro: { "success": false, "error": { "code", "message?", "retryable", "retryAfterSec" } }

## Códigos de erro comuns
UNAUTHORIZED, VALIDATION_ERROR, SERVICE_DISABLED, DOMAIN_UNAVAILABLE, OUT_OF_STOCK, INSUFFICIENT_BALANCE, NOT_FOUND, ORDER_NOT_CANCELLABLE, PROVIDER_ERROR, NO_MAILS_AVAILABLE

## Order.status
waiting_code | completed | cancelled | expired

## Regras
- Moeda: BRL (reais). price é número decimal (ex: 1.25 = R$ 1,25).
- Timestamps: Unix seconds.
- otp[]: mais antigo primeiro; leia o último elemento.
- Idempotency-Key: novo UUID por pedido novo; reutilize só em retry.
- Partial: se quantity > entregue, data fica menor e vem partial { requested, delivered, missing, reason }.
- Poll 3–5s; não mais rápido. Após restart: GET /orders?status=waiting_code depois POST /orders/status.

## Exemplo mínimo (Node)
\`\`\`js
const BASE = "${baseUrl}/api/v1";
const KEY = process.env.MAILFLOW_API_KEY;
const h = { Authorization: \`Bearer \${KEY}\`, "Content-Type": "application/json" };

async function rentAndWait(service = "ig") {
  const create = await fetch(\`\${BASE}/orders\`, {
    method: "POST",
    headers: { ...h, "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ service, domain: "gmail.com", quantity: 1 }),
  }).then(r => r.json());
  if (!create.success) throw new Error(create.error.code);
  const orderId = create.data[0].orderId;
  const email = create.data[0].email;
  for (;;) {
    await new Promise(r => setTimeout(r, 4000));
    const st = await fetch(\`\${BASE}/orders/\${orderId}\`, { headers: h }).then(r => r.json());
    const o = st.data;
    if (o.otp?.length) return { email, code: o.otp[o.otp.length - 1].code, order: o };
    if (o.status !== "waiting_code") throw new Error(o.status);
  }
}
\`\`\`
`;
}
