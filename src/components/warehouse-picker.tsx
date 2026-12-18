"use client";

import { formatBRL } from "@/lib/format";
import {
  SELECTABLE_WAREHOUSES,
  warehouseCodes,
  warehouseLabel,
  warehousePrice,
  warehouseStock,
  type SelectableWarehouse,
} from "@/lib/warehouses";

export type PickerWarehouse = {
  id: number;
  domain: string;
  stock: number;
  priceBrlCentavos: number;
  codes: string;
};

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
      <div className="space-y-1.5">
        {SELECTABLE_WAREHOUSES.map((wh) => {
          const stock = warehouses ? warehouseStock(warehouses, domain, wh) : null;
          const price = warehouses ? warehousePrice(warehouses, domain, wh) : null;
          const disabled = warehouses !== null && (stock === null || stock <= 0);
          const active = value === wh && !disabled;
          return (
            <button
              key={wh}
              type="button"
              disabled={disabled}
              onClick={() => onChange(wh)}
              className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                active
                  ? "border-violet-400/50 bg-violet-500/10"
                  : "border-white/10 bg-white/[0.03] hover:border-white/20"
              }`}
            >
              <span className="min-w-0">
                <span
                  className={`block truncate text-[13px] font-semibold ${active ? "text-violet-200" : "text-zinc-200"}`}
                >
                  {warehouseLabel(wh)}
                  <span className="font-normal text-zinc-500">
                    {" · "}
                    {!warehouses
                      ? "…"
                      : stock === null
                        ? "Não vende"
                        : stock <= 0
                          ? "Esgotado"
                          : `${stock.toLocaleString("pt-BR")} em estoque`}
                  </span>
                </span>
              </span>
              <span
                className={`shrink-0 text-[13px] font-semibold tabular-nums ${active ? "text-violet-200" : "text-zinc-300"}`}
              >
                {price != null && stock !== null ? formatBRL(price) : "—"}
              </span>
            </button>
          );
        })}
      </div>
      {value === 99 && (
        <p className="mt-1.5 text-[11px] leading-snug text-zinc-500">
          Tenta do armazém mais barato ao mais caro e troca sozinho se esgotar.
        </p>
      )}
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="text-zinc-500">Códigos OTP</span>
        <span className="font-semibold text-zinc-200">
          {warehouses ? warehouseCodes(warehouses, domain, value) : "—"}
        </span>
      </div>
    </div>
  );
}
