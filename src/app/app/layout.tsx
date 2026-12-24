import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/app-shell";
import { isMaintenance, MAINTENANCE_MESSAGE } from "@/lib/maintenance";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const userId = session.user.id;

  const [wallet, pendingOrders, inboxCount] = await Promise.all([
    prisma.wallet.findUnique({
      where: { userId },
      select: { balance: true },
    }),
    prisma.order.count({
      where: { userId, status: "waiting_code" },
    }),
    // Conta pedidos com OTP sem puxar 200 otpJson pro Node
    prisma.order.count({
      where: {
        userId,
        NOT: { otpJson: "[]" },
      },
    }),
  ]);

  return (
    <AppShell
      balance={wallet?.balance ?? 0}
      pendingOrders={pendingOrders}
      inboxCount={inboxCount}
      maintenanceMessage={isMaintenance() ? MAINTENANCE_MESSAGE : null}
    >
      {children}
    </AppShell>
  );
}
