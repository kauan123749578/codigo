import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getCatalogServices } from "@/lib/services-catalog";
import { stripCost } from "@/lib/strip-cost";
import { canBuyIcloud, hideIcloud } from "@/lib/roles";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const services = await getCatalogServices();
  const canIcloud = canBuyIcloud(session.user.role);
  return NextResponse.json({
    services: stripCost(canIcloud ? services : hideIcloud(services)),
    canIcloud,
  });
}
