import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

function unavailable() {
  return NextResponse.json(
    { error: "Venda de proxy desativada" },
    { status: 410 }
  );
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  return unavailable();
}

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  return unavailable();
}
