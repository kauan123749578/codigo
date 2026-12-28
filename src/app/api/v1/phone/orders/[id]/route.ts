import { apiErr, apiOk, isApiUser, requireApiUser } from "@/lib/api-v1";
import { findUserPhoneOrder, refreshPhoneOrder, serializePhoneOrder } from "@/lib/phone-api";

type Params = { params: Promise<{ id: string }> };

/** Consulta um número e sincroniza o código SMS com o fornecedor. */
export async function GET(req: Request, { params }: Params) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const { id } = await params;
  const order = await findUserPhoneOrder(user.id, id);
  if (!order) return apiErr("NOT_FOUND", 404, { message: "Pedido não encontrado" });

  return apiOk(serializePhoneOrder(await refreshPhoneOrder(order)));
}
