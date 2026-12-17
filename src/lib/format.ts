export function formatBRL(centavos: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(centavos / 100);
}

export function formatBRLFromNumber(reais: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(reais);
}

export function toCentavos(reais: number): number {
  return Math.round(reais * 100);
}

export function fromCentavos(centavos: number): number {
  return centavos / 100;
}
