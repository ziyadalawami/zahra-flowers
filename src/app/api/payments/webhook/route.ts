import { after } from "next/server";
import { sendOrderConfirmationEmail } from "@/lib/checkout/order-email";
import { getGateway, InvalidSignatureError } from "@/lib/payments/gateway";
import { describeError, logPaymentEvent } from "@/lib/payments/log";
import { applyProviderEvent } from "@/lib/payments/payment-store";

/**
 * Signed payment events from the provider (specs/015-card-payments contracts/payments.md
 * "POST /api/payments/webhook", research R7). Only the signature is trusted: no session, no
 * cookies. The proxy skips `/api`, so nothing rewrites the request.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const gateway = await getGateway();

  let event;
  try {
    event = gateway.parseWebhook(rawBody, request.headers);
  } catch (error) {
    if (error instanceof InvalidSignatureError) {
      logPaymentEvent("payment webhook rejected", { reason: "signature" });
      return Response.json({ error: "invalid signature" }, { status: 400 });
    }
    logPaymentEvent("payment webhook rejected", { reason: describeError(error) });
    return Response.json({ error: "invalid payload" }, { status: 400 });
  }

  try {
    const result = await applyProviderEvent(event, gateway.provider);
    if (result.outcome === "applied" && result.becamePaid) {
      // The card order's one confirmation email, once it is paid (clarification Q3, FR-020).
      const { orderId } = result;
      after(() => sendOrderConfirmationEmail(orderId));
    }
    return Response.json({ received: true });
  } catch (error) {
    // The provider retries on 5xx; a retry is harmless because events are recorded by id.
    logPaymentEvent("payment webhook failed", { eventId: event.id, eventType: event.type, reason: describeError(error) });
    return Response.json({ error: "not processed" }, { status: 500 });
  }
}
