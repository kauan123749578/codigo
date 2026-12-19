import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const schemaPath = resolve(process.cwd(), "prisma/schema.prisma");

export function providerForUrl(url) {
  return /^postgres(ql)?:\/\//i.test(url || "") ? "postgresql" : "sqlite";
}

/** Ajusta o provider do datasource ao DATABASE_URL (Postgres em produção, SQLite local). */
export function syncPrismaProvider(url = process.env.DATABASE_URL) {
  const provider = providerForUrl(url);
  const schema = readFileSync(schemaPath, "utf8");
  const next = schema.replace(
    /(datasource\s+db\s*\{[^}]*?provider\s*=\s*)"[^"]+"/,
    `$1"${provider}"`
  );
  const changed = next !== schema;
  if (changed) writeFileSync(schemaPath, next);
  console.log(`[zayonotp] prisma provider: ${provider}${changed ? " (atualizado)" : ""}`);
  return changed;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncPrismaProvider();
}
