import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { cancelUserPhoneOrder } from "@/lib/phone-orders";
import { OtpGmailError } from "@/lib/otpgmail-shop";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { id } = await params;
  try {
    const result = await cancelUserPhoneOrder(session.user.id, id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof OtpGmailError && e.code === "PHONE_CANCEL_TOO_EARLY") {
      return NextResponse.json({
        ok: true,
        scheduled: true,
        message: "Número muito novo — o cancelamento e o reembolso acontecem sozinhos em instantes.",
      });
    }
    if (e instanceof OtpGmailError) {
      return NextResponse.json({ error: e.message }, { status: e.status || 502 });
    }
    throw e;
  }
}
