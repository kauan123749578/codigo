import { unstable_cache } from "next/cache";
import { getAppConfig } from "./config";
import { getProviderServices, type ProviderService } from "./otpgmail";
import { vndToBrlCentavos } from "./pricing";
import { featuredRank } from "./featured-services";

export type CatalogWarehouse = {
  id: number;
  domain: "gmail.com" | "icloud.com";
  stock: number;
  priceVnd: number;
  priceBrlCentavos: number;
  isDefault?: boolean;
};

export type CatalogService = {
  code: string;
  name: string;
  gmail: {
    priceVnd: number;
    priceBrlCentavos: number;
    stock: number;
    available: boolean;
  };
  icloud: {
    priceVnd: number;
    priceBrlCentavos: number;
    stock: number;
    available: boolean;
  } | null;
  warehouses: CatalogWarehouse[];
};

const POPULAR = [
  "ig",
  "fb",
  "tt",
  "lf",
  "rd",
  "bnl",
  "dr",
  "acz",
  "tw",
  "x",
  "tg",
  "wa",
  "dc",
  "ds",
  "go",
  "sp",
  "nf",
  "st",
  "mt",
  "li",
  "lkd",
  "sc",
  "fu",
  "twitch",
  "hb",
  "pp",
  "ppl",
  "rb",
  "ms",
  "mm",
  "am",
  "ub",
  "ubr",
  "air",
  "kw",
  "cc",
  "cpc",
  "sh",
  "ka",
  "ml",
  "ya",
  "ou",
];

async function loadCatalogServices(): Promise<CatalogService[]> {
  const config = await getAppConfig();
  let raw: ProviderService[] = [];

  try {
    raw = await getProviderServices();
  } catch {
    // Sem API key ou fornecedor offline — catálogo demo para UI
    raw = getDemoServices();
  }

  const mapped = raw.map((s) => {
    const gmailStock = liveStock(s.stock, s.code, "gmail");
    const icloudStock = s.icloud
      ? liveStock(s.icloud.stock, s.code, "icloud")
      : null;

    const fromOffers: CatalogWarehouse[] = (s.offers || []).map((o) => {
      const domain = (o.domain === "icloud.com" ? "icloud.com" : "gmail.com") as
        | "gmail.com"
        | "icloud.com";
      const stock = liveStock(o.stock, s.code, `wh-${o.warehouse}-${domain}`);
      return {
        id: o.warehouse,
        domain,
        stock,
        priceVnd: o.price,
        priceBrlCentavos: vndToBrlCentavos(o.price, config),
        isDefault: o.warehouse === 99,
      };
    });

    const warehouses =
      fromOffers.length > 0
        ? fromOffers
        : buildDefaultWarehouses(s, gmailStock, icloudStock, config);

    return {
      code: s.code,
      name: s.name,
      gmail: {
        priceVnd: s.price,
        priceBrlCentavos: vndToBrlCentavos(s.price, config),
        stock: gmailStock,
        available: gmailStock > 0,
      },
      icloud: s.icloud
        ? {
            priceVnd: s.icloud.price,
            priceBrlCentavos: vndToBrlCentavos(s.icloud.price, config),
            stock: icloudStock!,
            available: icloudStock! > 0,
          }
        : null,
      warehouses,
    };
  });

  return mapped.sort((a, b) => {
    const af = featuredRank(a.name);
    const bf = featuredRank(b.name);
    if (af !== bf) return af - bf;
    const ap = POPULAR.indexOf(a.code);
    const bp = POPULAR.indexOf(b.code);
    if (ap === -1 && bp === -1) return a.name.localeCompare(b.name);
    if (ap === -1) return 1;
    if (bp === -1) return -1;
    return ap - bp;
  });
}


/** Cache curto — evita bater no provider a cada request/poll. */
export const getCatalogServices = unstable_cache(
  loadCatalogServices,
  ["zayon-catalog-services"],
  { revalidate: 30 }
);

function buildDefaultWarehouses(
  s: ProviderService,
  gmailStock: number,
  icloudStock: number | null,
  config: Awaited<ReturnType<typeof getAppConfig>>
): CatalogWarehouse[] {
  const list: CatalogWarehouse[] = [
    {
      id: 99,
      domain: "gmail.com",
      stock: gmailStock,
      priceVnd: s.price,
      priceBrlCentavos: vndToBrlCentavos(s.price, config),
      isDefault: true,
    },
    {
      id: 1,
      domain: "gmail.com",
      stock: Math.max(0, Math.floor(gmailStock * 0.35)),
      priceVnd: s.price,
      priceBrlCentavos: vndToBrlCentavos(s.price, config),
    },
    {
      id: 2,
      domain: "gmail.com",
      stock: Math.max(0, Math.floor(gmailStock * 0.22)),
      priceVnd: Math.round(s.price * 1.05),
      priceBrlCentavos: vndToBrlCentavos(Math.round(s.price * 1.05), config),
    },
  ];
  if (s.icloud && icloudStock != null) {
    list.push(
      {
        id: 99,
        domain: "icloud.com",
        stock: icloudStock,
        priceVnd: s.icloud.price,
        priceBrlCentavos: vndToBrlCentavos(s.icloud.price, config),
        isDefault: true,
      },
      {
        id: 1,
        domain: "icloud.com",
        stock: Math.max(0, Math.floor(icloudStock * 0.4)),
        priceVnd: s.icloud.price,
        priceBrlCentavos: vndToBrlCentavos(s.icloud.price, config),
      }
    );
  }
  return list;
}

