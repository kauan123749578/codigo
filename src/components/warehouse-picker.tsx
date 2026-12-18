"use client";

import {
  SELECTABLE_WAREHOUSES,
  warehouseLabel,
  warehouseStock,
  type SelectableWarehouse,
} from "@/lib/warehouses";

export type PickerWarehouse = { id: number; domain: string; stock: number };

export function WarehousePicker({
  warehouses,
  domain,
  value,
  onChange,
}: {
  warehouses: PickerWarehouse[] | null;
  domain: string;
  value: SelectableWarehouse;
  onChange: (warehouse: SelectableWarehouse) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-zinc-400">Armazém</p>
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1">
        {SELECTABLE_WAREHOUSES.map((wh) => {
          const stock = warehouses ? warehouseStock(warehouses, domain, wh) : null;
          const disabled = warehouses !== null && (stock === null || stock <= 0);
          const active = value === wh;
          return (
            <button
              key={wh}
              type="button"
              disabled={disabled}
              onClick={() => onChange(wh)}
              className={`rounded-md px-1 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                active
                  ? "border border-violet-400/40 bg-violet-500/10 font-semibold text-violet-200"
                  : "border border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              {warehouseLabel(wh)}
              <span className="block text-[10px] font-normal opacity-75">
                {!warehouses
                  ? "—"
                  : stock === null
                    ? "Não vende"
                    : stock <= 0
                      ? "Sem estoque"
                      : `${stock.toLocaleString("pt-BR")} caixas`}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[11px] text-zinc-600">
        {value === 99
          ? "Pega do armazém mais barato com estoque e troca sozinho se esgotar."
          : "Só aluga deste armazém. Sem código em até 25 minutos, reembolso de 100%."}
      </p>
    </div>
  );
}
