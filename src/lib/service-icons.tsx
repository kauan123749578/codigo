"use client";

import { useState, type ReactNode } from "react";
import brandPaths from "./brand-paths.json";

type BrandDef = {
  pathKey: keyof typeof brandPaths;
  bg: string;
  fg?: string;
  /** matching codes */
  codes: string[];
  /** name substrings */
  names?: string[];
};

const BRANDS: BrandDef[] = [
  {
    pathKey: "instagram",
    bg: "linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)",
    fg: "#fff",
    codes: ["ig"],
    names: ["instagram"],
  },
  {
    pathKey: "tiktok",
    bg: "#010101",
    fg: "#fff",
    codes: ["tt", "lf", "tks"],
    names: ["tiktok"],
  },
  {
    pathKey: "x",
    bg: "#000",
    fg: "#fff",
    codes: ["tw", "x"],
    names: ["twitter"],
  },
  {
    pathKey: "telegram",
    bg: "#26A5E4",
    fg: "#fff",
    codes: ["tg"],
    names: ["telegram"],
  },
  {
    pathKey: "facebook",
    bg: "#0866FF",
    fg: "#fff",
    codes: ["fb", "fbb"],
    names: ["facebook"],
  },
  {
    pathKey: "whatsapp",
    bg: "#25D366",
    fg: "#fff",
    codes: ["wa"],
    names: ["whatsapp"],
  },
  {
    pathKey: "discord",
    bg: "#5865F2",
    fg: "#fff",
    codes: ["dc", "ds"],
    names: ["discord"],
  },
  {
    pathKey: "google",
    bg: "#fff",
    fg: "#4285F4",
    codes: ["go"],
    names: ["google"],
  },
  {
    pathKey: "spotify",
    bg: "#1DB954",
    fg: "#fff",
    codes: ["sp"],
    names: ["spotify"],
  },
  {
    pathKey: "netflix",
    bg: "#000",
    fg: "#E50914",
    codes: ["nf"],
    names: ["netflix"],
  },
  {
    pathKey: "steam",
    bg: "#1b2838",
    fg: "#fff",
    codes: ["st", "mt"],
    names: ["steam"],
  },
  {
    pathKey: "linkedin",
    bg: "#0A66C2",
    fg: "#fff",
    codes: ["li", "lkd"],
    names: ["linkedin"],
  },
  {
    pathKey: "snapchat",
    bg: "#FFFC00",
    fg: "#000",
    codes: ["sc", "fu"],
    names: ["snapchat"],
  },
  {
    pathKey: "reddit",
    bg: "#FF4500",
    fg: "#fff",
    codes: ["rd", "bnl"],
    names: ["reddit"],
  },
  {
    pathKey: "twitch",
    bg: "#9146FF",
    fg: "#fff",
    codes: ["twitch", "hb"],
    names: ["twitch"],
  },
  {
    pathKey: "paypal",
    bg: "#003087",
    fg: "#fff",
    codes: ["pp", "ppl"],
    names: ["paypal"],
  },
  {
    pathKey: "binance",
    bg: "#F0B90B",
    fg: "#000",
    codes: ["bnn"],
    names: ["binance"],
  },
  {
    pathKey: "roblox",
    bg: "#000",
    fg: "#fff",
    codes: ["rb"],
    names: ["roblox"],
  },
  {
    pathKey: "microsoft",
    bg: "#fff",
    fg: "#00A4EF",
    codes: ["ms", "mm"],
    names: ["microsoft"],
  },
  {
    pathKey: "microsoftoutlook",
    bg: "#0078D4",
    fg: "#fff",
    codes: ["ou"],
    names: ["outlook"],
  },
  {
    pathKey: "amazon",
    bg: "#232F3E",
    fg: "#FF9900",
    codes: ["am"],
    names: ["amazon"],
  },
  {
    pathKey: "uber",
    bg: "#000",
    fg: "#fff",
    codes: ["ub", "ubr"],
    names: ["uber"],
  },
  {
    pathKey: "airbnb",
    bg: "#FF5A5F",
    fg: "#fff",
    codes: ["air"],
    names: ["airbnb"],
  },
  {
    pathKey: "kuaishou",
    bg: "#FF4906",
    fg: "#fff",
    codes: ["kw"],
    names: ["kwai", "kuaishou"],
  },
  {
    pathKey: "shopee",
    bg: "#EE4D2D",
    fg: "#fff",
    codes: ["sh", "ka"],
    names: ["shopee"],
  },
  // Mercado Livre — amarelo oficial; path do handshake Mercado (grupo)
  {
    pathKey: "mercadopago",
    bg: "#FFE600",
    fg: "#2D3277",
    codes: ["ml"],
    names: ["mercado"],
  },
  {
    pathKey: "yahoo",
    bg: "#6001D2",
    fg: "#fff",
    codes: ["ya"],
    names: ["yahoo"],
  },
  {
    pathKey: "pinterest",
    bg: "#BD081C",
    fg: "#fff",
    codes: ["pi"],
    names: ["pinterest"],
  },
  {
    pathKey: "threads",
    bg: "#000",
    fg: "#fff",
    codes: ["th"],
    names: ["threads"],
  },
  {
    pathKey: "vk",
    bg: "#0077FF",
    fg: "#fff",
    codes: ["vk"],
    names: ["vk"],
  },
  {
    pathKey: "odnoklassniki",
    bg: "#EE8208",
    fg: "#fff",
    codes: ["ok"],
    names: ["ok.ru", "odnoklassniki"],
  },
  {
    pathKey: "line",
    bg: "#00C300",
    fg: "#fff",
    codes: ["line"],
    names: ["line"],
  },
  {
    pathKey: "signal",
    bg: "#3A76F0",
    fg: "#fff",
    codes: ["signal"],
    names: ["signal"],
  },
  {
    pathKey: "epicgames",
    bg: "#2F2F2F",
    fg: "#fff",
    codes: ["epic"],
    names: ["epic"],
  },
  {
    pathKey: "riotgames",
    bg: "#D13639",
    fg: "#fff",
    codes: ["riot"],
    names: ["riot"],
  },
  {
    pathKey: "nike",
    bg: "#111",
    fg: "#fff",
    codes: ["ni"],
    names: ["nike"],
  },
  {
    pathKey: "adobe",
    bg: "#FF0000",
    fg: "#fff",
    codes: ["adb"],
    names: ["adobe"],
  },
  {
    pathKey: "github",
    bg: "#181717",
    fg: "#fff",
    codes: ["gh", "git"],
    names: ["github"],
  },
  {
    pathKey: "openai",
    bg: "#412991",
    fg: "#fff",
    codes: ["openai", "dr"],
    names: ["openai", "chatgpt"],
  },
  {
    pathKey: "claude",
    bg: "#D97757",
    fg: "#fff",
    codes: ["acz", "claude"],
    names: ["claude", "anthropic"],
  },
  {
    pathKey: "apple",
    bg: "#000",
    fg: "#fff",
    codes: ["ap", "wx"],
    names: ["apple", "icloud"],
  },
  {
    pathKey: "gmail",
    bg: "#fff",
    fg: "#EA4335",
    codes: ["gmail"],
    names: ["gmail"],
  },
  {
    pathKey: "cursor",
    bg: "#111",
    fg: "#fff",
    codes: ["crsr", "cursor"],
    names: ["cursor"],
  },
  {
    pathKey: "tinder",
    bg: "#FF4458",
    fg: "#fff",
    codes: ["oi", "tinder"],
    names: ["tinder"],
  },
  {
    pathKey: "wechat",
    bg: "#07C160",
    fg: "#fff",
    codes: ["wb", "wechat"],
    names: ["wechat"],
  },
  {
    pathKey: "openrouter",
    bg: "#111827",
    fg: "#fff",
    codes: ["opn", "openrouter"],
    names: ["openrouter"],
  },
  {
    pathKey: "twilio",
    bg: "#F22F46",
    fg: "#fff",
    codes: ["ee", "twilio"],
    names: ["twilio"],
  },
  {
    pathKey: "primevideo",
    bg: "#0F171E",
    fg: "#00A8E1",
    codes: ["pmv", "primevideo"],
    names: ["prime video", "primevideo"],
  },
];

