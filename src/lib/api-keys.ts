import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { prisma } from "./prisma";

function cipherKey() {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET não configurado");
  return createHash("sha256").update(`api-key:${secret}`).digest();
}

export function hashApiKey(key: string) {
  return createHash("sha256").update(key).digest("hex");
}

function encrypt(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decryptApiKey(payload: string | null) {
  if (!payload) return null;
  try {
    const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64"));
    const decipher = createDecipheriv("aes-256-gcm", cipherKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export async function createApiKey(userId: string, name: string) {
  const raw = `mf_${randomBytes(24).toString("hex")}`;
  const key = await prisma.apiKey.create({
    data: {
      userId,
      name,
      keyHash: hashApiKey(raw),
      keyPrefix: raw.slice(0, 10),
      keyEncrypted: encrypt(raw),
    },
  });
  return { key, raw };
}
