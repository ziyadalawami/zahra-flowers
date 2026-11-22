"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { safeReturnPath } from "@/lib/auth/safe-return-path";
import { getSession } from "@/lib/auth/session";
import { localizeProductName } from "@/lib/cart/localize-cart";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import type { WishlistActionState, WishlistErrorKey } from "@/lib/wishlist/action-state";
import { describeError, logWishlistEvent } from "@/lib/wishlist/log";
import { wishlistProductSlugSchema as productSlugSchema } from "@/lib/wishlist/schemas";
import type { WishlistPageNotice } from "@/lib/wishlist/page-notice";
import { moveToCart, removeFromWishlist, saveToWishlist } from "@/lib/wishlist/wishlist-store";

/**
 * Wishlist changes (specs/016-wishlist contracts/routes.md "Server Actions", research R3, R5,
 * R7, R11). Used with `useActionState`, so they also work before hydration and without
 * JavaScript. The locale comes in a hidden field, never through `.bind()` (a bound action hangs
 * the server on a no-JavaScript post). Forms send only a product slug and an intent: the user is
 * always the session's (FR-022, FR-023), and no price or stock is ever sent back.
 */

const intentSchema = z.enum(["save", "remove"]);

type Success = Extract<WishlistActionState, { status: "success" }>;

function success(state: Omit<Success, "status" | "nonce">): WishlistActionState {
  return { status: "success", nonce: randomUUID(), ...state };
}

function failure(error: WishlistErrorKey, saved: boolean | null = null): WishlistActionState {
  return { status: "error", nonce: randomUUID(), error, saved };
}

function unexpected(action: string, error: unknown, userId?: string): WishlistActionState {
  logWishlistEvent("unexpected error", "failure", { userId, reason: `${action}:${describeError(error)}` });
  return failure("unexpected");
}

/**
 * Where the visitor was, as a locale-prefixed path (`/en/shop?color=pink`). The form sends a path
 * without the locale; anything unsafe becomes the locale's home page (002 research R12).
 */
function returnPathFrom(value: FormDataEntryValue | null, locale: AppLocale): string {
  const path = typeof value === "string" && value.startsWith("/") ? value : "/";
  return safeReturnPath(`/${locale}${path === "/" ? "" : path}`, locale);
}

/** Sends a guest to log in and come back (FR-007, research R5). Never returns. */
function redirectToLogin(locale: AppLocale, next: string, productSlug?: string): never {
  redirect({
    href: {
      pathname: "/login",
      query: { reason: "wishlist", next, ...(productSlug ? { wishlist: productSlug } : {}) },
    },
    locale,
  });
  // `redirect` throws; this line only satisfies the type checker.
  throw new Error("redirect did not throw");
}

/** The heart: saves or removes one product, as the form's explicit intent says (research R3). */
export async function toggleWishlistAction(
  _previous: WishlistActionState,
  formData: FormData,
): Promise<WishlistActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return failure("unexpected");
  const intent = intentSchema.safeParse(formData.get("intent"));
  if (!intent.success) return failure("unexpected");
  const slug = productSlugSchema.safeParse(formData.get("productSlug"));
  if (!slug.success) return failure("productNotFound");

  const session = await getSession();
  if (!session) {
    // Only a save carries the product to the login page; a remove has nothing to keep.
    return redirectToLogin(
      locale,
      returnPathFrom(formData.get("returnTo"), locale),
      intent.data === "save" ? slug.data : undefined,
    );
  }
  const userId = session.user.id;

  try {
    if (intent.data === "remove") {
      const { product } = await removeFromWishlist(userId, slug.data);
      return success({
        kind: "removed",
        saved: false,
        productName: product ? localizeProductName(product, locale) : null,
        totalQuantity: null,
      });
    }
    const result = await saveToWishlist(userId, slug.data);
    if (!result.ok) {
      if (result.error === "wishlistFull") {
        logWishlistEvent("wishlist full", "failure", { userId, productId: result.productId ?? undefined });
      }
      return failure(result.error, false);
    }
    return success({
      kind: "saved",
      saved: true,
      productName: localizeProductName(result.product, locale),
      totalQuantity: null,
    });
  } catch (error) {
    return unexpected(`toggle ${intent.data}`, error, userId);
  }
}

