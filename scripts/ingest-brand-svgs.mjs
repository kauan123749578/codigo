import fs from "node:fs";

const files = {
  cursor: "public/brands/cursor.svg",
  tinder: "public/brands/tinder.svg",
  wechat: "public/brands/wechat.svg",
  openrouter: "public/brands/openrouter.svg",
  twilio: "public/brands/twilio.svg",
  primevideo: "public/brands/primevideo.svg",
};

const paths = JSON.parse(fs.readFileSync("src/lib/brand-paths.json", "utf8"));
for (const [key, file] of Object.entries(files)) {
  const svg = fs.readFileSync(file, "utf8");
  const match = svg.match(/ d="([^"]+)"/);
  if (!match) {
    console.error("missing path", key);
    process.exit(1);
  }
  paths[key] = match[1];
  console.log(key, match[1].length);
}
fs.writeFileSync("src/lib/brand-paths.json", JSON.stringify(paths, null, 2) + "\n");
