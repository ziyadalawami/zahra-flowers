import "server-only";
import Stripe from "stripe";
import { env } from "@/lib/env";
import {
  InvalidSignatureError,
  type CreateSessionInput,
  type PaymentGateway,
  type SessionInfo,
  type SessionState,
} from "./gateway";
import { SIGNATURE_TOLERANCE_SECONDS } from "./fake-signature";
import type { ProviderEvent } from "./payment-signal";

/**
 * Stripe Checkout in test mode (specs/015-card-payments research R1, R15). `env.ts` refuses live
 * keys, so this can never take real money (FR-008).
 */

/**
 * Stripe Checkout has no Arabic page (the installed SDK's `Checkout.SessionCreateParams.Locale`
 * has no `ar`, checked for research R15), so Arabic customers get `auto` (their browser's language);
 * the store's own pages around it are in Arabic.
 */
const CHECKOUT_LOCALE = { en: "en", ar: "auto" } as const;

type Metadata = Record<string, string> | null | undefined;

function fromMetadata(metadata: Metadata): { attemptId: string | null; orderId: string | null } {
  return { attemptId: metadata?.attemptId ?? null, orderId: metadata?.orderId ?? null };
}

function sessionState(session: Stripe.Checkout.Session): SessionState {
  return {
    status: session.status === "complete" ? "complete" : session.status === "expired" ? "expired" : "open",
    paid: session.payment_status === "paid",
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null),
    amountMinor: session.amount_total ?? 0,
    currency: (session.currency ?? "").toUpperCase(),
  };
}

function toProviderEvent(event: Stripe.Event): ProviderEvent {
  const base: ProviderEvent = {
    id: event.id,
    type: event.type,
    attemptId: null,
    orderId: null,
    sessionId: null,
    paymentIntentId: null,
    amountMinor: null,
    currency: null,
    failureCode: null,
    paid: false,
  };
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.expired") {
    const session = event.data.object;
    const state = sessionState(session);
    return {
      ...base,
      ...fromMetadata(session.metadata),
      sessionId: session.id,
      paymentIntentId: state.paymentIntentId,
      amountMinor: session.amount_total,
      currency: state.currency || null,
      paid: state.paid,
    };
  }
  if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object;
    const error = intent.last_payment_error;
    return {
      ...base,
      ...fromMetadata(intent.metadata),
      paymentIntentId: intent.id,
      amountMinor: intent.amount,
      currency: intent.currency.toUpperCase(),
      failureCode: error?.decline_code ?? error?.code ?? null,
    };
  }
  return base;
}

export function createStripeGateway(): PaymentGateway {
  const stripe = new Stripe(env.STRIPE_SECRET_KEY ?? "", { maxNetworkRetries: 2, timeout: 10_000 });
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET ?? "";

  return {
    provider: "STRIPE",

    async createSession(input: CreateSessionInput): Promise<SessionInfo> {
      const metadata = { orderId: input.orderId, attemptId: input.attemptId, orderNumber: input.orderNumber };
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          client_reference_id: input.orderId,
          customer_email: input.customerEmail,
          locale: CHECKOUT_LOCALE[input.locale],
          expires_at: Math.floor(input.expiresAt.getTime() / 1000),
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
          metadata,
          payment_intent_data: { metadata },
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: input.currency.toLowerCase(),
                unit_amount: input.amountMinor,
                product_data: { name: input.productName },
              },
            },
          ],
        },
        { idempotencyKey: input.attemptId },
      );
      if (!session.url) throw new Error("Stripe returned a session without a URL");
      return { sessionId: session.id, url: session.url };
    },

    async retrieveSession(sessionId: string): Promise<SessionState> {
      return sessionState(await stripe.checkout.sessions.retrieve(sessionId));
    },

    async expireSession(sessionId: string): Promise<SessionState> {
      try {
        return sessionState(await stripe.checkout.sessions.expire(sessionId));
      } catch (error) {
        // Already complete or already expired: Stripe refuses, and the session's state says which.
        if (error instanceof Stripe.errors.StripeInvalidRequestError) {
          return sessionState(await stripe.checkout.sessions.retrieve(sessionId));
        }
        throw error;
      }
    },

    parseWebhook(rawBody: string, headers: Headers): ProviderEvent {
      const signature = headers.get("stripe-signature");
      if (!signature) throw new InvalidSignatureError();
      try {
        return toProviderEvent(
          stripe.webhooks.constructEvent(rawBody, signature, webhookSecret, SIGNATURE_TOLERANCE_SECONDS),
        );
      } catch (error) {
        if (error instanceof Stripe.errors.StripeSignatureVerificationError) throw new InvalidSignatureError();
        throw error;
      }
    },
  };
}
