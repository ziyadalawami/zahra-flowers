"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { getSession } from "@/lib/auth/session";
import { readCartSummary } from "@/lib/cart/cart-store";
import { loginHref } from "@/lib/checkout/access";
import type { CheckoutActionState, CheckoutFormError } from "@/lib/checkout/action-state";
import {
  CHECKOUT_FIELDS,
  checkoutDetailsSchema,
  toCheckoutFieldErrors,
  type CheckoutField,
} from "@/lib/checkout/checkout-schema";
import { deliveryWindow, isDeliveryDateAllowed } from "@/lib/checkout/delivery-date";
import { logCheckoutEvent } from "@/lib/checkout/log";
import { parseReviewedCart } from "@/lib/checkout/order-rules";
import { placeOrder, saveDraft } from "@/lib/checkout/order-store";
import { env } from "@/lib/env";

/**
 * Checkout steps (specs/007-checkout contracts/routes.md "Server Actions", research R1, R5, R7).
 * Both are passed straight to `useActionState`, so they work without JavaScript. The locale comes
 * in a hidden field (never `.bind()`), the user only from the session: forms never send a user id,
 * price, total or order number. Success is a redirect; errors come back as state.
 */

const checkoutKeySchema = z.uuid();

function failure(state: Omit<Extract<CheckoutActionState, { status: "error" }>, "status" | "nonce">): CheckoutActionState {
  return { status: "error", nonce: randomUUID(), ...state };
}

function formValues(formData: FormData): Partial<Record<CheckoutField, string>> {
  const values: Partial<Record<CheckoutField, string>> = {};
  for (const field of CHECKOUT_FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value;
  }
  return values;
}

function unexpected(action: string, error: unknown, userId?: string): CheckoutActionState {
  logCheckoutEvent("unexpected error", { userId, reason: `${action}:${describeError(error)}` });
  return failure({ formError: "unexpected" });
}

async function requireSessionFor(locale: AppLocale, returnPath: string) {
  const session = await getSession();
  if (!session) {
    // Session expired mid-checkout (spec US2 scenario 4): log in, then come back.
    redirect({ href: loginHref(locale, returnPath, "checkout"), locale });
  }
  return session;
}

/** Step 1: validate the details and save them as the draft, then show the summary (FR-005–FR-012). */
export async function saveCheckoutDetailsAction(
  _previous: CheckoutActionState,
  formData: FormData,
): Promise<CheckoutActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure({ formError: "unexpected" });

  const session = await requireSessionFor(locale, "/checkout");
  if (!session) return failure({ formError: "unexpected" });
  const userId = session.user.id;
  const values = formValues(formData);

  // "I'm the recipient" with an empty name uses the account name, so it works without JavaScript (FR-006).
  const input: Record<string, FormDataEntryValue | null> = Object.fromEntries(CHECKOUT_FIELDS.map((field) => [field, formData.get(field)]));
  const name = input.recipientName;
  if (input.recipientIsBuyer === "on" && (typeof name !== "string" || name.trim() === "")) {
    input.recipientName = session.user.name;
    values.recipientName = session.user.name;
  }

  const parsed = checkoutDetailsSchema.safeParse(input);
  const fieldErrors = parsed.success ? {} : toCheckoutFieldErrors(parsed.error);
  if (parsed.success) {
    const window = deliveryWindow(new Date(), env.STORE_TIME_ZONE);
    if (!isDeliveryDateAllowed(parsed.data.deliveryDate, window)) {
      fieldErrors.deliveryDate = "dateOutOfRange";
    }
  }
  if (!parsed.success || Object.keys(fieldErrors).length > 0) {
    return failure({ fieldErrors, values });
  }

  try {
    const { totalQuantity } = await readCartSummary({ kind: "user", userId });
    if (totalQuantity === 0) {
      return failure({ formError: "cartEmpty", values });
    }
    await saveDraft(userId, parsed.data);
  } catch (error) {
    logCheckoutEvent("unexpected error", { userId, reason: `saveDetails:${describeError(error)}` });
    return failure({ formError: "unexpected", values });
  }

  redirect({ href: "/checkout/review", locale });
  return failure({ formError: "unexpected" });
}

/** Step 2: place the order (FR-015a, FR-018–FR-021). */
export async function placeOrderAction(
  _previous: CheckoutActionState,
  formData: FormData,
): Promise<CheckoutActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure({ formError: "unexpected" });

  const session = await requireSessionFor(locale, "/checkout/review");
  if (!session) return failure({ formError: "unexpected" });
  const userId = session.user.id;

  if (formData.get("codConfirmed") !== "on") {
    return failure({ formError: "confirmationRequired" });
  }

  const checkoutKey = checkoutKeySchema.safeParse(formData.get("checkoutKey"));
  const reviewed = parseReviewedCart(formData.get("reviewedLines"));
  if (!checkoutKey.success || !reviewed) {
    // A malformed snapshot can only mean the summary is out of date: show it again.
    refresh();
    return failure({ formError: "cartChanged", changes: { removed: [], added: [], quantityChanged: [], priceChanged: [] } });
  }

  let orderNumber: string;
  try {
    const result = await placeOrder({ userId, locale, checkoutKey: checkoutKey.data, reviewed, now: new Date() });
    if (!result.ok) {
      if (result.error === "draftMissing") {
        redirect({ href: "/checkout", locale });
        return failure({ formError: "unexpected" });
      }
      logCheckoutEvent("order refused", { userId, reason: result.error });
      if (result.error === "cartChanged") {
        refresh();
        return failure({ formError: "cartChanged", changes: result.changes });
      }
      const formError: CheckoutFormError = result.error;
      return failure({ formError });
    }
    if (!result.repeated) {
      logCheckoutEvent("order placed", { userId, orderId: result.orderId, orderNumber: result.orderNumber });
    }
    orderNumber = result.orderNumber;
  } catch (error) {
    if (isRedirect(error)) throw error;
    return unexpected("placeOrder", error, userId);
  }

  redirect({ href: { pathname: `/orders/${orderNumber}`, query: { placed: "1" } }, locale });
  return failure({ formError: "unexpected" });
}

/** `redirect()` works by throwing; let it through the catch block. */
function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}
