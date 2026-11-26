import { cookies } from "next/headers";
import { keepGuestCart, keepWishlistChoice } from "@/lib/auth/after-login";
import { auth } from "@/lib/auth/auth";
import {
  GOOGLE_LOGIN_COOKIE,
  googleErrorKey,
  googleErrorTarget,
  parseGoogleLoginCookie,
} from "@/lib/auth/google-rules";
import { logAuthEvent } from "@/lib/auth/log";
import { localeSchema, returnPathSchema } from "@/lib/auth/schemas";
import { pendingWishlistProductSchema } from "@/lib/wishlist/schemas";
import { wishlistReturnUrl } from "@/lib/wishlist/wishlist-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ locale: string }> };

/**
 * Where Google sends the browser back to, through Better Auth's callback (specs/021-google-login
 * research R4, contracts/routes.md):
 * - `?error=` → the login or sign-up page with one of four translated messages (FR-020);
 * - a session and the pending cookie → the post-login steps every login takes (FR-016), then the
 *   page the customer came from.
 * The steps run only in the browser that started a Google login in the last 10 minutes (the
 * cookie), so a link sent by someone else changes nothing. The raw `error` is never echoed.
 */
export async function GET(request: Request, { params }: RouteContext): Promise<Response> {
  const locale = localeSchema.catch("en").parse((await params).locale);
  const url = new URL(request.url);
  const cookieStore = await cookies();
  const pending = parseGoogleLoginCookie(cookieStore.get(GOOGLE_LOGIN_COOKIE)?.value);
  cookieStore.delete(GOOGLE_LOGIN_COOKIE);

  const next = returnPathSchema(locale).parse(pending?.next);
  const wishlist = pendingWishlistProductSchema.parse(pending?.wishlist ?? undefined) ?? null;

  if (url.searchParams.has("error")) {
    const key = googleErrorKey(url.searchParams.get("error"));
    logAuthEvent("google login failure", "failure", { reason: key });
    const target = googleErrorTarget(key, pending?.from ?? "login");
    const query = new URLSearchParams({ google: key });
    if (next !== `/${locale}`) query.set("next", next);
    if (wishlist) query.set("wishlist", wishlist);
    return seeOther(request, `/${locale}/${target}?${query.toString()}`);
  }

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    logAuthEvent("google login failure", "failure", { reason: "noSession" });
    return seeOther(request, `/${locale}/login?google=failed`);
  }
  if (!pending) return seeOther(request, `/${locale}`);

  const userId = session.user.id;
  await keepGuestCart(userId);
  const outcome = await keepWishlistChoice(userId, wishlist ?? undefined);
  logAuthEvent("google login success", "success", { userId });
  return seeOther(request, wishlistReturnUrl(next, outcome));
}

/** A 303 to a path on this site, never cached. */
function seeOther(request: Request, path: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location: new URL(path, request.url).toString(), "cache-control": "no-store" },
  });
}
