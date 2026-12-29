import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getProviderBalance } from "@/lib/otpgmail";
import { isStaff } from "@/lib/roles";

/** Saldo no fornecedor, separado do painel para não atrasar o resto da tela. */
export async function GET() {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) {
    return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
  }
  const balance = process.env.OTPGMAIL_API_KEY ? await getProviderBalance().catch(() => null) : null;
  return NextResponse.json({ balance });
}
