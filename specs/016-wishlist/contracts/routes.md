# Contract: Routes, API and Server Actions

**Feature**: [../spec.md](../spec.md) | **Research**: [../research.md](../research.md)

## Pages

| Route | Rendering | Access | Notes |
|-------|-----------|--------|-------|
| `/{locale}/wishlist` | Dynamic, `robots: noindex` (FR-018), no `loading.tsx` | `requireCustomer(locale, "/wishlist", "wishlist")`. A guest is sent to `/{locale}/login?reason=wishlist&next=/{locale}/wishlist` (FR-009) | Calls `sweepOverduePayments("page")` before reading. `generateMetadata` uses `buildPageMetadata` with `wishlist.meta.*` |
| `/{locale}/login` (changed) | Unchanged | Unchanged | Accepts `reason=wishlist`, which shows the `auth.login.reasons.wishlist` note. Accepts `wishlist=<slug>`, which is checked with `SLUG_PATTERN` and dropped if invalid, then passed to the form as the hidden `wishlistProduct` field |

The shop, category, occasion, search, home and product pages keep their current rendering
(static, revalidated, or cached). Only a client component is added to them (FR-025).

## API

### `GET /api/wishlist`

- **Response 200**: `{ "slugs": string[] }`, the session user's saved product slugs, newest
  first, at most 100. A guest, or a request without a valid session, gets `{ "slugs": [] }`. The
  route never answers 401, so a logged-out page doesn't log console errors.
- **Headers**: `Cache-Control: private, no-store`.
- Only `GET` is served. Any other method gets 405.
- It never reveals another user's data. The session is read on the server from the cookie, and no
  parameters are accepted.

## Server Actions (`src/app/[locale]/wishlist/actions.ts`)

All three take `(previous: WishlistActionState, formData: FormData)`, and all three are passed
straight to `useActionState`; they are never `.bind()`ed. Inputs are parsed with Zod. Every one
reads the session first.

### `toggleWishlistAction`

| Field | Rule |
|-------|------|
| `locale` | `parseActionLocale`. If invalid, the action returns `error: "unexpected"` |
| `productSlug` | `SLUG_PATTERN`, at most `SLUG_MAX_LENGTH` characters. If invalid, `productNotFound` |
| `intent` | `"save"` or `"remove"`. If invalid, `unexpected` |
| `returnTo` | A locale-less path plus an optional query, checked with `returnPathSchema`. If invalid, `/` is used |

**Results**:
- **No session**: `redirect` to
  `/{locale}/login?reason=wishlist&next=/{locale}{returnTo}`. With `intent=save`, `&wishlist=<slug>`
  is added (research R5).
- `save`: success with `saved: true` (for both a new save and an already saved product), or an
  error `productNotFound` or `wishlistFull`.
- `remove`: success with `saved: false`, always, including when the product was not saved.
- Unexpected failures log ids only and return `unexpected`.

### `moveToCartAction`

The fields are `locale` and `productSlug`.
- **No session**: redirect to the login page with `reason=wishlist&next=/{locale}/wishlist`.
- It calls `sweepOverduePayments("action")` before the move.
- **Success**: `{ status: "success", kind: "moved", totalQuantity, productName }`, then
  `refresh()`.
- **Errors**: `notSaved`, `productNotFound`, `outOfStock`, `cartFull`, `limitReached` or
  `unexpected`. Each one also calls `refresh()`, so the list shows the current truth (for example
  a product that just sold out).

### `removeFromWishlistAction`

The fields are `locale` and `productSlug`.
- **No session**: the same redirect as above.
- **Result**: always `{ status: "success", kind: "removed", productName }` (when the product
  exists) and `refresh()`.

## `WishlistActionState` (`src/lib/wishlist/action-state.ts`)

```ts
type WishlistErrorKey =
  | "productNotFound" | "wishlistFull" | "outOfStock" | "cartFull"
  | "limitReached" | "notSaved" | "unexpected";

type WishlistActionState =
  | { status: "idle"; nonce?: undefined }
  | { status: "success"; nonce: string; kind: "saved" | "removed" | "moved";
      saved: boolean; productName: string | null; totalQuantity: number | null }
  | { status: "error"; nonce: string; error: WishlistErrorKey; saved: boolean | null };
```

The state is serializable. It never carries a price, a stock count or a user id.

## Login action (changed)

`loginAction` reads the hidden `wishlistProduct` field (checked as a slug; if invalid it is
ignored). After a successful sign-in and `keepGuestCart`, it calls `saveAfterLogin`:
- saved, already saved or unknown product: redirect to `next` unchanged;
- `wishlistFull`: redirect to `next` with `wishlist=full` appended (`wishlistReturnUrl`).

A failure never fails the login.

## Query parameters read by the client

| Parameter | Where | Effect |
|-----------|-------|--------|
| `wishlist=full` | Any page, after a login redirect | `WishlistProvider` shows the "wishlist full" notice once, then removes the parameter with `history.replaceState` |
