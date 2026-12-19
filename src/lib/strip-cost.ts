const COST_KEYS = new Set(["priceVnd", "fromPriceVnd", "costVnd", "refundVnd"]);

/** Remove (em profundidade) os campos de custo do fornecedor antes de mandar ao cliente. */
export function stripCost<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripCost) as T;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (!COST_KEYS.has(k)) out[k] = stripCost(v);
    }
    return out as T;
  }
  return value;
}
