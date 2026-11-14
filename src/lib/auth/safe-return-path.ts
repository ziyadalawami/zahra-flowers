import { routing, type AppLocale } from "@/i18n/routing";

/** Auth pages a user should never be sent back to after logging in. */
const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password", "/verify-email"];

// Any ASCII control character (including tab and newline) or DEL.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;

/**
 * Returns `next` if it is a path on this store, otherwise the locale's Home page
 * (research R12, FR-016). Only `/en`, `/ar` and paths below them are accepted, so the value
 * can never redirect to another site or back to an auth page.
 */
export function safeReturnPath(next: unknown, locale: AppLocale): string {
  const fallback = `/${locale}`;
  if (typeof next !== "string" || next.length === 0 || next.length > 2048) {
    return fallback;
  }
  if (CONTROL_CHARACTERS.test(next) || next.includes("\\") || next.includes("//")) {
    return fallback;
  }

  // Split off the query and hash so they can't hide a scheme or an auth path.
  const pathname = next.split(/[?#]/, 1)[0];
  if (pathname.includes(":")) {
    return fallback;
  }

  const localePrefix = routing.locales.find(
    (candidate) => pathname === `/${candidate}` || pathname.startsWith(`/${candidate}/`),
  );
  if (!localePrefix) {
    return fallback;
  }

  return isAuthPath(pathname.slice(localePrefix.length + 1)) ? fallback : next;
}

/** True for an auth page path without its locale prefix (`/login`, `/verify-email/abc`). */
export function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.some((authPath) => pathname === authPath || pathname.startsWith(`${authPath}/`));
}

/**
 * Splits a path returned by `safeReturnPath` into its locale and the rest, for next-intl's
 * router (`/ar/shop?x=1` → `{ locale: "ar", href: "/shop?x=1" }`).
 */
export function splitLocalePath(path: string, fallbackLocale: AppLocale): { locale: AppLocale; href: string } {
  const locale = routing.locales.find(
    (candidate) => path === `/${candidate}` || path.startsWith(`/${candidate}/`) || path.startsWith(`/${candidate}?`) || path.startsWith(`/${candidate}#`),
  );
  if (!locale) return { locale: fallbackLocale, href: "/" };
  const rest = path.slice(locale.length + 1);
  return { locale, href: rest === "" || rest.startsWith("?") || rest.startsWith("#") ? `/${rest}` : rest };
}
