import { getCatalogServices } from "@/lib/services-catalog";
import { apiOk, isApiUser, requireApiUser } from "@/lib/api-v1";
import { canBuyIcloud, hideIcloud } from "@/lib/roles";

export async function GET(req: Request) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const catalog = await getCatalogServices();
  const services = canBuyIcloud(user.role) ? catalog : hideIcloud(catalog);
  return apiOk(
    services.map((s) => ({
      code: s.code,
      name: s.name,
      price: s.gmail.priceBrlCentavos / 100,
      stock: s.gmail.stock,
      currency: "BRL",
      icloud: s.icloud
        ? {
            price: s.icloud.priceBrlCentavos / 100,
            stock: s.icloud.stock,
          }
        : null,
      offers: s.warehouses.map((w) => ({
        warehouse: w.id,
        domain: w.domain,
        price: w.priceBrlCentavos / 100,
        stock: w.stock,
        isDefault: Boolean(w.isDefault),
      })),
    }))
  );
}
