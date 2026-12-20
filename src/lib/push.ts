import webpush from "web-push";
import { prisma } from "./prisma";

let configured: boolean | null = null;

export function vapidPublicKey() {
  return process.env.VAPID_PUBLIC_KEY || "";
}

export function hasPush() {
  if (configured !== null) return configured;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:suporte@zayonotp.com", pub, priv);
    configured = true;
  } catch (e) {
    console.error("[push] chaves VAPID inválidas", e);
    configured = false;
  }
  return configured;
}

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

/** Envia push para todos os aparelhos dos usuários; remove inscrições que expiraram. */
export async function sendPush(userIds: string[], msg: PushMessage) {
  if (!hasPush() || userIds.length === 0) return;
  const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } });
  const payload = JSON.stringify({
    title: msg.title.slice(0, 120),
    body: msg.body.slice(0, 600),
    url: msg.url || "/app",
    tag: msg.tag,
  });
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 60 * 60, urgency: "high" }
        );
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          console.warn("[push] inscrição expirada removida", status);
          await prisma.pushSubscription.deleteMany({ where: { id: s.id } }).catch(() => {});
        } else {
          console.error("[push] falha ao enviar", status ?? e);
        }
      }
    })
  );
}