type PageForm = { locale: AppLocale; slug: string | null; enhanced: boolean };

/** Reads the wishlist page's form fields; null when they are not valid. */
function parsePageForm(formData: FormData): PageForm | null {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return null;
  const slug = productSlugSchema.safeParse(formData.get("productSlug"));
  // Set by the form once hydrated: without JavaScript the row may vanish with its form, so the
  // answer travels in the address instead (research R6, FR-016).
  return { locale, slug: slug.success ? slug.data : null, enhanced: formData.get("enhanced") === "1" };
}

/**
 * Answers a wishlist page action: the state for a hydrated form, or, after a plain form post, a
 * redirect back to the page with the result in the address, which the page shows as a notice.
 */
function answer(form: PageForm, state: WishlistActionState): WishlistActionState {
  if (form.enhanced) {
    // The form shows the notice, then refreshes the page itself (on errors too, so it shows the
    // current truth). A server-side refresh() here would remove the row, and with it the form,
    // in the same commit that delivers this state, so the notice was sometimes never shown.
    return state;
  }
  const notice: WishlistPageNotice =
    state.status === "error" ? state.error : state.status === "success" && state.kind === "moved" ? "moved" : "removed";
  redirect({
    href: { pathname: "/wishlist", query: { notice, ...(form.slug ? { product: form.slug } : {}) } },
    locale: form.locale,
  });
  return state;
}

/**
 * "Move to cart" on the wishlist page (FR-012, FR-013, research R7): one unit into the cart and
 * out of the wishlist, together or not at all.
 */
export async function moveToCartAction(
  _previous: WishlistActionState,
  formData: FormData,
): Promise<WishlistActionState> {
  const form = parsePageForm(formData);
  if (!form) return failure("unexpected");
  const session = await getSession();
  if (!session) return redirectToLogin(form.locale, `/${form.locale}/wishlist`);
  if (!form.slug) return answer(form, failure("productNotFound"));
  const userId = session.user.id;

  let result: Awaited<ReturnType<typeof moveToCart>>;
  try {
    // Release lapsed card-order holds first: this reads stock (specs/015-card-payments research R9).
    await sweepOverduePayments("action");
    result = await moveToCart(userId, form.slug);
  } catch (error) {
    return answer(form, unexpected("move", error, userId));
  }
  if (!result.ok) return answer(form, failure(result.error, result.error === "notSaved" ? false : true));
  return answer(
    form,
    success({
      kind: "moved",
      saved: false,
      productName: localizeProductName(result.product, form.locale),
      totalQuantity: result.totalQuantity,
    }),
  );
}

/** "Remove" on the wishlist page (FR-015). Removing a product that isn't saved still succeeds. */
export async function removeFromWishlistAction(
  _previous: WishlistActionState,
  formData: FormData,
): Promise<WishlistActionState> {
  const form = parsePageForm(formData);
  if (!form) return failure("unexpected");
  const session = await getSession();
  if (!session) return redirectToLogin(form.locale, `/${form.locale}/wishlist`);
  if (!form.slug) return answer(form, failure("productNotFound"));
  const userId = session.user.id;

  let product: Awaited<ReturnType<typeof removeFromWishlist>>["product"];
  try {
    ({ product } = await removeFromWishlist(userId, form.slug));
  } catch (error) {
    return answer(form, unexpected("remove", error, userId));
  }
  return answer(
    form,
    success({
      kind: "removed",
      saved: false,
      productName: product ? localizeProductName(product, form.locale) : null,
      totalQuantity: null,
    }),
  );
}
