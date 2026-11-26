"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { describeError } from "@/lib/auth/log";
import { deviceKey, getClientIp } from "@/lib/auth/throttle-store";
import type { CartActionState } from "@/lib/cart/action-state";
import { quantitySchema } from "@/lib/cart/cart-rules";
import {
  addItem,
  dismissNotices,
  fitItemToStock,
  removeItem,
  resolveCartOwner,
  setItemQuantity,
  type CartWriteResult,
} from "@/lib/cart/cart-store";
import { CART_TOKEN_COOKIE, createGuestToken, guestCookieOptions, hashGuestToken } from "@/lib/cart/guest-token";
import { SECURE_COOKIES } from "@/lib/env";
import { localizeProductName } from "@/lib/cart/localize-cart";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/catalog/slug";

/**
 * Cart changes (specs/006-shopping-cart research R3, contracts/routes.md "Server Actions"). Used
 * with `useActionState`, so they also work before hydration and without JavaScript. The page's
 * locale comes in a hidden `locale` field, not through `.bind()`: a server action bound during a
 * client render makes React's server renderer suspend forever on a no-JavaScript post. Forms send only a product slug and a quantity: never a price, total, cart id or
 * user id (FR-017, FR-027). Every answer carries the new total quantity for the header.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const productSlugSchema = z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

const addSchema = z.object({
  productSlug: productSlugSchema,
  // A card sends no quantity: it adds one.
  quantity: z.preprocess((value) => (value === null || value === "" ? 1 : value), quantitySchema),
});

const setQuantitySchema = z.object({ productSlug: productSlugSchema, quantity: quantitySchema });

const removeSchema = z.object({ productSlug: productSlugSchema });

function stamp(state: Omit<Extract<CartActionState, { status: "success" }>, "nonce">): CartActionState {
  return { ...state, nonce: randomUUID() };
}

function failure(error: Extract<CartActionState, { status: "error" }>["error"]): CartActionState {
  return { status: "error", nonce: randomUUID(), error, totalQuantity: null };
}

function logUnexpected(action: string, error: unknown): CartActionState {
  console.warn(JSON.stringify({ scope: "cart", event: "unexpected error", reason: `${action}:${describeError(error)}` }));
  return failure("unexpected");
}

function fromWrite(
  result: CartWriteResult,
  locale: "en" | "ar",
  notice: "added" | "addedCapped" | "removed" | null,
): CartActionState {
  if (!result.ok) {
    return failure(result.error);
  }
  // A quantity lowered by the stock says how many are available (specs/011-product-inventory FR-010).
  const stockCapped = result.capped && result.available !== null;
  return stamp({
    status: "success",
    totalQuantity: result.totalQuantity,
    notice: stockCapped ? "stockCapped" : notice,
    productName: localizeProductName(result.product, locale),
    ...(stockCapped ? { available: result.available ?? 0 } : {}),
  });
}

export async function addToCartAction(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure("unexpected");

  const parsed = addSchema.safeParse({
    productSlug: formData.get("productSlug"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) {
    const quantityProblem = parsed.error.issues.some((issue) => issue.path[0] === "quantity");
    return failure(quantityProblem ? "invalidQuantity" : "productNotFound");
  }

  try {
    // Release lapsed card-order holds first (specs/015-card-payments research R9).
    await sweepOverduePayments("action");
    const owner = await resolveCartOwner();
    // A visitor without a cart gets a new token; it is only set as a cookie if the add succeeds.
    const newToken = owner.kind === "none" ? createGuestToken() : null;
    const newGuest =
      owner.kind === "user"
        ? undefined
        : {
            tokenHash: owner.kind === "guest" ? owner.tokenHash : hashGuestToken(newToken ?? ""),
            deviceKey: deviceKey(getClientIp(await headers())),
          };

    const result = await addItem({
      owner,
      productSlug: parsed.data.productSlug,
      quantity: parsed.data.quantity,
      newGuest,
    });

    if (result.ok && owner.kind !== "user") {
      const cookieStore = await cookies();
      const existingToken = cookieStore.get(CART_TOKEN_COOKIE)?.value;
      const token = newToken ?? existingToken;
      // Slide the 30-day expiry at most once a day: setting a cookie re-renders the page (research R4).
      const previous = result.previousUpdatedAt;
      const due = newToken !== null || result.createdGuestCart || !previous || Date.now() - previous.getTime() > DAY_MS;
      if (token && due) {
        cookieStore.set(CART_TOKEN_COOKIE, token, guestCookieOptions(SECURE_COOKIES));
      }
    }

    return fromWrite(result, locale, result.ok && result.capped ? "addedCapped" : "added");
  } catch (error) {
    return logUnexpected("add", error);
  }
}

export async function setCartQuantityAction(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure("unexpected");

  // A stepper button sends `quantity`; a typed value arrives as `quantityInput` (QuantityStepper).
  const parsed = setQuantitySchema.safeParse({
    productSlug: formData.get("productSlug"),
    quantity: formData.get("quantity") ?? formData.get("quantityInput"),
  });
  if (!parsed.success) {
    const quantityProblem = parsed.error.issues.some((issue) => issue.path[0] === "quantity");
    return failure(quantityProblem ? "invalidQuantity" : "productNotFound");
  }

  try {
    await sweepOverduePayments("action");
    const result = await setItemQuantity(await resolveCartOwner(), parsed.data.productSlug, parsed.data.quantity);
    if (result.ok) refresh();
    return fromWrite(result, locale, null);
  } catch (error) {
    return logUnexpected("setQuantity", error);
  }
}

/**
 * "Change to N" on a short cart line (specs/011-product-inventory FR-011, research R5). Lowers the
 * line to the stock read now, never to a number sent by the page.
 */
export async function fitCartLineAction(_previous: CartActionState, formData: FormData): Promise<CartActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure("unexpected");

  const parsed = removeSchema.safeParse({ productSlug: formData.get("productSlug") });
  if (!parsed.success) return failure("productNotFound");

  try {
    await sweepOverduePayments("action");
    const result = await fitItemToStock(await resolveCartOwner(), parsed.data.productSlug);
    if (result.ok) refresh();
    return fromWrite(result, locale, null);
  } catch (error) {
    return logUnexpected("fitToStock", error);
  }
}

export async function removeCartItemAction(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure("unexpected");

  const parsed = removeSchema.safeParse({ productSlug: formData.get("productSlug") });
  if (!parsed.success) return failure("productNotFound");

  try {
    // No refresh() here: the line's form shows the "removed" notice first, then refreshes the page
    // (CartLineShell). Without JavaScript the post re-renders the whole page anyway.
    const result = await removeItem(await resolveCartOwner(), parsed.data.productSlug);
    return fromWrite(result, locale, "removed");
  } catch (error) {
    return logUnexpected("remove", error);
  }
}

export async function dismissCartNoticesAction(
  _previous: CartActionState,
  formData: FormData,
): Promise<CartActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure("unexpected");

  try {
    const { totalQuantity } = await dismissNotices(await resolveCartOwner());
    refresh();
    return stamp({ status: "success", totalQuantity, notice: null, productName: null });
  } catch (error) {
    return logUnexpected("dismissNotices", error);
  }
}
