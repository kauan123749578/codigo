import { apiErr, apiOk, isApiUser, requireApiUser } from "@/lib/api-v1";
import { findUserPhoneOrder, serializePhoneOrder } from "@/lib/phone-api";
import { cancelUserPhoneOrder } from "@/lib/phone-orders";

type Params = { params: Promise<{ id: string }> };

/** Cancela um número que ainda não recebeu SMS (reembolso 100%). */
export async function POST(req: Request, { params }: Params) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const { id } = await params;
  const result = await cancelUserPhoneOrder(user.id, id);
  if ("error" in result && result.error) {
    return apiErr(result.status === 404 ? "NOT_FOUND" : "ORDER_NOT_CANCELLABLE", result.status ?? 409, {
      message: result.error,
    });
  }

  const order = await findUserPhoneOrder(user.id, id);
  return apiOk({ ...(order ? serializePhoneOrder(order) : { orderId: id }), scheduled: Boolean(result.scheduled) });
}
