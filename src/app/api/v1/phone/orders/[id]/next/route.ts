import { apiErr, apiOk, isApiUser, requireApiUser } from "@/lib/api-v1";
import { findUserPhoneOrder, serializePhoneOrder } from "@/lib/phone-api";
import { requestNextPhoneCode } from "@/lib/phone-orders";

type Params = { params: Promise<{ id: string }> };

/** Pede outro SMS no mesmo número (grátis), quando canRequestNextCode=true. */
export async function POST(req: Request, { params }: Params) {
  const user = await requireApiUser(req);
  if (!isApiUser(user)) return user;

  const { id } = await params;
  const result = await requestNextPhoneCode(user.id, id);
  if ("error" in result && result.error) {
    return apiErr(result.status === 404 ? "NOT_FOUND" : "NEXT_CODE_UNAVAILABLE", result.status ?? 409, {
      message: result.error,
    });
  }

  const order = await findUserPhoneOrder(user.id, id);
  return apiOk(order ? serializePhoneOrder(order) : { orderId: id });
}
