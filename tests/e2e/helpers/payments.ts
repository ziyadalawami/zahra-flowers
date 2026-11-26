import { randomUUID } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";
import { signFakeEvent, FAKE_SIGNATURE_HEADER } from "../../../src/lib/payments/fake-signature";
import { continueToReview, customerWithCart, fillCheckoutDetails, waitForHydration } from "./checkout";
import { E2E_CRON_SECRET, E2E_PAYMENT_WEBHOOK_SECRET } from "./payment-secrets";
import { expect, sql } from "./users";

// specs/015-card-payments tasks T022: placing card orders, driving the fake gateway, and
// checking payment state in the database.

export const LINES: [string, number][] = [["sunset-tulips", 1]];

/** A logged-in customer on the review page with one product in the cart. */
export async function customerOnReview(
  page: Page,
  { locale = "en", recipientIsBuyer = false }: { locale?: "en" | "ar"; recipientIsBuyer?: boolean } = {},
): Promise<{ email: string; name: string }> {
  const account = await customerWithCart(page, LINES, locale);
  await page.goto(`/${locale}/checkout`);
  await fillCheckoutDetails(page);
  if (recipientIsBuyer) await page.locator('input[name="recipientIsBuyer"]').check();
  await continueToReview(page, locale);
  return account;
}

export async function chooseCard(page: Page): Promise<void> {
  await page.locator('input[name="paymentMethod"][value="CARD"]').check();
}

/**
 * Chooses card and presses "Place order and pay"; waits for the fake gateway and returns its
 * session id and the order number it shows.
 */
export async function placeCardOrder(page: Page, locale: "en" | "ar" = "en"): Promise<{ sessionId: string; orderNumber: string }> {
  await chooseCard(page);
  await page.locator('[data-slot="place-order"] button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/payments/test-gateway/fake_cs_[^/?]+$`));
  const sessionId = new URL(page.url()).pathname.split("/").pop() ?? "";
  const shown = (await page.locator('[data-slot="test-gateway-order"]').textContent()) ?? "";
  return { sessionId, orderNumber: shown.replace(/[^0-9A-Z]/g, "") };
}

const GATEWAY_BUTTON = { pay: "pay", decline: "decline", cancel: "cancel" } as const;

/** Presses one of the fake gateway's buttons. */
export async function payOnFakeGateway(page: Page, action: keyof typeof GATEWAY_BUTTON): Promise<void> {
  await waitForHydration(page);
  await page.locator(`[data-slot="test-gateway-form"] button[value="${GATEWAY_BUTTON[action]}"]`).click();
}

export type FakeEvent = {
  id?: string;
  type: "checkout.session.completed" | "checkout.session.expired" | "payment_intent.payment_failed";
  attemptId: string;
  orderId: string;
  sessionId: string;
  amountMinor: number;
  currency: string;
  paid?: boolean;
  failureCode?: string | null;
};

/** Posts a signed fake event to the webhook, as the fake gateway would; returns the HTTP status. */
export async function postFakeWebhook(
  request: APIRequestContext,
  event: FakeEvent,
  { secret = E2E_PAYMENT_WEBHOOK_SECRET, timestamp = Math.floor(Date.now() / 1000) }: { secret?: string; timestamp?: number } = {},
): Promise<number> {
  const body = JSON.stringify({
    id: event.id ?? `fake_evt_${randomUUID()}`,
    type: event.type,
    attemptId: event.attemptId,
    orderId: event.orderId,
    sessionId: event.sessionId,
    paymentIntentId: `fake_pi_${event.attemptId}`,
    amountMinor: event.amountMinor,
    currency: event.currency,
    failureCode: event.failureCode ?? null,
    paid: event.paid ?? event.type === "checkout.session.completed",
  });
  const response = await request.post("/api/payments/webhook", {
    data: body,
    headers: { "content-type": "application/json", [FAKE_SIGNATURE_HEADER]: signFakeEvent(body, secret, timestamp) },
  });
  return response.status();
}

/**
 * Posts `body` as it is to the webhook, signed correctly or not at all; returns the HTTP status.
 * For bodies a real provider never sends (specs/020-roles-security-hardening FR-027).
 */
export async function postRawWebhook(request: APIRequestContext, body: string, { signed }: { signed: boolean }): Promise<number> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (signed) headers[FAKE_SIGNATURE_HEADER] = signFakeEvent(body, E2E_PAYMENT_WEBHOOK_SECRET, Math.floor(Date.now() / 1000));
  const response = await request.post("/api/payments/webhook", { data: body, headers });
  return response.status();
}

/** Calls the expiry route as Vercel Cron would. */
export async function runExpiry(request: APIRequestContext, secret: string | null = E2E_CRON_SECRET): Promise<number> {
  const response = await request.get("/api/payments/expire", {
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });
  return response.status();
}

export type PaymentRow = {
  id: string;
  status: string;
  payment_method: string;
  payment_status: string;
  paid_at: Date | null;
  payment_deadline: Date | null;
  payment_reference: string | null;
  refund_state: string;
  stock_held: boolean;
  total_minor: number;
  currency: string;
  attempts: { id: string; status: string; session_id: string | null; failure_code: string | null }[];
};

export async function findPayment(orderNumber: string): Promise<PaymentRow> {
  const [order] = await sql<Omit<PaymentRow, "attempts">>(
    `select id, status::text as status, payment_method::text as payment_method, payment_status::text as payment_status,
            paid_at, payment_deadline, payment_reference, refund_state::text as refund_state, stock_held,
            total_minor, currency
       from orders where order_number = $1`,
    [orderNumber],
  );
  if (!order) throw new Error(`No order ${orderNumber}`);
  const attempts = await sql<PaymentRow["attempts"][number]>(
    `select id, status::text as status, session_id, failure_code
       from payment_attempts where order_id = $1 order by created_at`,
    [order.id],
  );
  return { ...order, attempts };
}

/** Moves an unpaid card order's deadline into the past (arranging an expiry). */
export async function makeOverdue(orderNumber: string): Promise<void> {
  await sql("update orders set payment_deadline = now() - interval '1 minute' where order_number = $1", [orderNumber]);
}
