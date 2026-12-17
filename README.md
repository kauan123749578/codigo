# MailFlow

SaaS de Gmail/iCloud temporários para OTP (Instagram, TikTok, X, etc.), com revenda via [OTPGmail](https://otpgmail.net/pt/app/docs).

## Setup

```bash
npm install
cp .env.example .env
npm run db:setup
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

### Contas seed

| Conta | Email | Senha |
|-------|-------|-------|
| Admin | admin@mailflow.app | admin123 |
| Demo  | demo@mailflow.app | demo123 (R$ 50) |

## Variáveis

- `OTPGMAIL_API_KEY` — chave do fornecedor (sem ela, modo demo)
- `MERCADOPAGO_ACCESS_TOKEN` — PIX real (sem ela, PIX mock + botão confirmar)
- `VND_BRL_RATE` — VND por 1 BRL (ex.: 4800)
- `DEFAULT_MARKUP_PERCENT` — markup inicial (ex.: 40)

## Railway

1. Crie um projeto na Railway e conecte o repositório `kauan123749578/codigo`.
2. Adicione um **Volume** montado em `/data` (SQLite precisa disso, senão o banco some a cada deploy).
3. Variáveis de ambiente:

```
DATABASE_URL=file:/data/prod.db
NEXTAUTH_URL=https://SEU-APP.up.railway.app
NEXTAUTH_SECRET=um-segredo-longo-e-aleatorio
AUTH_SECRET=o-mesmo-segredo
OTPGMAIL_API_KEY=og_xxx
OTPGMAIL_BASE_URL=https://otpgmail.net
MERCADOPAGO_ACCESS_TOKEN=APP_USR_xxx
MERCADOPAGO_WEBHOOK_SECRET=
VND_BRL_RATE=4800
DEFAULT_MARKUP_PERCENT=40
ADMIN_EMAIL=admin@mailflow.app
ADMIN_PASSWORD=troque-essa-senha
```

A Railway injeta `PORT` sozinha. No primeiro start o app aplica o schema (`prisma db push`) e faz o seed só se o banco estiver vazio.

Webhook do Mercado Pago: `https://SEU-APP.up.railway.app/api/wallet/webhook`

## Fluxo

1. Cliente adiciona saldo (PIX, mín. R$ 10)
2. Compra serviço (preço VND → BRL + markup)
3. Recebe e-mail e aguarda OTP na dash / API
