import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { FAKE_SIGNATURE_HEADER, signFakeEvent, verifyFakeSignature } from "./fake-signature";
import { InvalidSignatureError, type PaymentGateway, type SessionState } from "./gateway";
import type { ProviderEvent } from "./payment-signal";

/**
 * The offline test gateway (specs/015-card-payments research R2). Its "sessions" are the
 * `payment_attempts` rows themselves; its payment page is `/{locale}/payments/test-gateway/{id}`,
 * and its buttons deliver signed events to the store's real webhook over HTTP, so tests run the
 * same verification and handling as Stripe events. `env.ts` refuses it in production.
 */

const SESSION_PREFIX = "fake_cs_";

const providerEventSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  attemptId: z.string().nullable(),
  orderId: z.string().nullable(),
  sessionId: z.string().nullable(),
  paymentIntentId: z.string().nullable(),
  amountMinor: z.number().int().nullable(),
  currency: z.string().nullable(),
  failureCode: z.string().nullable(),
  paid: z.boolean(),
});

function secret(): string {
  return env.PAYMENT_WEBHOOK_SECRET ?? "";
}

export function fakePaymentIntentId(attemptId: string): string {
  return `fake_pi_${attemptId}`;
}

async function readState(sessionId: string): Promise<SessionState> {
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { sessionId },
    select: { id: true, status: true, amountMinor: true, currency: true, expiresAt: true },
  });
  if (!attempt) throw new Error("Unknown fake payment session");
  const paid = attempt.status === "SUCCEEDED";
  const ended = attempt.status === "EXPIRED" || attempt.status === "CANCELLED" || attempt.expiresAt <= new Date();
  return {
    status: paid ? "complete" : ended ? "expired" : "open",
    paid,
    paymentIntentId: paid ? fakePaymentIntentId(attempt.id) : null,
    amountMinor: attempt.amountMinor,
    currency: attempt.currency,
  };
}

export const fakeGateway: PaymentGateway = {
  provider: "FAKE",

  async createSession({ attemptId, locale }) {
    const sessionId = `${SESSION_PREFIX}${attemptId}`;
    return { sessionId, url: `${env.BETTER_AUTH_URL}/${locale}/payments/test-gateway/${sessionId}` };
  },

  retrieveSession: readState,

  async expireSession(sessionId) {
    const state = await readState(sessionId);
    // The caller marks the attempt EXPIRED; a paid session stays complete, like Stripe.
    return state.status === "complete" ? state : { ...state, status: "expired" };
  },

  parseWebhook(rawBody, headers) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (!verifyFakeSignature(rawBody, headers.get(FAKE_SIGNATURE_HEADER), secret(), nowSeconds)) {
      throw new InvalidSignatureError();
    }
    const parsed = providerEventSchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) throw new InvalidSignatureError();
    return parsed.data;
  },
};

/** Delivers a signed event to the store's own webhook, as Stripe would. Returns the HTTP status. */
export async function sendFakeEvent(event: ProviderEvent): Promise<number> {
  const body = JSON.stringify(event);
  const response = await fetch(`${env.BETTER_AUTH_URL}/api/payments/webhook`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [FAKE_SIGNATURE_HEADER]: signFakeEvent(body, secret(), Math.floor(Date.now() / 1000)),
    },
    body,
    cache: "no-store",
  });
  return response.status;
}
