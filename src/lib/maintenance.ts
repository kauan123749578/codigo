/**
 * Manutenção: pausa depósitos e novos pedidos (e-mail, serviços, número) e mostra aviso no painel.
 * MAINTENANCE_MODE=0 desliga e =1 liga sem novo deploy de código; sem a variável vale MAINTENANCE_DEFAULT.
 */
const MAINTENANCE_DEFAULT = false;

export const MAINTENANCE_TITLE = "ZayonOTP em manutenção";

export const MAINTENANCE_MESSAGE =
  "Depósitos e novos pedidos estão pausados temporariamente. Nada será perdido: seu saldo, pedidos e códigos continuam salvos. Voltamos em breve.";

export const MAINTENANCE_ERROR = `${MAINTENANCE_TITLE}. ${MAINTENANCE_MESSAGE}`;

export function isMaintenance(): boolean {
  const raw = (process.env.MAINTENANCE_MODE || "").trim();
  if (raw === "0") return false;
  if (raw === "1") return true;
  return MAINTENANCE_DEFAULT;
}
