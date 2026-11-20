import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { auth } from "./auth";

/**
 * The current session for server code, or null. Reading it makes the page dynamic.
 *
 * `readActionCookies` builds the `Cookie` header from `cookies()` instead of the request: after a
 * Server Action replaces the session cookie (changing the password deletes every session and starts
 * a new one, specs/009-user-profile research R8), Next re-renders the page in the same response and
 * only `cookies()` sees the new cookie. It is off by default, because the login and sign-up pages
 * rely on the re-render after their action still seeing the visitor as logged out.
 */
export async function getSession({ readActionCookies = false }: { readActionCookies?: boolean } = {}) {
  const requestHeaders = await headers();
  if (!readActionCookies) return auth.api.getSession({ headers: requestHeaders });
  const merged = new Headers(requestHeaders);
  const cookieHeader = (await cookies()).toString();
  if (cookieHeader) merged.set("cookie", cookieHeader);
  else merged.delete("cookie");
  return auth.api.getSession({ headers: merged });
}

/** Logged-in users opening login, sign-up or forgot-password go Home instead (FR-018). */
export async function redirectIfLoggedIn(locale: AppLocale): Promise<void> {
  const session = await getSession();
  if (session) {
    redirect({ href: "/", locale });
  }
}
