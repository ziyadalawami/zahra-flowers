# Contract: Cookies, sessions, headers and request size (FR-026, FR-029–FR-034, FR-036)

Decisions: [research.md](../research.md) R6–R10.

## Cookies

| Cookie | Set by | HttpOnly | Secure | SameSite | Path | Lifetime | Value |
|--------|--------|----------|--------|----------|------|----------|-------|
| `__Secure-better-auth.session_token` (`better-auth.session_token` on `http://`) | Better Auth | yes | `SECURE_COOKIES` | Lax | `/` | 30 days, never extended | signed session token |
| `cart_token` | cart actions | yes | `SECURE_COOKIES` | Lax | `/` | guest cart lifetime | 32 random bytes, base64url; DB holds SHA-256 |
| `NEXT_LOCALE` | language switch only | no | — | Lax | `/` | next-intl default | `en` / `ar` |

`SECURE_COOKIES = env.BETTER_AUTH_URL.startsWith("https://")`. Start-up fails when
`VERCEL_ENV=production` and `BETTER_AUTH_URL` is not `https://`.

## Sessions

- Logout (`POST /api/auth/sign-out`) deletes the session row; the old cookie then reads as guest.
- Password reset and change delete the account's other sessions (unchanged).
- No `session.cookieCache`: role and session are read from the database on every request.

## Response headers (every path, `next.config.ts`)

| Header | Value |
|--------|-------|
| `X-Frame-Options` | `DENY` |
| `Content-Security-Policy` | `frame-ancestors 'none'` |
| `X-Content-Type-Options` | `nosniff` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Powered-By` | not sent (`poweredByHeader: false`) |

No script/style content security policy (out of scope).

## Request size (`src/proxy.ts`)

| POST to | Max `Content-Length` | Over the limit |
|---------|----------------------|----------------|
| `/{locale}/admin/products` and below | 11 MB | `413`, empty body |
| `/{locale}/reviews` and below | 11 MB | `413` |
| any other page path | 1 MB | `413` |

The global `serverActions.bodySizeLimit: "11mb"` stays as the ceiling.

## Cross-site requests

- Server Actions: Next.js refuses a mismatched `Origin` (no `allowedOrigins` configured).
- `POST /api/auth/sign-out`: Better Auth `trustedOrigins: [BETTER_AUTH_URL]`.
- Other API routes are `GET` (no changes) or signed (`/api/payments/webhook`) or need the cron
  secret (`/api/payments/expire`).

## Auth forms (FR-036)

| Form | Action signature (after) | Locale |
|------|--------------------------|--------|
| login, sign-up, forgot password, reset password, resend verification | `(previous: ActionState, formData: FormData)` | hidden `locale` field, checked by `parseActionLocale` |

No client component calls `.bind()` on a Server Action (`tests/unit/no-bound-actions.test.ts`).

## Tests

- Unit `cookie-settings.test.ts`: both cookie option sets; no `cookieCache`; production URL check.
- E2E `http-security.spec.ts`: headers on a page, a 404 and an API route; cookie flags after login
  and after adding to the cart; old cookie after logout reads as guest; cross-origin replay of a
  cart form and of sign-out changes nothing; 2 MB POST to `/en/cart` → 413.
- E2E `auth-no-js.spec.ts`: each auth form submitted 20 times with JavaScript off, every response
  normal (SC-009).
