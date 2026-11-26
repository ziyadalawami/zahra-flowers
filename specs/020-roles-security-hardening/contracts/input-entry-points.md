# Contract: Input entry points (FR-009–FR-013, FR-022–FR-028)

The written review the spec asks for (FR-028). Every row is verified against the code during
implementation: the **Verified** column is filled with `✓` (meets the rules) or a short note of the
gap and its fix. A row may not stay empty when the feature is done.

## Rules every row must meet

1. **Shape**: input parsed by a Zod schema (or a strict hand check for a single opaque value such as
   a token) before use. Unknown fields ignored. Strings have a maximum length.
2. **Server-owned values** (prices, totals, fees, discounts, stock, status, payment status, user,
   role) come from the database or the session, never from the request.
3. **Who**: guest / customer (own data) / admin, checked on the server first.
4. **Owner**: customer records are queried with the session's user id; "someone else's" and
   "missing" give the same answer.
5. **Errors**: translated, field-level for forms; no technical text.
6. **Limit**: the rate limit, if any ([rate-limits.md](./rate-limits.md)).

Who: **G** guest, **C** logged-in customer (own data), **A** admin (see
[admin-entries.md](./admin-entries.md)), **S** signed or secret-holding caller.

## Server Actions (41)

| File | Action | Who | Schema / check | Owner check | Limit | Verified |
|------|--------|-----|----------------|-------------|-------|----------|
| `(auth)/login/actions.ts` | `loginAction` | G | `loginSchema`, `returnPathSchema` | — | login || ✓ `.bind()` removed (FR-036) |
| `(auth)/signup/actions.ts` | `signUpAction` | G | sign-up schema; `isAdmin` not accepted | — | sign-up (new) || ✓ device limit added; `.bind()` removed |
| `(auth)/forgot-password/actions.ts` | `requestPasswordResetAction` | G | `emailOnlySchema` | — | reset (new + 60 s) || ✓ device limit added; `.bind()` removed |
| `(auth)/reset-password/[token]/actions.ts` | `resetPasswordAction` | G | token + password schema | token | — || ✓ `.bind()` removed |
| `(auth)/resend-verification-actions.ts` | `resendVerificationAction` | G | `emailOnlySchema` | — | resend (new + 60 s) || ✓ device limit added; `.bind()` removed |
| `(auth)/google-actions.ts` | `googleLoginAction` | G/C | locale, `googleLoginFromSchema`, `returnPathSchema`, `pendingWishlistProductSchema` | — | Google login start (device) || ✓ added by specs/021-google-login |
| `account/actions.ts` | `updateProfileAction` | C | account schema; no role/email fields | session user | — || ✓ |
| | `createAddressAction` | C | address schema | session user | — || ✓ |
| | `updateAddressAction` | C | address schema + id | `{ id, userId }` | — || ✓ refusal logged `owner.notFound` |
| | `setDefaultAddressAction` | C | id | `{ id, userId }` | — || ✓ refusal logged `owner.notFound` |
| | `deleteAddressAction` | C | id + intent | `{ id, userId }` | — || ✓ refusal logged `owner.notFound` |
| | `changePasswordAction` | C | password schema; refused without a password (021) | session user | password change || ✓ |
| | `requestPasswordLinkAction` | C | locale only; session's own email; refused when a password exists | session user | reset (device + 60 s) || ✓ added by specs/021-google-login |
| `cart/actions.ts` | `addToCartAction` | G/C | slug/id, quantity | guest token or session | — || ✓ |
| | `setCartQuantityAction` | G/C | line id, quantity | cart of token/session | — || ✓ |
| | `fitCartLineAction` | G/C | line id | cart of token/session | — || ✓ |
| | `removeCartItemAction` | G/C | line id | cart of token/session | — || ✓ |
| | `dismissCartNoticesAction` | G/C | — | cart of token/session | — || ✓ |
| `checkout/actions.ts` | `saveCheckoutDetailsAction` | C | checkout schema; prices never read | session user | — || ✓ |
| | `placeOrderAction` | C | reviewed snapshot vs live values | session user | — || ✓ unknown payment method falls back to cash, which needs the confirmation box |
| | `applyCouponAction` | C | code schema | session user | coupon (+ device, new) || ✓ device limit added |
| `orders/[orderNumber]/actions.ts` | `cancelOrderAction` | C | order number + intent | `readOrderForOwner` | — || ✓ `parseOrderNumberParam`; refusal logged `owner.notFound` |
| | `retryPaymentAction` | C | order number | owner | — || ✓ refusal logged `owner.notFound` |
| | `switchToCashAction` | C | order number | owner | — || ✓ refusal logged `owner.notFound` |
| `payments/test-gateway/[sessionId]/actions.ts` | `fakeGatewayAction` | G (fake only) | intent enum, session id; `notFound` unless `PAYMENT_PROVIDER=fake` | session id | — || ✓ |
| `reviews/actions.ts` | `saveReviewAction` | C | review schema, photos ≤ 4 × 8 MB, image check | own delivered order | — || ✓ |
| | `deleteReviewAction` | C | id + intent | `{ id, userId }` | — || ✓ refusal logged `owner.notFound` |
| `wishlist/actions.ts` | `toggleWishlistAction` | G→login / C | product slug | session user | 100 max || ✓ |
| | `moveToCartAction` | C | product slug | session user | — || ✓ |
| | `removeFromWishlistAction` | C | product slug | session user | — || ✓ |
| `admin/**/actions.ts` | 11 actions ([admin-entries.md](./admin-entries.md)) | A | each action's input schema; photos ≤ 10 MB | — | — || ✓ |

