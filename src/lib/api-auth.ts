import { createHash } from "crypto";
import { prisma } from "./prisma";

function hashKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

export async function authenticateApiKey(req: Request) {
  const header = req.headers.get("authorization") || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const url = new URL(req.url);
  const queryKey = url.searchParams.get("api_key") || "";
  const raw = bearer || queryKey;
  if (!raw) return null;

  const key = await prisma.apiKey.findUnique({
    where: { keyHash: hashKey(raw) },
    include: { user: true },
  });
  if (!key || key.revokedAt) return null;

  await prisma.apiKey.update({
    where: { id: key.id },
    data: { lastUsedAt: new Date() },
  });

  return key.user;
}
