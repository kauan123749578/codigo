export type PricingConfig = {
  markupPercent: number;
  vndToBrlRate: number; // VND por 1 BRL
};

export type SalePricingConfig = {
  vndToBrlRate: number;
  emailMarkupPercent: number;
  emailMinBrl: number;
  smsMarkupPercent: number;
  smsMinBrl: number;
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

/** Custo + margem, arredondado para cima em múltiplos de 10 centavos, nunca abaixo do mínimo. */
function salePrice(priceVnd: number, rate: number, markupPercent: number, minCentavos: number) {
  if (!rate || rate <= 0) throw new Error("Taxa VND/BRL inválida");
  const centavos = (priceVnd / rate) * (1 + markupPercent / 100) * 100;
  return Math.max(minCentavos, Math.ceil(centavos / 10) * 10);
}

export function emailPriceCentavos(priceVnd: number, config: SalePricingConfig) {
  return salePrice(priceVnd, config.vndToBrlRate, config.emailMarkupPercent, config.emailMinBrl);
}

export function smsPriceCentavos(priceVnd: number, config: SalePricingConfig) {
  return salePrice(priceVnd, config.vndToBrlRate, config.smsMarkupPercent, config.smsMinBrl);
}

export function brlCentavosToReais(centavos: number): number {
  return centavos / 100;
}
