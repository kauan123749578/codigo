import { createHash } from "crypto";
import { prisma } from "./prisma";
import { clientIp, hit, isLimited } from "./rate-limit";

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

  const ipKey = `apikey:fail:${clientIp(req)}`;
  if (isLimited(ipKey, 30)) return null;

  const key = await prisma.apiKey.findUnique({
    where: { keyHash: hashKey(raw.slice(0, 200)) },
    include: { user: true },
  });
  if (!key || key.revokedAt) {
    hit(ipKey, 30, 15 * 60_000);
    return null;
  }

  await prisma.apiKey.update({
    where: { id: key.id },
    data: { lastUsedAt: new Date() },
  });

  return key.user;
}
