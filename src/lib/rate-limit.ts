/**
 * Rate limit em memória (janela fixa). O app roda em uma única instância no Railway;
 * com várias instâncias cada uma conta separado, o que ainda limita força bruta.
 */
type Bucket = { count: number; resetAt: number };

const globalStore = globalThis as unknown as { __rateLimit?: Map<string, Bucket> };
const store = (globalStore.__rateLimit ??= new Map<string, Bucket>());
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of store) if (bucket.resetAt <= now) store.delete(key);
}

/** Conta uma tentativa. Retorna ok=false quando o limite da janela foi atingido. */
export function hit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  sweep(now);
  let bucket = store.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    store.set(key, bucket);
  }
  bucket.count++;
  return {
    ok: bucket.count <= limit,
    retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

/** Só consulta, sem contar tentativa. */
export function isLimited(key: string, limit: number) {
  const bucket = store.get(key);
  return !!bucket && bucket.resetAt > Date.now() && bucket.count >= limit;
}

export function reset(key: string) {
  store.delete(key);
}

/** IP do cliente atrás do proxy do Railway (x-real-ip é definido pelo proxy, não pelo cliente). */
export function clientIp(req: Request | { headers: Headers }) {
  const h = req.headers;
  const real = h.get("x-real-ip");
  if (real) return real.trim();
  const fwd = h.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return "unknown";
}

export function tooMany(retryAfterSec: number, message = "Muitas tentativas. Tente de novo em alguns minutos.") {
  return new Response(JSON.stringify({ error: message }), {
    status: 429,
    headers: { "Content-Type": "application/json", "Retry-After": String(retryAfterSec) },
  });
}
