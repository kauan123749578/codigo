/** Armazéns que o cliente pode escolher: automático (99), 1 e 4. */
export const SELECTABLE_WAREHOUSES = [99, 1, 4] as const;
export type SelectableWarehouse = (typeof SELECTABLE_WAREHOUSES)[number];

type WarehouseOffer = { id: number; domain: string; stock: number };

/** Estoque do armazém para o tipo de caixa; null = armazém não vende este serviço. */
export function warehouseStock(
  warehouses: WarehouseOffer[],
  domain: string,
  warehouse: SelectableWarehouse
): number | null {
  const list = warehouses.filter((w) => w.domain === domain);
  if (warehouse === 99) return list.reduce((n, w) => n + w.stock, 0);
  const offer = list.find((w) => w.id === warehouse);
  return offer ? offer.stock : null;
}

export function warehouseLabel(warehouse: SelectableWarehouse) {
  return warehouse === 99 ? "Automático" : `Armazém ${warehouse}`;
}
