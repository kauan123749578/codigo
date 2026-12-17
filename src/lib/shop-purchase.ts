import { prisma } from "./prisma";
import { debitWallet } from "./wallet";

export async function chargeAndRecordShopOrder(input: {
  userId: string;
  kind: "lote" | "mailshop" | "proxy" | "phone";
  title: string;
  quantity: number;
  priceBrl: number;
  costVnd: number;
  idempotencyKey: string;
  providerOrderId?: string | null;
  status?: string;
  payload: unknown;
}) {
  await debitWallet({
    userId: input.userId,
    amount: input.priceBrl,
    type: "purchase",
    description: input.title,
    referenceId: input.idempotencyKey,
  });

  return prisma.shopOrder.create({
    data: {
      userId: input.userId,
      kind: input.kind,
      title: input.title,
      quantity: input.quantity,
      priceBrl: input.priceBrl,
      costVnd: input.costVnd,
      idempotencyKey: input.idempotencyKey,
      providerOrderId: input.providerOrderId ?? null,
      status: input.status ?? "completed",
      payloadJson: JSON.stringify(input.payload ?? {}),
    },
  });
}
