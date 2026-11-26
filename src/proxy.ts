import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { LOCALE_COOKIE_NAME } from "./i18n/locale-cookie";
import { routing } from "./i18n/routing";
import { maxBodyBytes } from "./lib/request-size";

const handleI18nRouting = createMiddleware(routing);

/**
 * Locale routing (research R3, contracts/routes.md):
 * - The browser's Accept-Language header is ignored, so first-time visitors get
 *   English (FR-011). Detection is: URL prefix → remembered cookie → English.
 * - The remembered-language cookie is only written by the language switch on the
 *   client. next-intl's proxy would otherwise also write it whenever a prefixed URL
 *   is opened (e.g. a shared /en/... link), overwriting the visitor's choice (FR-012).
 * - Auth cookies are untouched: the filter drops only Set-Cookie headers named exactly
 *   `NEXT_LOCALE`, so Better Auth's session cookie always passes through. The matcher also
 *   skips `/api`, so `/api/auth/*` never runs through this proxy (contracts/routes.md "Cookies").
 *
 * Posts larger than their page allows are refused with 413 before Next reads the body
 * (specs/020-roles-security-hardening FR-026, research R6). A post without a length is left to
 * Next's global Server Action limit.
 */
export default function proxy(request: NextRequest): NextResponse {
  if (request.method === "POST" && isTooLarge(request)) {
    return new NextResponse(null, { status: 413 });
  }

  const headers = new Headers(request.headers);
  headers.delete("accept-language");

  const response = handleI18nRouting(new NextRequest(request.url, { headers }));
  return withoutLocaleCookie(response);
}

function isTooLarge(request: NextRequest): boolean {
  const length = Number(request.headers.get("content-length"));
  return Number.isFinite(length) && length > maxBodyBytes(request.nextUrl.pathname);
}

function withoutLocaleCookie(response: NextResponse): NextResponse {
  const setCookies = response.headers.getSetCookie();
  const kept = setCookies.filter(
    (cookie) => !cookie.startsWith(`${LOCALE_COOKIE_NAME}=`),
  );
  if (kept.length !== setCookies.length) {
    response.headers.delete("set-cookie");
    for (const cookie of kept) {
      response.headers.append("set-cookie", cookie);
    }
  }
  return response;
}

export const config = {
  // Skip API routes, Next.js/Vercel internals, the test-only Google stand-in page (which has no
  // locale; specs/021-google-login research R13) and any path with a file extension.
  matcher: "/((?!api|trpc|_next|_vercel|test-google|.*\\..*).*)",
};
