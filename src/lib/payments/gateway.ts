import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { env } from "@/lib/env";
import type { ProviderEvent } from "./payment-signal";

/**
 * The payment provider seam (specs/015-card-payments research R2, contracts/payments.md
 * "Gateway interface"): Stripe Checkout in test mode, or the offline fake gateway for development
 * and e2e tests. Four methods, nothing speculative.
 */

export type CreateSessionInput = {
  attemptId: string;
  orderId: string;
  orderNumber: string;
  amountMinor: number;
  /** Upper case, like `orders.currency`. */
  currency: string;
  locale: AppLocale;
  successUrl: string;
  cancelUrl: string;
  expiresAt: Date;
  customerEmail: string;
  /** The line shown on the payment page, already translated ("Zahra Flowers order K7MQ-4T9D"). */
  productName: string;
};

export type SessionInfo = { sessionId: string; url: string };

export type SessionState = {
  status: "open" | "complete" | "expired";
  paid: boolean;
  paymentIntentId: string | null;
  amountMinor: number;
  currency: string;
};

export class InvalidSignatureError extends Error {
  constructor() {
    super("invalid payment webhook signature");
    this.name = "InvalidSignatureError";
  }
}

export interface PaymentGateway {
  readonly provider: "STRIPE" | "FAKE";
  createSession(input: CreateSessionInput): Promise<SessionInfo>;
  retrieveSession(sessionId: string): Promise<SessionState>;
  /** Ends an open session. Returns its state afterwards: "complete" when it was already paid. */
  expireSession(sessionId: string): Promise<SessionState>;
  /** Verifies the signature and normalises the event; throws InvalidSignatureError. */
  parseWebhook(rawBody: string, headers: Headers): ProviderEvent;
}

let gateway: Promise<PaymentGateway> | null = null;

/** The configured gateway, loaded once per process (the Stripe SDK only when it is used). */
export function getGateway(): Promise<PaymentGateway> {
  gateway ??=
    env.PAYMENT_PROVIDER === "stripe"
      ? import("./stripe-gateway").then((module) => module.createStripeGateway())
      : import("./fake-gateway").then((module) => module.fakeGateway);
  return gateway;
}
