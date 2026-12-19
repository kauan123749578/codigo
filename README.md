# ZayonOTP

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
| Admin | admin@zayonotp.com | admin123 |
| Demo  | demo@mailflow.app | demo123 (R$ 50) |

## Variáveis

- `OTPGMAIL_API_KEY` — chave do fornecedor (sem ela, modo demo)
- `TICHUPAY_API_KEY` — PIX real via [TichuPay](https://tichupay.com/docs) (sem ela, PIX de teste + botão confirmar)
- `TICHUPAY_WEBHOOK_SECRET` — valida a assinatura HMAC do webhook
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
TICHUPAY_API_KEY=tichu_live_xxx
TICHUPAY_WEBHOOK_SECRET=
VND_BRL_RATE=4800
DEFAULT_MARKUP_PERCENT=40
OWNER_EMAIL=voce@exemplo.com
OWNER_PASSWORD=senha-forte-12-caracteres
ADMIN_EMAIL=socio@exemplo.com
ADMIN_PASSWORD=outra-senha-forte
```

A Railway injeta `PORT` sozinha. No primeiro start o app aplica o schema (`prisma db push`) e faz o seed só se o banco estiver vazio.

Webhook da TichuPay: o app envia `webhook_url` em cada PIX automaticamente (`https://SEU-APP.up.railway.app/api/wallet/webhook`). Se quiser, cadastre a mesma URL em Dashboard / Integracoes / Webhooks e copie o secret para `TICHUPAY_WEBHOOK_SECRET`.

## Fluxo

1. Cliente adiciona saldo (PIX, mín. R$ 10)
2. Compra serviço (preço VND → BRL + markup)
3. Recebe e-mail e aguarda OTP na dash / API
