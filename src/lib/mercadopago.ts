import { MercadoPagoConfig, Payment } from "mercadopago";
import { randomUUID } from "crypto";

function getClient() {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) {
    throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurado");
  }
  return new MercadoPagoConfig({ accessToken: token });
}

export async function createPixPayment(params: {
  amountReais: number;
  description: string;
  email: string;
  externalReference: string;
}) {
  const payment = new Payment(getClient());
  const result = await payment.create({
    body: {
      transaction_amount: params.amountReais,
      description: params.description,
      payment_method_id: "pix",
      payer: {
        email: params.email,
      },
      external_reference: params.externalReference,
    },
    requestOptions: {
      idempotencyKey: randomUUID(),
    },
  });

  const tx = result.point_of_interaction?.transaction_data;

  return {
    paymentId: String(result.id),
    status: result.status || "pending",
    qrCode: tx?.qr_code || null,
    qrCodeBase64: tx?.qr_code_base64 || null,
    ticketUrl: tx?.ticket_url || null,
  };
}

export async function getPayment(paymentId: string) {
  const payment = new Payment(getClient());
  return payment.get({ id: paymentId });
}

/** Mock PIX para desenvolvimento sem token do MP */
export function createMockPixPayment(params: {
  amountReais: number;
  externalReference: string;
}) {
  const fakeCode = `00020126580014BR.GOV.BCB.PIX0136${params.externalReference}520400005303986540${params.amountReais.toFixed(2)}5802BR5925MAILFLOW PAGAMENTOS6009SAO PAULO62070503***6304ABCD`;
  return {
    paymentId: `mock_${params.externalReference}`,
    status: "pending",
    qrCode: fakeCode,
    qrCodeBase64: null as string | null,
    ticketUrl: null as string | null,
    mock: true,
  };
}
