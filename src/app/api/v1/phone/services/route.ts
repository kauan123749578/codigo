import { apiErr, apiOk, isApiUser, requireApiUser } from "@/lib/api-v1";
import { getAppConfig } from "@/lib/config";
import { getPhoneCountries, getPhoneProviders, getPhoneServices } from "@/lib/otpgmail-shop";
import { smsPriceCentavos } from "@/lib/pricing";

/**
 * Sem parâmetros: lista serviços SMS.
 * ?service=wa: países disponíveis para o serviço.
 * ?service=wa&country=BR: opções (provedores) daquele país.
 */
export async function GET(req: Request) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const url = new URL(req.url);
  const service = url.searchParams.get("service")?.trim();
  const country = url.searchParams.get("country")?.trim().toUpperCase();
  const q = url.searchParams.get("q")?.trim() || undefined;
  const config = await getAppConfig();
  const brl = (vnd: number) => smsPriceCentavos(vnd, config) / 100;

  try {
    if (service && country) {
      const providers = await getPhoneProviders(service, country);
      return apiOk(
        providers.map((p) => ({ provider: p.key, price: brl(p.priceVnd), stock: p.stock, currency: "BRL" }))
      );
    }

    if (service) {
      const data = await getPhoneCountries(service);
      return apiOk({
        service: { code: data.service.code, name: data.service.name },
        countries: data.countries.map((c) => ({
          country: c.iso,
          name: c.name,
          callingCode: c.callingCode ?? null,
          virtual: Boolean(c.virtual),
          price: brl(c.priceVnd),
          stock: c.stock,
          currency: "BRL",
        })),
      });
    }

    const services = await getPhoneServices(q);
    return apiOk(
      services.map((s) => ({
        code: s.code,
        name: s.name,
        fromPrice: s.fromPriceVnd ? brl(s.fromPriceVnd) : null,
        fromCountry: s.fromIso,
        countries: s.countries,
        currency: "BRL",
      }))
    );
  } catch (e) {
    return apiErr("PROVIDER_ERROR", 502, {
      message: e instanceof Error ? e.message : "Erro no fornecedor",
      retryable: true,
      retryAfterSec: 5,
    });
  }
}
