/** Armazéns que o cliente pode escolher: automático (99) e 1–4. */
export const SELECTABLE_WAREHOUSES = [99, 1, 2, 3, 4] as const;
export type SelectableWarehouse = (typeof SELECTABLE_WAREHOUSES)[number];

export function isSelectableWarehouse(n: number): n is SelectableWarehouse {
  return (SELECTABLE_WAREHOUSES as readonly number[]).includes(n);
}

type WarehouseOffer = {
  id: number;
  domain: string;
  stock: number;
  priceBrlCentavos?: number;
  codes?: string;
};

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

/**
 * Preço de venda do armazém. O automático pode cair em qualquer armazém com estoque,
 * então cobra o do mais caro deles para nunca vender abaixo do custo.
 */
export function warehousePrice(
  warehouses: WarehouseOffer[],
  domain: string,
  warehouse: SelectableWarehouse
): number | null {
  const list = warehouses.filter((w) => w.domain === domain && w.priceBrlCentavos != null);
  if (warehouse !== 99) return list.find((w) => w.id === warehouse)?.priceBrlCentavos ?? null;
  const pool = list.some((w) => w.stock > 0) ? list.filter((w) => w.stock > 0) : list;
  if (pool.length === 0) return null;
  return Math.max(...pool.map((w) => w.priceBrlCentavos!));
}

export function warehouseCodes(
  warehouses: WarehouseOffer[],
  domain: string,
  warehouse: SelectableWarehouse
) {
  if (warehouse === 99) return "Depende do armazém";
  return warehouses.find((w) => w.domain === domain && w.id === warehouse)?.codes ?? "—";
}

export function warehouseLabel(warehouse: SelectableWarehouse) {
  return warehouse === 99 ? "Automático" : `Armazém ${warehouse}`;
}
