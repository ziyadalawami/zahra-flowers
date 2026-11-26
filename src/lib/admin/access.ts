import "server-only";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { getSession } from "@/lib/auth/session";
import { adminAccess, type AdminAccess } from "./access-rules";
import { logAdminEvent } from "./log";

/**
 * The admin panel's server-side access checks (specs/008-admin-panel FR-002, FR-003, FR-003a,
 * research R2, contracts/routes.md "Access matrix"). Every admin page calls `requireAdmin` and
 * every admin Server Action calls `authorizeAdminAction` first; the admin layout checks nothing,
 * because layouts don't re-run on every navigation.
 *
 * `returnPath` is the page's own path without the locale, plus its query string rebuilt from
 * validated values (`/admin/orders?status=PENDING`), never a raw value from the request.
 */

export type AdminLoginReason = "admin" | "adminReauth";

/** The login page, with a return path and the note for `reason`. */
export function adminLoginHref(locale: AppLocale, returnPath: string, reason: AdminLoginReason) {
  return { pathname: "/login" as const, query: { next: `/${locale}${returnPath}`, reason } };
}

type AdminSession = NonNullable<Awaited<ReturnType<typeof getSession>>>;

async function decide(): Promise<{ access: AdminAccess; session: AdminSession | null }> {
  const session = await getSession();
  // `getSession` reads the user row on every call (no cookie cache), so a removed role takes
  // effect on the next request (US1-8).
  const input = session
    ? { user: { isAdmin: session.user.isAdmin === true }, session: { createdAt: new Date(session.session.createdAt) } }
    : null;
  return { access: adminAccess({ session: input, now: new Date() }), session };
}

/**
 * Logs a refusal with a reason key and the user id when there is one, never an email or name
 * (specs/020-roles-security-hardening FR-035, research R11).
 */
function logRefusal(access: Exclude<AdminAccess, "ok">, session: AdminSession | null): void {
  logAdminEvent("access refused", "failure", {
    ...(session ? { adminId: session.user.id } : {}),
    reason: `admin.refused.${access}`,
  });
}

function redirectAway(access: Exclude<AdminAccess, "ok">, locale: AppLocale, returnPath: string): never {
  if (access === "home") return redirect({ href: "/", locale });
  return redirect({ href: adminLoginHref(locale, returnPath, access === "login" ? "admin" : "adminReauth"), locale });
}

/** For admin pages: returns the admin's session, or redirects (307) as the access matrix says. */
export async function requireAdmin(locale: AppLocale, returnPath: string): Promise<AdminSession> {
  const { access, session } = await decide();
  if (access !== "ok" || !session) {
    const refused = access === "ok" ? "login" : access;
    logRefusal(refused, session);
    return redirectAway(refused, locale, returnPath);
  }
  return session;
}

export type AdminActionAuthorization = { ok: true; adminId: string } | { ok: false; status: "forbidden" };

/**
 * For admin Server Actions, before anything touches the database. Logged-out visitors and
 * admins whose login is too old are redirected to the login page (a redirect from a Server
 * Action works with and without JavaScript); a logged-in customer gets `forbidden`.
 */
export async function authorizeAdminAction(
  locale: AppLocale,
  returnPath: string,
): Promise<AdminActionAuthorization> {
  const { access, session } = await decide();
  if (access === "ok" && session) return { ok: true, adminId: session.user.id };
  const refused = access === "ok" ? "login" : access;
  logRefusal(refused, session);
  if (refused === "home" && session) return { ok: false, status: "forbidden" };
  return redirectAway(refused, locale, returnPath);
}
