"use server";

import { randomUUID } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect as redirectOutside } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { getSession } from "@/lib/auth/session";
import { deviceKey, getClientIp } from "@/lib/auth/throttle-store";
import { readCartRows, readCartSummary } from "@/lib/cart/cart-store";
import { loginHref } from "@/lib/checkout/access";
import type { CheckoutActionState, CheckoutFormError, CheckoutFormValueKey } from "@/lib/checkout/action-state";
import { createSavedAddress } from "@/lib/account/address-store";
import { logAccountEvent } from "@/lib/account/log";
import { readProfile } from "@/lib/account/profile-store";
import {
  CHECKOUT_FIELDS,
  checkoutDetailsSchema,
  type CheckoutAddressNotice,
  type CheckoutDetails,
  type CheckoutErrorKey,
  type CheckoutField,
  toCheckoutFieldErrors,
} from "@/lib/checkout/checkout-schema";
import { isDeliveryDateAllowed } from "@/lib/checkout/delivery-date";
import { dayStatus } from "@/lib/checkout/delivery-slots";
import { readDeliveryAvailability } from "@/lib/checkout/delivery-store";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { logCheckoutEvent } from "@/lib/checkout/log";
import { parseReviewedCart } from "@/lib/checkout/order-rules";
import { sendOrderConfirmationEmail } from "@/lib/checkout/order-email";
import { clearDraftSlot, placeOrder, readDraft, saveDraft } from "@/lib/checkout/order-store";
import { startPaymentAttempt } from "@/lib/payments/payment-store";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { localizeCart } from "@/lib/cart/localize-cart";
import type { CouponActionState } from "@/lib/coupons/action-state";
import { decideCouponAttempt, normalizeCouponCode } from "@/lib/coupons/coupon-rules";
import { applyCouponSchema } from "@/lib/coupons/coupon-schemas";
import {
  recentCouponFailures,
  evaluateCouponRecord,
  findCouponByCode,
  recordCouponFailure,
  setDraftCoupon,
} from "@/lib/coupons/coupon-store";
import { logCouponEvent } from "@/lib/coupons/log";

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

