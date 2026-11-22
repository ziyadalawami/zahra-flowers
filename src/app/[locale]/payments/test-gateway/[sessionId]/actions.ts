"use server";

import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { fakePaymentIntentId, sendFakeEvent } from "@/lib/payments/fake-gateway";
import { PROVIDER_EVENT_TYPES } from "@/lib/payments/payment-signal";

/**
 * The fake gateway's buttons (specs/015-card-payments contracts/payments.md "Fake gateway page").
 * Each one behaves like Stripe's page: "Pay" and "Decline" deliver a signed event to the store's
 * webhook over HTTP, and "Cancel" only goes back. Exists only while `PAYMENT_PROVIDER=fake`.
 */
export type FakeGatewayState = { status: "idle" | "declined" | "ended" | "error"; nonce?: string };

const intentSchema = z.enum(["pay", "decline", "cancel"]);

function answer(status: FakeGatewayState["status"]): FakeGatewayState {
  return { status, nonce: randomUUID() };
}

export async function fakeGatewayAction(_previous: FakeGatewayState, formData: FormData): Promise<FakeGatewayState> {
  if (env.PAYMENT_PROVIDER !== "fake") notFound();
  const locale = parseActionLocale(formData.get("locale"));
  const intent = intentSchema.safeParse(formData.get("intent"));
  const sessionId = formData.get("sessionId");
  if (!locale || !intent.success || typeof sessionId !== "string") return answer("error");

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { sessionId },
    select: {
      id: true,
      orderId: true,
      status: true,
      amountMinor: true,
      currency: true,
      expiresAt: true,
      order: { select: { orderNumber: true } },
    },
  });
  if (!attempt) return answer("error");
  const orderPath = `/orders/${attempt.order.orderNumber}`;

  if (intent.data === "cancel") {
    return redirect({ href: { pathname: orderPath, query: { payment: "cancelled" } }, locale });
  }
  const open = (attempt.status === "OPEN" || attempt.status === "FAILED") && attempt.expiresAt > new Date();
  if (!open) return answer("ended");

  const base = {
    id: `fake_evt_${randomUUID()}`,
    attemptId: attempt.id,
    orderId: attempt.orderId,
    sessionId,
    paymentIntentId: fakePaymentIntentId(attempt.id),
    amountMinor: attempt.amountMinor,
    currency: attempt.currency,
  };
  if (intent.data === "decline") {
    const status = await sendFakeEvent({ ...base, type: PROVIDER_EVENT_TYPES.paymentFailed, failureCode: "card_declined", paid: false });
    return answer(status === 200 ? "declined" : "error");
  }

  const status = await sendFakeEvent({ ...base, type: PROVIDER_EVENT_TYPES.sessionCompleted, failureCode: null, paid: true });
  if (status !== 200) return answer("error");
  return redirect({ href: { pathname: orderPath, query: { payment: "returned" } }, locale });
}