const IMAGE_LOGOS: Array<{ names: string[]; src: string; bg: string }> = [
  { names: ["grok"], src: "/brands/grok.png", bg: "#000" },
  { names: ["lovable"], src: "/brands/lovable.png", bg: "#111" },
  { names: ["higgsfield"], src: "/brands/higgsfield.png", bg: "#D7FF3C" },
  { names: ["runninghub"], src: "/brands/runninghub.png", bg: "#111" },
  { names: ["prime video", "primevideo"], src: "/brands/primevideo-icon.png", bg: "#1399FF" },
];

function Tile({
  children,
  bg,
  className = "",
}: {
  children: ReactNode;
  bg: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center shadow-inner ${className || "h-10 w-10 rounded-xl"}`}
      style={{ background: bg }}
    >
      {children}
    </span>
  );
}

function BrandSvg({
  d,
  size,
  fill,
}: {
  d: string;
  size: number;
  fill: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path fill={fill} d={d} />
    </svg>
  );
}

/** CapCut — tesoura oficial (não está no simple-icons) */
function CapCutIcon({ size, className }: { size: number; className?: string }) {
  return (
    <Tile bg="#000" className={className}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path
          fill="#fff"
          d="M7.2 3.5 3.8 6.9l3.1 3.1 1.7-1.7L6.4 6 8.9 3.5H7.2Zm9.6 0h-1.7L17.6 6l-2.2 2.3 1.7 1.7 3.1-3.1-3.4-3.4ZM12 10.2 4.4 17.8a2.4 2.4 0 1 0 1.7 1.7L12 13.6l5.9 5.9a2.4 2.4 0 1 0 1.7-1.7L12 10.2Zm-7.3 8.6a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Zm14.6 0a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z"
        />
      </svg>
    </Tile>
  );
}

/** Google multi-color (simple-icons is monochrome) */
function GoogleIcon({ size, className }: { size: number; className?: string }) {
  return (
    <Tile bg="#fff" className={className}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l2.85-2.22.81-.62Z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
        />
      </svg>
    </Tile>
  );
}

/** Microsoft 4-square logo */
function MicrosoftIcon({ size, className }: { size: number; className?: string }) {
  return (
    <Tile bg="#fff" className={className}>
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path fill="#F25022" d="M3 3h8.5v8.5H3z" />
        <path fill="#7FBA00" d="M12.5 3H21v8.5h-8.5z" />
        <path fill="#00A4EF" d="M3 12.5h8.5V21H3z" />
        <path fill="#FFB900" d="M12.5 12.5H21V21h-8.5z" />
      </svg>
    </Tile>
  );
}

export function ServiceIcon({
  code,
  name,
  size = 22,
  className,
}: {
  code: string;
  name?: string;
  size?: number;
  className?: string;
}) {
  const c = code.toLowerCase();
  const n = (name || "").toLowerCase();

  if (c === "cc" || c === "cpc" || n.includes("capcut")) {
    return <CapCutIcon size={size} className={className} />;
  }
  if (c === "go" || n === "google") {
    return <GoogleIcon size={size} className={className} />;
  }
  if (c === "ms" || c === "mm" || n === "microsoft") {
    return <MicrosoftIcon size={size} className={className} />;
  }

  const imageLogo = IMAGE_LOGOS.find((item) =>
    item.names.some((part) => n === part || n.includes(part))
  );
  if (imageLogo) {
    return (
      <Tile bg={imageLogo.bg} className={className}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageLogo.src}
          alt=""
          width={size}
          height={size}
          className="h-[72%] w-[72%] object-contain"
        />
      </Tile>
    );
  }

  const byName = n
    ? BRANDS.find((b) => nameMatches(b, n))
    : undefined;
  const byCode = BRANDS.find((b) => b.codes.includes(c) || (c === "x" && b.pathKey === "x"));
  const brand =
    byName ||
    (byCode && (!n || nameMatches(byCode, n) || codeLooksGeneric(n, byCode))
      ? byCode
      : undefined);

  if (brand) {
    const d = brandPaths[brand.pathKey as keyof typeof brandPaths];
    if (d) {
      const fill =
        brand.pathKey === "netflix"
          ? "#E50914"
          : brand.pathKey === "binance"
            ? "#000"
            : brand.pathKey === "snapchat"
              ? "#000"
              : brand.fg || "#fff";
      return (
        <Tile bg={brand.bg} className={className}>
          <BrandSvg d={d} size={size} fill={fill} />
        </Tile>
      );
    }
  }

  return <RemoteBrandIcon name={name || code} code={code} size={size} className={className} />;
}

function nameMatches(brand: BrandDef, n: string) {
  if (n === "x" && brand.pathKey === "x") return true;
  return (brand.names || []).some((part) => {
    if (part === "line") return n === "line" || n.startsWith("line ");
    if (part === "vk") return n === "vk" || n.startsWith("vk ");
    return n.includes(part);
  });
}

function codeLooksGeneric(n: string, brand: BrandDef) {
  if (!n) return true;
  return nameMatches(brand, n);
}

const SLUG_ALIASES: Record<string, string> = {
  "twitter - x": "x",
  "openai (chatgpt)": "openai",
  chatgpt: "openai",
  "prime video": "primevideo",
  "epic games": "epicgames",
  "riot games": "riotgames",
  aliexpress: "aliexpress",
  aliexpresscom: "aliexpress",
  "amazon japan": "amazon",
  "facebook business": "facebook",
  "tiktok shop": "tiktok",
  kakaotalk: "kakao",
  wechat: "wechat",
  tinder: "tinder",
  tumblr: "tumblr",
  etsy: "etsy",
  fiverr: "fiverr",
  vinted: "vinted",
  walmart: "walmart",
  ebay: "ebay",
  kleinanzeigen: "ebay",
  yandex: "yandex",
  grok: "x",
  cursor: "cursor",
  vercel: "vercel",
  digitalocean: "digitalocean",
  cloudflare: "cloudflare",
  databricks: "databricks",
  "adobe": "adobe",
  audible: "audible",
  hinge: "hinge",
  badoo: "badoo",
  okcupid: "okcupid",
  craigslist: "craigslist",
  rakuten: "rakuten",
  tokopedia: "tokopedia",
  zalando: "zalando",
  wolt: "wolt",
  zalo: "zalo",
  line: "line",
  signal: "signal",
  telegram: "telegram",
  whatsapp: "whatsapp",
  discord: "discord",
  twitch: "twitch",
  reddit: "reddit",
  pinterest: "pinterest",
  threads: "threads",
  snapchat: "snapchat",
  linkedin: "linkedin",
  spotify: "spotify",
  netflix: "netflix",
  steam: "steam",
  paypal: "paypal",
  binance: "binance",
  roblox: "roblox",
  amazon: "amazon",
  uber: "uber",
  airbnb: "airbnb",
  shopee: "shopee",
  nike: "nike",
  github: "github",
  apple: "apple",
  microsoft: "microsoft",
  google: "google",
  yahoo: "yahoo",
  outlook: "microsoftoutlook",
  "mercado livre": "mercadolivre",
  mercadolivre: "mercadolivre",
  "mercado pago": "mercadopago",
  claude: "claude",
  anthropic: "anthropic",
  elevenlabs: "elevenlabs",
  midjourney: "midjourney",
  huggingface: "huggingface",
  openrouter: "openrouter",
  deepseek: "deepseek",
  "booking.com": "bookingdotcom",
  booking: "bookingdotcom",
  tripadvisor: "tripadvisor",
  "uber eats": "ubereats",
  ifood: "ifood",
  "99": "99",
  nubank: "nubank",
  picpay: "picpay",
};

function slugFor(name: string, code: string) {
  const n = name.toLowerCase().trim();
  if (SLUG_ALIASES[n]) return SLUG_ALIASES[n];
  for (const [key, slug] of Object.entries(SLUG_ALIASES)) {
    if (n.includes(key)) return slug;
  }
  const compact = n
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
  return compact || code.toLowerCase();
}

function RemoteBrandIcon({
  name,
  code,
  size,
  className,
}: {
  name: string;
  code: string;
  size: number;
  className?: string;
}) {
  const slug = slugFor(name, code);
  const [src, setSrc] = useState(`https://cdn.simpleicons.org/${slug}/ffffff`);
  const [failed, setFailed] = useState(false);

  if (failed) {
    const letter = (name || code || "?").slice(0, 1).toUpperCase();
    return (
      <Tile bg="#27272a" className={className}>
        <span className="text-sm font-bold text-white">{letter}</span>
      </Tile>
    );
  }

  return (
    <Tile bg="#18181b" className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        className="h-[70%] w-[70%] object-contain"
        onLoad={(event) => {
          const img = event.currentTarget;
          if (src.includes("favicons") && img.naturalWidth > 0 && img.naturalWidth < 32) {
            setFailed(true);
          }
        }}
        onError={() => {
          if (src.includes("simpleicons")) {
            const domain = `${slug}.com`;
            setSrc(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`);
            return;
          }
          setFailed(true);
        }}
      />
    </Tile>
  );
}
