import { prisma } from "./prisma";
import { hit } from "./rate-limit";
import { sendPush } from "./push";

const ATTEMPT_WINDOW_MS = 15 * 60_000;
const ALERT_COOLDOWN_MS = 30 * 60_000;
const ALERT_AFTER_FAILS = 5;
const ALERT_AFTER_STAFF_FAILS = 3;
const LOGIN_ALERT_COOLDOWN_MS = 6 * 60 * 60_000;

type Track = { emails: Set<string>; count: number; firstAt: number; userAgent: string };
const globalTracks = globalThis as unknown as { __loginTracks?: Map<string, Track> };
const tracks = (globalTracks.__loginTracks ??= new Map<string, Track>());

const STAFF_ROLES = ["owner", "admin"];

function clip(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function when(date = new Date()) {
  return date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

async function notifyStaff(title: string, body: string) {
  const staff = await prisma.user.findMany({ where: { role: { in: STAFF_ROLES } }, select: { id: true } });
  if (staff.length === 0) return;
  await prisma.notification.createMany({
    data: staff.map((u) => ({ userId: u.id, kind: "system", title, body })),
  });
  await sendPush(
    staff.map((u) => u.id),
    { title, body, url: "/app", tag: "security" }
  ).catch((e) => console.error("[security] push", e));
  console.warn(`[security] ${title} — ${body.replace(/\n/g, " | ")}`);
}

/** Registra login errado e avisa dono/admin quando um IP insiste (ou mira uma conta da equipe). */
export async function reportFailedLogin(input: { ip: string; email: string; userAgent: string; targetRole?: string | null }) {
  const now = Date.now();
  for (const [k, t] of tracks) if (now - t.firstAt > ATTEMPT_WINDOW_MS) tracks.delete(k);

  let track = tracks.get(input.ip);
  if (!track) {
    track = { emails: new Set(), count: 0, firstAt: now, userAgent: input.userAgent };
    tracks.set(input.ip, track);
  }
  track.count++;
  if (track.emails.size < 20) track.emails.add(input.email);
  track.userAgent = input.userAgent || track.userAgent;

  const staffTarget = !!input.targetRole && STAFF_ROLES.includes(input.targetRole);
  const threshold = staffTarget ? ALERT_AFTER_STAFF_FAILS : ALERT_AFTER_FAILS;
  if (track.count < threshold) return;
  if (!hit(`alert:login:${input.ip}`, 1, ALERT_COOLDOWN_MS).ok) return;
  // ataque com muitos IPs: no máximo 20 alertas por hora para não lotar as notificações
  if (!hit("alert:login:global", 20, 60 * 60_000).ok) return;

  const title = staffTarget ? "⚠️ Tentativa de invasão no painel" : "⚠️ Possível ataque de força bruta";
  const body = [
    `IP: ${input.ip}`,
    `Tentativas erradas: ${track.count} em ${Math.max(1, Math.round((now - track.firstAt) / 60_000))} min`,
    `E-mails tentados: ${clip([...track.emails].join(", "), 300)}`,
    staffTarget ? `Alvo: conta ${input.targetRole === "owner" ? "do dono" : "de admin"}` : null,
    `Navegador: ${clip(track.userAgent || "desconhecido", 160)}`,
    `Quando: ${when()}`,
    `Localização do IP: https://ipinfo.io/${encodeURIComponent(input.ip)}`,
    "O IP já está bloqueado temporariamente pelo limite de tentativas.",
  ]
    .filter(Boolean)
    .join("\n");

  await notifyStaff(title, body).catch((e) => console.error("[security] alerta", e));
}

/** Avisa a equipe quando uma conta de dono/admin entra de um IP novo. */
export async function reportStaffLogin(input: { userId: string; email: string; role: string; ip: string; userAgent: string }) {
  if (!STAFF_ROLES.includes(input.role)) return;
  if (!hit(`alert:staff-login:${input.userId}:${input.ip}`, 1, LOGIN_ALERT_COOLDOWN_MS).ok) return;
  const body = [
    `Conta: ${input.email} (${input.role === "owner" ? "dono" : "admin"})`,
    `IP: ${input.ip}`,
    `Navegador: ${clip(input.userAgent || "desconhecido", 160)}`,
    `Quando: ${when()}`,
    `Localização do IP: https://ipinfo.io/${encodeURIComponent(input.ip)}`,
    "Não foi você? Troque a senha da conta agora.",
  ].join("\n");
  await notifyStaff("🔐 Login no painel", body).catch((e) => console.error("[security] alerta", e));
}
