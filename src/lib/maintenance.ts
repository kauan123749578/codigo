/**
 * Manutenção: pausa depósitos e novos pedidos (e-mail, lote, número) e mostra aviso no painel.
 * MAINTENANCE_MODE=0 desliga e =1 liga sem novo deploy de código; sem a variável vale MAINTENANCE_DEFAULT.
 */
const MAINTENANCE_DEFAULT = true;

export const MAINTENANCE_MESSAGE =
  "A ZayonOTP está em manutenção. Depósitos e novos pedidos estão pausados temporariamente — seu saldo está seguro. Voltamos em breve.";

export function isMaintenance(): boolean {
  const raw = (process.env.MAINTENANCE_MODE || "").trim();
  if (raw === "0") return false;
  if (raw === "1") return true;
  return MAINTENANCE_DEFAULT;
}
