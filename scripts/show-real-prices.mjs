import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BASE = process.env.OTPGMAIL_BASE_URL || "https://otpgmail.net";
const KEY = process.env.OTPGMAIL_API_KEY || "";

function vndToBrlCentavos(priceVnd, config) {
  const brl = (priceVnd / config.vndToBrlRate) * (1 + config.markupPercent / 100);
  return Math.max(1, Math.ceil(brl * 100));
}

function money(centavos) {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

async function api(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${KEY}`, Accept: "application/json" },
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(`${path} → ${res.status} ${json?.error?.message || res.statusText}`);
  }
  return json.data;
}

const config = (await prisma.appConfig.findUnique({ where: { id: "default" } })) || {
  markupPercent: 40,
  vndToBrlRate: 4800,
};

console.log("=== CONFIG ===");
console.log(`Taxa ${config.vndToBrlRate} VND = R$ 1 | markup ${config.markupPercent}%`);
console.log(`Key: ${KEY ? KEY.slice(0, 8) + "…" : "VAZIA"}`);
console.log("");

try {
  const services = await api("/v1/services");
  console.log(`=== OTP CAIXA — ${services.length} serviços (API real) ===`);
  console.log(
    "Serviço".padEnd(22) +
      "Gmail VND".padStart(10) +
      "Gmail BRL".padStart(12) +
      "iCloud VND".padStart(11) +
      "iCloud BRL".padStart(12)
  );
  console.log("-".repeat(67));
  for (const s of services.slice(0, 80)) {
    const g = money(vndToBrlCentavos(s.price, config));
    const i =
      s.icloud == null
        ? "—"
        : money(vndToBrlCentavos(s.icloud.price, config));
    const iv = s.icloud == null ? "—" : String(s.icloud.price);
    console.log(
      String(s.name).slice(0, 21).padEnd(22) +
        String(s.price).padStart(10) +
        g.padStart(12) +
        iv.padStart(11) +
        i.padStart(12)
    );
  }
  if (services.length > 80) console.log(`… +${services.length - 80} serviços`);
} catch (e) {
  console.log("OTP services ERRO:", e.message);
}

console.log("");
try {
  const ms = await api("/v1/mail-shop/products");
  console.log("=== GMAIL TEMPORÁRIO ===");
  for (const p of ms.products || []) {
    console.log(
      `${p.name.slice(0, 42).padEnd(42)} ${String(p.priceVnd).padStart(6)} ₫ → ${money(vndToBrlCentavos(p.priceVnd, config))} · estoque ${p.stock}`
    );
  }
} catch (e) {
  console.log("Mail-shop ERRO:", e.message);
}

console.log("");
try {
  const px = await api("/v1/proxy/catalog");
  console.log("=== PROXY ===");
  for (const p of (px.products || []).slice(0, 20)) {
    const vnd = p.warranty?.basePriceVnd ?? p.plans?.[0]?.priceVnd ?? 0;
    const name = p.name || p.type || p.nameKey;
    console.log(
      `${String(name).slice(0, 36).padEnd(36)} ${String(vnd).padStart(6)} ₫ → ${money(vndToBrlCentavos(vnd, config))} · stock ${p.stock}`
    );
  }
} catch (e) {
  console.log("Proxy ERRO:", e.message);
}

console.log("");
try {
  const ph = await api("/v1/phone/services?popular=1");
  console.log("=== SMS (populares, a partir de) ===");
  for (const s of ph.items || []) {
    const vnd = s.fromPriceVnd;
    console.log(
      `${s.name.slice(0, 28).padEnd(28)} ${vnd == null ? "—" : String(vnd).padStart(6) + " ₫"} → ${vnd == null ? "—" : money(vndToBrlCentavos(vnd, config))}`
    );
  }
} catch (e) {
  console.log("Phone ERRO:", e.message);
}

await prisma.$disconnect();
