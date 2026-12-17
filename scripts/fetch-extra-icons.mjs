import { readFileSync, writeFileSync } from "fs";

const extra = ["yahoo", "gmail", "kuaishou", "mercadopago"];
const out = JSON.parse(readFileSync("src/lib/brand-paths.json", "utf8"));

for (const s of extra) {
  const r = await fetch(
    `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${s}.svg`
  );
  if (!r.ok) {
    console.log(s, r.status);
    continue;
  }
  const t = await r.text();
  const m = t.match(/d="([^"]+)"/);
  if (m) {
    out[s] = m[1];
    console.log("ok", s);
  }
}

writeFileSync("src/lib/brand-paths.json", JSON.stringify(out, null, 2));
console.log("total", Object.keys(out).length);