function formValues(formData: FormData): Partial<Record<CheckoutFormValueKey, string>> {
  const values: Partial<Record<CheckoutFormValueKey, string>> = {};
  for (const field of [...CHECKOUT_FIELDS, "addressSource", "saveAddress"] as const) {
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
  // …and an empty phone uses the profile phone (specs/009-user-profile FR-008, research R7).
  const phone = input.recipientPhone;
  if (input.recipientIsBuyer === "on" && (typeof phone !== "string" || phone.trim() === "")) {
    const profilePhone = (await readProfile(userId)).phone;
    if (profilePhone) {
      input.recipientPhone = profilePhone;
      values.recipientPhone = profilePhone;
    }
  }

  const parsed = checkoutDetailsSchema.safeParse(input);
  let fieldErrors: Partial<Record<CheckoutField, CheckoutErrorKey>> = parsed.success ? {} : toCheckoutFieldErrors(parsed.error);
  if (parsed.success) {
    try {
      fieldErrors = await deliveryFieldErrors(parsed.data);
    } catch (error) {
      return unexpected("deliveryAvailability", error, userId);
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

  // "Save to my addresses" (specs/009-user-profile FR-017, research R6): only for a new address,
  // and never a reason to stop checkout. Anything but `new` saves nothing.
  if (formData.get("addressSource") === "new" && formData.get("saveAddress") === "on") {
    const notice = await saveNewAddress(userId, parsed.data);
    redirect({ href: { pathname: "/checkout/review", query: { address: notice } }, locale });
    return failure({ formError: "unexpected" });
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
  // Lapsed card orders stop counting towards the open-order limit and free their units and slot
  // before this order is checked (specs/015-card-payments research R9).
  await sweepOverduePayments("action", { userId });

  // Card or cash on delivery (specs/015-card-payments FR-001); the cash box is required only for cash.
  const paymentMethod = paymentMethodSchema.parse(formData.get("paymentMethod") ?? undefined);
  if (paymentMethod === "CASH_ON_DELIVERY" && formData.get("codConfirmed") !== "on") {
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
  let cardOrderId: string | null = null;
  try {
    const result = await placeOrder({ userId, locale, checkoutKey: checkoutKey.data, reviewed, now: new Date(), paymentMethod });
    if (!result.ok) {
      if (result.error === "draftMissing") {
        redirect({ href: "/checkout", locale });
        return failure({ formError: "unexpected" });
      }
      logCheckoutEvent("order refused", { userId, reason: result.error });
      if (result.error === "slotUnavailable") {
        // Back to the form to choose another slot, everything else kept (012 FR-008, research R5).
        logCheckoutEvent("slot unavailable at placement", { userId, reason: result.reason });
        try {
          await clearDraftSlot(userId, checkoutKey.data);
        } catch (error) {
          logCheckoutEvent("unexpected error", { userId, reason: `clearDraftSlot:${describeError(error)}` });
        }
        const notice = { full: "slotFull", off: "slotOff", tooLate: "slotTooLate" } as const;
        redirect({ href: { pathname: "/checkout", query: { notice: notice[result.reason] } }, locale });
        return failure({ formError: "unexpected" });
      }
      if (result.error === "stockShort") {
        // The cart page shows what no longer fits; the draft is kept (specs/011-product-inventory R4).
        logCheckoutEvent("stock short at placement", { userId, productIds: result.productIds });
        redirect({ href: { pathname: "/cart", query: { notice: "stockChanged" } }, locale });
        return failure({ formError: "unexpected" });
      }
      if (result.error === "cartChanged") {
        if (result.changes.feeChanged || result.changes.slotTimesChanged) {
          logCheckoutEvent("delivery changed at placement", {
            userId,
            feeChanged: result.changes.feeChanged,
            slotTimesChanged: result.changes.slotTimesChanged,
          });
        }
        if (result.changes.couponChanged) {
          logCouponEvent("coupon changed at placement", { userId, reason: result.changes.couponChanged });
        }
        refresh();
        return failure({ formError: "cartChanged", changes: result.changes });
      }
      const formError: CheckoutFormError = result.error;
      return failure({ formError });
    }
    if (!result.repeated) {
      logCheckoutEvent("order placed", { userId, orderId: result.orderId, orderNumber: result.orderNumber });
      logCheckoutEvent("stock taken", { userId, orderId: result.orderId, productIds: result.soldOut });
      // The new order counts towards "Most popular" (specs/010-product-extras research R8).
      updateTag("popularity");
      // A product that sold out shows its label in the cached listings at once (research R10).
      if (result.soldOut.length > 0) revalidateCatalog();
      // The confirmation email goes once the response is sent, so placing the order never waits
      // for it, and a repeated "Place order" sends nothing (specs/014-order-emails FR-001, R1).
      // A card order gets it when it is paid instead (specs/015-card-payments clarification Q3).
      const orderId = result.orderId;
      if (result.paymentMethod === "CASH_ON_DELIVERY") after(() => sendOrderConfirmationEmail(orderId));
    }
    orderNumber = result.orderNumber;
    if (result.paymentMethod === "CARD") cardOrderId = result.orderId;
  } catch (error) {
    if (isRedirect(error)) throw error;
    return unexpected("placeOrder", error, userId);
  }

  if (cardOrderId) {
    // On to the provider's payment page (specs/015-card-payments research R3, R10). A repeated
    // "Place order" reuses the open session instead of starting another one.
    const started = await startPaymentAttempt({ orderId: cardOrderId, userId, locale });
    if (started.result === "redirect") {
      // An outside address: `@/i18n/navigation` only builds the store's own localized paths.
      redirectOutside(started.url);
    }
    const payment = started.result === "alreadyPaid" ? "alreadyPaid" : started.result === "expired" ? "expired" : "unavailable";
    if (started.result === "alreadyPaid" && started.becamePaid) {
      const paidOrderId = started.orderId;
      after(() => sendOrderConfirmationEmail(paidOrderId));
    }
    redirect({ href: { pathname: `/orders/${orderNumber}`, query: { payment } }, locale });
    return failure({ formError: "unexpected" });
  }

  redirect({ href: { pathname: `/orders/${orderNumber}`, query: { placed: "1" } }, locale });
  return failure({ formError: "unexpected" });
}

const paymentMethodSchema = z.enum(["CASH_ON_DELIVERY", "CARD"]).catch("CASH_ON_DELIVERY");

/**
 * Whether the chosen date and slot can be booked now (012 FR-006, FR-007): the date must be in the
 * window and have a slot left, and the chosen slot must be available on it.
 */
async function deliveryFieldErrors(details: CheckoutDetails): Promise<Partial<Record<CheckoutField, CheckoutErrorKey>>> {
  const { window, availability } = await readDeliveryAvailability({ now: new Date(), dates: [details.deliveryDate] });
  const statuses = availability[details.deliveryDate];
  if (!isDeliveryDateAllowed(details.deliveryDate, window) || !statuses) {
    return { deliveryDate: "dateOutOfRange" };
  }
  const day = dayStatus(Object.values(statuses));
  if (day === "full") return { deliveryDate: "dateFull" };
  if (day === "closed") return { deliveryDate: "dateOutOfRange" };
  const status = statuses[details.deliverySlot];
  if (status === "full") return { deliverySlot: "slotFull" };
  if (status === "off") return { deliverySlot: "slotOff" };
  if (status === "tooLate") return { deliverySlot: "slotTooLate" };
  return {};
}

/** Saves the order's recipient and address to the account; returns the review page's notice. */
async function saveNewAddress(userId: string, details: CheckoutDetails): Promise<CheckoutAddressNotice> {
  try {
    const result = await createSavedAddress(userId, {
      label: null,
      recipientName: details.recipientName,
      recipientPhone: details.recipientPhone,
      addressStreet: details.addressStreet,
      addressArea: details.addressArea,
      addressCity: details.addressCity,
      addressNotes: details.addressNotes,
    });
    if (!result.ok) {
      logAccountEvent("address limit", "failure", { userId });
      return "notSaved";
    }
    logAccountEvent("address created", "success", { userId, addressId: result.id });
    return "saved";
  } catch (error) {
    logAccountEvent("unexpected error", "failure", { userId, reason: `checkoutSaveAddress:${describeError(error)}` });
    return "saveFailed";
  }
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

// --- Coupons (specs/018-discount-coupons contracts/routes.md "applyCouponAction") ---

function couponFailure(
  state: Omit<Extract<CouponActionState, { status: "error" }>, "status" | "nonce">,
): CouponActionState {
  return { status: "error", nonce: randomUUID(), ...state };
}

/**
 * Applies, replaces or removes the checkout's coupon (FR-007–FR-011, FR-014, research R8). Passed
 * straight to `useActionState`, so it works without JavaScript. A refusal comes back as state with
 * the typed code; success redirects to the summary, which is rendered fresh.
 */
export async function applyCouponAction(_previous: CouponActionState, formData: FormData): Promise<CouponActionState> {
  const typed = typeof formData.get("code") === "string" ? String(formData.get("code")).slice(0, 256) : "";
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return couponFailure({ code: typed, formError: "unexpected" });

  const session = await requireSessionFor(locale, "/checkout/review");
  if (!session) return couponFailure({ code: typed, formError: "unexpected" });
  const userId = session.user.id;

  const parsed = applyCouponSchema.safeParse({
    intent: formData.get("intent"),
    checkoutKey: formData.get("checkoutKey"),
    code: typed,
  });
  if (!parsed.success) return couponFailure({ code: typed, formError: "unexpected" });

  try {
    // Lapsed card orders stop counting before uses are counted (CLAUDE.md "Payments").
    await sweepOverduePayments("action", { userId });

    const draft = await readDraft(userId);
    if (!draft || draft.checkoutKey !== parsed.data.checkoutKey) {
      redirect({ href: "/checkout", locale });
      return couponFailure({ code: typed, formError: "unexpected" });
    }

    if (parsed.data.intent === "remove") {
      const removed = await setDraftCoupon({ userId, checkoutKey: draft.checkoutKey, couponId: null });
      if (removed === "draftMissing") {
        redirect({ href: "/checkout", locale });
        return couponFailure({ code: typed, formError: "unexpected" });
      }
      logCouponEvent("coupon removed", { userId, couponId: draft.couponId ?? undefined });
      redirect({ href: { pathname: "/checkout/review", query: { coupon: "removed" } }, locale });
      return couponFailure({ code: typed, formError: "unexpected" });
    }

    const code = normalizeCouponCode(typed);
    if (!code) return couponFailure({ code: typed, fieldError: "format" });

    const now = new Date();
    const device = deviceKey(getClientIp(await headers()));
    const attempt = decideCouponAttempt({ ...(await recentCouponFailures({ userId, deviceKey: device }, now)), now });
    if (!attempt.ok) {
      logCouponEvent("coupon attempts limited", { userId, reason: "throttle.coupon" });
      return couponFailure({ code: typed, formError: attempt.error, retryAfterSeconds: attempt.retryAfterSeconds });
    }

    const cart = localizeCart(await readCartRows({ kind: "user", userId }), locale);
    if (cart.needsAttention) {
      redirect({ href: "/cart", locale });
      return couponFailure({ code: typed, formError: "unexpected" });
    }
    // The cart's lines only, before the fee (the same subtotal `orderTotals` adds up).
    const subtotalMinor = cart.totalMinor;
    const coupon = await findCouponByCode(code);
    const { evaluation } = await evaluateCouponRecord({ coupon, userId, subtotalMinor, now });
    if (!evaluation.ok) {
      await recordCouponFailure({ userId, deviceKey: device }, now);
      logCouponEvent("coupon refused", { userId, couponId: coupon?.id, code, reason: evaluation.reason });
      return couponFailure({
        code: typed,
        fieldError: evaluation.reason,
        minimumMinor: evaluation.minimumMinor,
        shortfallMinor: evaluation.shortfallMinor,
      });
    }

    const applied = coupon as NonNullable<typeof coupon>;
    const replaced = draft.couponId !== null && draft.couponId !== applied.id;
    const saved = await setDraftCoupon({ userId, checkoutKey: draft.checkoutKey, couponId: applied.id });
    if (saved === "draftMissing") {
      redirect({ href: "/checkout", locale });
      return couponFailure({ code: typed, formError: "unexpected" });
    }
    logCouponEvent("coupon applied", { userId, couponId: applied.id, code });
    redirect({ href: { pathname: "/checkout/review", query: { coupon: replaced ? "replaced" : "applied" } }, locale });
    return couponFailure({ code: typed, formError: "unexpected" });
  } catch (error) {
    if (isRedirect(error)) throw error;
    logCouponEvent("unexpected error", { userId, reason: `applyCoupon:${describeError(error)}` });
    return couponFailure({ code: typed, formError: "unexpected" });
  }
}
