# Contract: Routes, Actions and Cookies

## Pages

| Route | Rendering | Metadata | Notes |
|-------|-----------|----------|-------|
| `/{locale}/cart` | Dynamic (reads cookies and the session) | Title `cart.title`, description `cart.description`, `robots: noindex, follow` (FR-014), hreflang via `buildPageMetadata` | Replaces the placeholder. No `loading.tsx`: it would hide the page without JavaScript (research R13); the header cart link shows `PendingLinkIndicator` while it loads. The `Cart` nav item stays as it is (header icon, not `NAV_ITEMS`). |
| Product, shop, occasion and home pages | Unchanged (static or as in 005) | Unchanged | Gain add-to-cart forms only; they never read cart cookies (research R2). |

## HTTP endpoint

### `GET /api/cart`

- File: `src/app/api/cart/route.ts`. Outside the locale proxy (the matcher skips `/api`).
- Reads the session (Better Auth `getSession`) or the `cart_token` cookie. It never writes: no
  cart is created or deleted (a stale guest cart reads as empty) and no cookie is set.
- Response `200`, `Content-Type: application/json`, `Cache-Control: private, no-store`:
  `{ "totalQuantity": number }`. `0` when there is no cart.
- Any other method: `405`. Errors: `500` with `{ "error": "unexpected" }`; the header then shows
  no count and logs nothing to the user.
- `/api/auth/[...all]` stays an allowlist and is not touched.

## Server Actions (`src/app/[locale]/cart/actions.ts`)

All take `(previousState, formData)` and return `CartActionState`. Every form sends a hidden
`locale` field instead of binding the locale with `.bind()`: an action bound during a client render
makes React's server renderer suspend forever on a no-JavaScript post (found during implementation).
Forms identify the product by its slug, because the catalog views carry no product id. None accept
a price, total, cart id or user id from the form.

| Action | Form fields | Effect | Success notice |
|--------|-------------|--------|----------------|
| `addToCartAction` | `locale`, `productSlug` (slug pattern), `quantity` (optional, default 1, 1–10) | Creates the cart if needed (setting `cart_token` for guests), atomic upsert capped at 10 (research R8) | `added` with the product name, or `addedCapped` when capped at 10 |
| `setCartQuantityAction` | `locale`, `productSlug`, `quantity` from the pressed stepper button or `quantityInput` from the typed field (1–10) | Sets the line's quantity; then `refresh()` | none (the page re-renders) |
| `removeCartItemAction` | `locale`, `productSlug` | Deletes the line; the line shows the notice, then refreshes the page from the browser (without JavaScript the post re-renders the page) | `removed` with the product name |
| `dismissCartNoticesAction` | `locale` | Deletes the cart's lines without a product and clears `pendingNotices`; then `refresh()` (research R13) | none |

```ts
type CartActionState =
  | { status: "idle" }
  | {
      status: "success";
      nonce: string;
      totalQuantity: number;
      notice: "added" | "addedCapped" | "removed" | null;
      productName: string | null;   // current locale
    }
  | {
      status: "error";
      nonce: string;
      error: "invalidQuantity" | "productNotFound" | "cartFull" | "tooManyCarts" | "unexpected";
      totalQuantity: number | null; // null when unknown
    };
```

Errors map to `cart.errors.*` messages (FR-005, FR-011, FR-016). An error never changes the cart.
Unexpected errors are logged with the cart id only (no cookie values, no emails).

## Login action change

`src/app/[locale]/(auth)/login/actions.ts`: after `auth.api.signInEmail` succeeds, call
`mergeGuestCartIntoAccount(userId, cookieToken)`; delete `cart_token` only when it resolves
(research R6). A merge failure is logged (`cart merge failure`, user id only), the cookie is kept,
and the login still succeeds.

## Cookies

| Name | Set by | Attributes | Value |
|------|--------|------------|-------|
| `cart_token` | `addToCartAction` (first guest add; re-set when the cart is over a day old) | `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`, `Max-Age=2592000` (30 days) | 32 random bytes, base64url. The database stores only its SHA-256 hash. |
| `cart_token` (delete) | login action, only after a successful merge | — | — |

`src/proxy.ts` strips only `NEXT_LOCALE` Set-Cookie headers, so `cart_token` passes through. The
cookie is never read in client code.
