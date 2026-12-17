import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function vndToBrlCentavos(priceVnd, config) {
  const brl = (priceVnd / config.vndToBrlRate) * (1 + config.markupPercent / 100);
  return Math.max(1, Math.ceil(brl * 100));
}

function brl(centavos) {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function fmtVnd(n) {
  return `${n.toLocaleString("pt-BR")} ₫`;
}

// mesmos preços base do catálogo demo (quando não há API key)
const DEMO = [
  ["ig", "Instagram", 1060, 1500],
  ["tt", "TikTok", 980, 1400],
  ["tw", "X (Twitter)", 1100, 1600],
  ["tg", "Telegram", 700, null],
  ["fb", "Facebook", 1200, 1800],
  ["wa", "WhatsApp", 1500, null],
  ["dc", "Discord", 850, 1200],
  ["go", "Google", 900, null],
  ["sp", "Spotify", 880, 1250],
  ["nf", "Netflix", 1350, 1900],
  ["st", "Steam", 950, 1300],
  ["li", "LinkedIn", 1400, 2000],
  ["sc", "Snapchat", 1020, 1450],
  ["rd", "Reddit", 760, 1100],
  ["twitch", "Twitch", 920, 1350],
  ["pp", "PayPal", 1600, null],
  ["bn", "Binance", 1700, null],
  ["rb", "Roblox", 890, 1280],
  ["ms", "Microsoft", 990, null],
  ["am", "Amazon", 1150, 1650],
  ["ub", "Uber", 1080, 1550],
  ["air", "Airbnb", 1450, 2100],
  ["kw", "Kwai", 720, 1050],
  ["cc", "CapCut", 680, 980],
  ["sh", "Shopee", 860, 1220],
  ["ml", "Mercado Livre", 940, 1380],
  ["ya", "Yahoo", 650, null],
  ["ou", "Outlook", 700, null],
  ["pi", "Pinterest", 810, 1180],
  ["th", "Threads", 1000, 1480],
  ["vk", "VK", 780, null],
  ["ok", "OK.ru", 690, null],
  ["line", "LINE", 930, null],
  ["signal", "Signal", 840, null],
  ["epic", "Epic Games", 970, 1400],
  ["riot", "Riot Games", 1010, 1460],
  ["ni", "Nike", 1280, 1850],
  ["adb", "Adobe", 1500, null],
  ["gh", "GitHub", 880, null],
  ["openai", "OpenAI", 1550, null],
];

const EXTRA = {
  mailshop: [
    ["gm_cookie", "Gmail temp · cookies+inbox", 3300],
    ["gm_login", "Gmail temp · login rápido", 6000],
    ["gm_2fa", "Gmail temp · 2FA+cookies", 3300],
  ],
  proxy: [
    ["datacenter_vn", "Proxy Datacenter VN (base+1d)", 450],
    ["datacenter_us", "Proxy Datacenter US (base+1d)", 400],
    ["residential_br", "Proxy Residencial BR (base+1d)", 900],
    ["datacenter_vn_30d", "Proxy Datacenter VN ~30d", 1400],
  ],
  sms: [
    ["tg", "SMS Telegram (a partir de)", 140],
    ["wa", "SMS WhatsApp (a partir de)", 800],
    ["dr", "SMS OpenAI/ChatGPT (a partir de)", 900],
    ["ig", "SMS Instagram (a partir de)", 1200],
    ["fb", "SMS Facebook (a partir de)", 1100],
    ["tt", "SMS TikTok (a partir de)", 950],
  ],
};

const config = (await prisma.appConfig.findUnique({ where: { id: "default" } })) || {
  markupPercent: 40,
  vndToBrlRate: 4800,
};

console.log("=== CONFIG DE PREÇO ===");
console.log(`Taxa: ${config.vndToBrlRate} VND = R$ 1,00`);
console.log(`Markup: ${config.markupPercent}%`);
console.log(`Fórmula: (VND / ${config.vndToBrlRate}) × (1 + ${config.markupPercent}/100)`);
console.log(`API key OTPGmail: ${process.env.OTPGMAIL_API_KEY ? "SIM (preços reais do fornecedor)" : "NÃO — catálogo DEMO"}`);
console.log("");

console.log("=== OTP CAIXA (Gmail / iCloud) — preço de venda BRL ===");
console.log(
  "Serviço".padEnd(18) +
    "VND Gmail".padStart(12) +
    "BRL Gmail".padStart(12) +
    "VND iCloud".padStart(12) +
    "BRL iCloud".padStart(12)
);
console.log("-".repeat(66));

for (const [code, name, gVnd, iVnd] of DEMO) {
  const gBrl = brl(vndToBrlCentavos(gVnd, config));
  const iBrl = iVnd == null ? "—" : brl(vndToBrlCentavos(iVnd, config));
  const iVndS = iVnd == null ? "—" : String(iVnd);
  console.log(
    name.padEnd(18) +
      String(gVnd).padStart(12) +
      gBrl.padStart(12) +
      iVndS.padStart(12) +
      iBrl.padStart(12)
  );
}

console.log("");
console.log("=== GMAIL TEMPORÁRIO ===");
for (const [code, name, vnd] of EXTRA.mailshop) {
  console.log(`${name.padEnd(36)} ${fmtVnd(vnd).padStart(14)} → ${brl(vndToBrlCentavos(vnd, config))}`);
}

console.log("");
console.log("=== PROXY (referência) ===");
for (const [code, name, vnd] of EXTRA.proxy) {
  console.log(`${name.padEnd(36)} ${fmtVnd(vnd).padStart(14)} → ${brl(vndToBrlCentavos(vnd, config))}`);
}

console.log("");
console.log("=== SMS (preço mínimo demo) ===");
for (const [code, name, vnd] of EXTRA.sms) {
  console.log(`${name.padEnd(36)} ${fmtVnd(vnd).padStart(14)} → ${brl(vndToBrlCentavos(vnd, config))}`);
}

await prisma.$disconnect();
