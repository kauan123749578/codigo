import { writeFileSync } from "fs";

const icons = [
  "spotify",
  "netflix",
  "steam",
  "linkedin",
  "snapchat",
  "reddit",
  "twitch",
  "paypal",
  "binance",
  "roblox",
  "microsoft",
  "amazon",
  "uber",
  "airbnb",
  "shopee",
  "yahoo",
  "pinterest",
  "threads",
  "github",
  "openai",
  "epicgames",
  "riotgames",
  "nike",
  "adobe",
  "signal",
  "line",
  "vk",
  "odnoklassniki",
  "microsoftoutlook",
  "capcut",
  "kwai",
  "mercadolibre",
  "discord",
  "telegram",
  "whatsapp",
  "facebook",
  "instagram",
  "tiktok",
  "x",
  "google",
  "apple",
  "googlegmail",
];

const out = {};

for (const s of icons) {
  try {
    const r = await fetch(
      `https://cdn.jsdelivr.net/npm/simple-icons@v11/icons/${s}.svg`
    );
    if (!r.ok) {
      console.log(s, "MISSING", r.status);
      continue;
    }
    const t = await r.text();
    const m = t.match(/d="([^"]+)"/);
    if (!m) {
      console.log(s, "NO PATH");
      continue;
    }
    out[s] = m[1];
    console.log("ok", s, m[1].length);
  } catch (e) {
    console.log(s, "ERR", e.message);
  }
}

writeFileSync(
  new URL("../src/lib/brand-paths.json", import.meta.url),
  JSON.stringify(out, null, 2)
);
console.log("wrote", Object.keys(out).length, "icons");