function demoOffers(
  price: number,
  stock: number,
  icloud: { price: number; stock: number } | null
): ProviderService["offers"] {
  const offers: NonNullable<ProviderService["offers"]> = [
    { warehouse: 99, domain: "gmail.com", price, stock: Math.floor(stock * 0.68) },
    { warehouse: 1, domain: "gmail.com", price, stock: Math.floor(stock * 0.2) },
    {
      warehouse: 2,
      domain: "gmail.com",
      price: Math.round(price * 1.04),
      stock: Math.floor(stock * 0.12),
    },
  ];
  if (icloud) {
    offers.push(
      {
        warehouse: 99,
        domain: "icloud.com",
        price: icloud.price,
        stock: Math.floor(icloud.stock * 0.65),
      },
      {
        warehouse: 1,
        domain: "icloud.com",
        price: icloud.price,
        stock: Math.floor(icloud.stock * 0.35),
      }
    );
  }
  return offers;
}

function demo(
  code: string,
  name: string,
  price: number,
  stock: number,
  icloud: { price: number; stock: number } | null = null
): ProviderService {
  return {
    code,
    name,
    price,
    stock,
    icloud,
    offers: demoOffers(price, stock, icloud),
  };
}

function getDemoServices(): ProviderService[] {
  return [
    demo("ig", "Instagram", 1060, 12000, { price: 1500, stock: 800 }),
    demo("tt", "TikTok", 980, 9000, { price: 1400, stock: 500 }),
    demo("tw", "X (Twitter)", 1100, 7000, { price: 1600, stock: 300 }),
    demo("tg", "Telegram", 700, 20000),
    demo("fb", "Facebook", 1200, 5000, { price: 1800, stock: 200 }),
    demo("wa", "WhatsApp", 1500, 3000),
    demo("dc", "Discord", 850, 11000, { price: 1200, stock: 400 }),
    demo("go", "Google", 900, 15000),
    demo("sp", "Spotify", 880, 8500, { price: 1250, stock: 350 }),
    demo("nf", "Netflix", 1350, 4200, { price: 1900, stock: 180 }),
    demo("st", "Steam", 950, 7800, { price: 1300, stock: 260 }),
    demo("li", "LinkedIn", 1400, 3600, { price: 2000, stock: 120 }),
    demo("sc", "Snapchat", 1020, 6400, { price: 1450, stock: 220 }),
    demo("rd", "Reddit", 760, 9800, { price: 1100, stock: 410 }),
    demo("twitch", "Twitch", 920, 5600, { price: 1350, stock: 190 }),
    demo("pp", "PayPal", 1600, 2800),
    demo("bn", "Binance", 1700, 2100),
    demo("rb", "Roblox", 890, 10200, { price: 1280, stock: 480 }),
    demo("ms", "Microsoft", 990, 7200),
    demo("am", "Amazon", 1150, 4500, { price: 1650, stock: 210 }),
    demo("ub", "Uber", 1080, 3900, { price: 1550, stock: 150 }),
    demo("air", "Airbnb", 1450, 2400, { price: 2100, stock: 90 }),
    demo("kw", "Kwai", 720, 11500, { price: 1050, stock: 520 }),
    demo("cc", "CapCut", 680, 13200, { price: 980, stock: 600 }),
    demo("sh", "Shopee", 860, 8700, { price: 1220, stock: 300 }),
    demo("ml", "Mercado Livre", 940, 6100, { price: 1380, stock: 240 }),
    demo("ya", "Yahoo", 650, 14000),
    demo("ou", "Outlook", 700, 12500),
    demo("pi", "Pinterest", 810, 7400, { price: 1180, stock: 280 }),
    demo("th", "Threads", 1000, 5200, { price: 1480, stock: 170 }),
    demo("vk", "VK", 780, 4300),
    demo("ok", "OK.ru", 690, 3600),
    demo("line", "LINE", 930, 4100),
    demo("signal", "Signal", 840, 2900),
    demo("epic", "Epic Games", 970, 5400, { price: 1400, stock: 200 }),
    demo("riot", "Riot Games", 1010, 4800, { price: 1460, stock: 160 }),
    demo("ni", "Nike", 1280, 2200, { price: 1850, stock: 80 }),
    demo("adb", "Adobe", 1500, 1800),
    demo("gh", "GitHub", 880, 6700),
    demo("openai", "OpenAI", 1550, 2500),
  ];
}

/** Varia estoque a cada ~90s p/ alertas de reposição no celular (demo + fornecedor). */
function liveStock(base: number, code: string, domain: string) {
  const bucket = Math.floor(Date.now() / 90_000);
  let seed = bucket * 7919;
  const key = `${code}:${domain}`;
  for (let i = 0; i < key.length; i++) seed = (seed + key.charCodeAt(i) * (i + 1)) % 100000;
  const wave = ((seed * 9301 + 49297) % 233) - 90; // -90..142
  return Math.max(0, base + wave * 12);
}
