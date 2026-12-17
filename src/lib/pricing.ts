export type PricingConfig = {
  markupPercent: number;
  vndToBrlRate: number; // VND por 1 BRL
};

/** Converte preço VND do fornecedor em centavos BRL com markup */
export function vndToBrlCentavos(
  priceVnd: number,
  config: PricingConfig
): number {
  if (!config.vndToBrlRate || config.vndToBrlRate <= 0) {
    throw new Error("Taxa VND/BRL inválida");
  }
  const brl = (priceVnd / config.vndToBrlRate) * (1 + config.markupPercent / 100);
  // Arredonda para cima em centavos (nunca vender abaixo do custo+markup)
  return Math.max(1, Math.ceil(brl * 100));
}

export function brlCentavosToReais(centavos: number): number {
  return centavos / 100;
}
