/** Papéis com acesso ao painel admin: o dono da plataforma e os admins. */
export const STAFF_ROLES = ["owner", "admin"] as const;

export function isStaff(role?: string | null) {
  return role === "owner" || role === "admin";
}

/** Caixas iCloud são exclusivas da conta do dono (site e API). */
export function canBuyIcloud(role?: string | null) {
  return role === "owner";
}

/** Tira o iCloud do catálogo que os outros usuários recebem. */
export function hideIcloud<T extends { icloud: unknown; warehouses: { domain: string }[] }>(services: T[]) {
  return services.map((s) => ({
    ...s,
    icloud: null,
    warehouses: s.warehouses.filter((w) => w.domain !== "icloud.com"),
  }));
}
