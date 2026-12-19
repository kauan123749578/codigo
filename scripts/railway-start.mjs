import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { syncPrismaProvider } from "./prisma-provider.mjs";

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function sqliteFilePath(databaseUrl) {
  if (!databaseUrl?.startsWith("file:")) return null;
  let path = databaseUrl.slice("file:".length);
  if (path.startsWith("//")) path = path.slice(2);
  if (!isAbsolute(path)) path = resolve(process.cwd(), path);
  return path;
}

if (!process.env.DATABASE_URL) {
  const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if (volume) {
    process.env.DATABASE_URL = `file:${volume.replace(/\/$/, "")}/zayonotp.db`;
  } else {
    process.env.DATABASE_URL = "file:./dev.db";
    console.warn(
      "[zayonotp] AVISO: sem DATABASE_URL e sem volume — o banco será apagado a cada deploy. Crie um volume em /data na Railway."
    );
  }
}
console.log(
  `[zayonotp] banco: ${process.env.DATABASE_URL.replace(/\/\/[^@/]*@/, "//***@")}`
);

if (syncPrismaProvider(process.env.DATABASE_URL)) {
  run("npx", ["prisma", "generate"]);
}

const databaseUrl = process.env.DATABASE_URL;
const dbFile = sqliteFilePath(databaseUrl);
if (dbFile) {
  const dir = dirname(dbFile);
  if (dir && !existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

if (!process.env.NEXTAUTH_URL && process.env.RAILWAY_PUBLIC_DOMAIN) {
  process.env.NEXTAUTH_URL = `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
}
if (!process.env.AUTH_URL && process.env.NEXTAUTH_URL) {
  process.env.AUTH_URL = process.env.NEXTAUTH_URL;
}

console.log("[zayonotp] aplicando schema no banco...");
run("npx", ["prisma", "db", "push", "--skip-generate"]);

console.log("[zayonotp] seed inicial (só se o banco estiver vazio)...");
run("npx", ["tsx", "prisma/seed-if-empty.ts"]);

const port = process.env.PORT || "3000";
console.log(`[zayonotp] subindo Next.js na porta ${port}`);
run("npx", ["next", "start", "-H", "0.0.0.0", "-p", String(port)]);
