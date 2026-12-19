/** Papéis com acesso ao painel admin: o dono da plataforma e os admins. */
export const STAFF_ROLES = ["owner", "admin"] as const;

export function isStaff(role?: string | null) {
  return role === "owner" || role === "admin";
}
