import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getCatalogServices } from "@/lib/services-catalog";
import { stripCost } from "@/lib/strip-cost";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const services = await getCatalogServices();
  return NextResponse.json({ services: stripCost(services) });
}
