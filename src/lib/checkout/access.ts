import "server-only";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { LoginReason as AllLoginReasons } from "@/lib/auth/login-reason";
import { getSession } from "@/lib/auth/session";

/**
 * Why the login page was opened for checkout, orders (spec US2, FR-002) or the account page
 * (specs/009-user-profile FR-002), or the wishlist page (specs/016-wishlist FR-009).
 */
export type LoginReason = Extract<AllLoginReasons, "checkout" | "orders" | "account" | "wishlist" | "reviews">;

/**
 * The login page with a return path back to `returnPath` (a path without the locale, such as
 * `/checkout`) and the reason note (research R7). The existing return-path checks in the login
 * action accept it.
 */
export function loginHref(locale: AppLocale, returnPath: string, reason: LoginReason) {
  return { pathname: "/login" as const, query: { next: `/${locale}${returnPath}`, reason } };
}

/** Sends a logged-out visitor to log in and come back; returns the session otherwise. */
export async function requireCustomer(
  locale: AppLocale,
  returnPath: string,
  reason: LoginReason,
  { readActionCookies = false }: { readActionCookies?: boolean } = {},
) {
  const session = await getSession({ readActionCookies });
  if (!session) {
    return redirect({ href: loginHref(locale, returnPath, reason), locale });
  }
  return session;
}