## Route handlers (10)

| Route | Methods | Who | Check | Verified |
|-------|---------|-----|-------|----------|
| `/api/auth/[...all]` | `GET get-session`, `POST sign-out`, `GET callback/google` (only while Google login is on); everything else 404 | G/C | allowlist; token removed from body; trusted origin; OAuth state + signed state cookie for the callback || ✓ |
| `/{locale}/login/google` | GET | G/C | `?error=` mapped to 4 keys (never echoed); post-login steps only with the `google_login` cookie (`googleLoginCookieSchema`) || ✓ added by specs/021-google-login |
| `/test-google/authorize` | GET | G (fake only) | 404 unless `GOOGLE_LOGIN=fake`; `redirect_uri` must be this site's callback; answer schema || ✓ added by specs/021-google-login |
| `/api/cart` | GET | G/C | token or session; no params || ✓ |
| `/api/wishlist` | GET | C | session only; no params || ✓ |
| `/api/reviews/status` | GET | C | `product` param schema; session's own review only || ✓ |
| `/api/payments/webhook` | POST | S | provider signature on raw body; idempotent by event id || ✓ unsigned and malformed cases added to `card-payments.spec.ts` |
| `/api/payments/expire` | GET | S | `Authorization: Bearer CRON_SECRET` || ✓ |
| `/media/products/[file]` | GET, HEAD | G | file name pattern; published product only || ✓ |
| `/media/reviews/[file]` | GET | G/C/A | file name pattern; approved → public; else author or admin (**fix**: admin via `adminAccess`) || ✓ fixed: admins pass only with a login under 12 hours |

## Pages with params or search params

| Page | Input | Check | Verified |
|------|-------|-------|----------|
| `shop`, `shop/[categorySlug]`, `occasions/[occasionSlug]` | slug; sort, page, price, filters, `q` | `shop-query` schemas; invalid → defaults (FR-025) || ✓ `input-checks.spec.ts` |
| `products/[productSlug]`, `products/[productSlug]/reviews` | slug; page | not found for unknown slug; page reset || ✓ |
| `reviews`, `reviews/[productSlug]` | slug; notices | C; own orders only || ✓ |
| `orders/[orderNumber]` | order number; payment notice | C; `readOrderForOwner` → `notFound`, also for guests (007 research: never reveal that a number exists) || ✓ |
| `account`, `account/addresses/[addressId]` | address id; notices | C; `{ id, userId }` → `notFound` || ✓ |
| `cart`, `checkout`, `checkout/review` | notices | G/C, C || ✓ |
| `wishlist` | pending product, notices | C || ✓ |
| `login`, `signup` | `next`, `reason`, `wishlist`, `google` | `safe-return-path` (same-site paths only); `google` → `googleErrorParamSchema` (unknown → none) || ✓ |
| `reset-password/[token]`, `verify-email/[token]` | token | token format + lookup || ✓ |
| `payments/test-gateway/[sessionId]` | session id | fake provider only || ✓ |
| `admin/**` | ids, filters, search | A; each page's query schema || ✓ |

## Tampering tests (FR-023, US4-2)

`tests/e2e/tampering.spec.ts` replays captured forms with extra or changed fields:
`priceMinor`, `totalMinor`, `deliveryFeeMinor`, `discountMinor` on checkout and cart;
`userId` on address, review, cancel; `isAdmin`, `role`, `emailVerified` on sign-up and profile;
`status`/`paymentStatus` on cancel. Expected: same result as without the field, no changed rows.
