# Implementation Plan: Wishlist

**Branch**: `016-wishlist` | **Date**: 2026-11-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/016-wishlist/spec.md`

## Summary

Logged-in customers save products with a heart on every product card and product page, and see
them on a new `/wishlist` page. There they can move a product to the cart (one unit, under the
cart's existing rules) or remove it. Guests who press a heart are sent to log in with a wishlist
note and come back to the same page with the product saved.

Approach:
- **Storage**: one new table, `wishlist_items`, unique per user and product, cascading from users
  and products.
- **Saved hearts on static pages**: catalog pages stay static. A `WishlistProvider` reads the
  saved slugs from `GET /api/wishlist` in the browser, the same way the cart count works.
- **Heart form**: each heart is a progressively enhanced form posting an explicit `save` or
  `remove` intent to a Server Action, so it works without JavaScript.
- **Moving to the cart**: one transaction locks the user row, adds through the cart's own add
  logic (refactored to run inside a caller's transaction), and deletes the entry only if a unit
  was actually added. Any refusal rolls everything back.
- **Guests**: the login flow carries the chosen product as `wishlist=<slug>` next to the existing
  `reason` and `next` parameters.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (Server Actions, `refresh()`, route handler),
next-intl ^4.15.1, Prisma 7.10, Better Auth 1.7.23 (session reads only), Zod 4, shadcn/ui,
lucide-react. **No new dependencies.**

**Storage**: PostgreSQL 17. One new table, `wishlist_items`, through a generated Prisma migration
with no hand-written SQL ([data-model.md](./data-model.md)).

**Testing**:
- **Vitest**: `wishlist-rules.ts` (save decision, the 100 limit, move classification, return URL).
- **Playwright**:
  - `wishlist.spec.ts`: heart, guest flow, page, move, axe checks.
  - `wishlist-no-js.spec.ts`.
  - `wishlist-limits.spec.ts`, in the serial `catalog-mutating` project.

**Target Platform**: Vercel (Node runtime), modern browsers, phones first.

**Project Type**: Web application (single Next.js project).

**Performance Goals**:
- The heart's new state appears within 1 s (SC-002).
- Catalog pages keep their static or ISR rendering and gain one small no-store fetch only for
  logged-in users (FR-025, SC-007).
- `GET /api/wishlist` returns at most 100 slugs.

**Constraints**:
- Logged-in customers only.
- Every action works without JavaScript.
- No `.bind()` on Server Actions in client components.
- The user id is never taken from a form.
- No prices are stored.
- Text is in both languages, with RTL-safe placement (the heart at `end-2`).
- Pages and actions that read stock call `sweepOverduePayments` first.

**Scale/Scope**:
- At most 100 entries per customer.
- 1 new page, 1 API route and 3 Server Actions.
- About 8 new components and a change to the login flow.
- About 30 message keys per language.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | Every string (heart labels, notices, errors, login note, page, empty state, menu item) goes in both message files ([contracts/ui-wishlist.md](./contracts/ui-wishlist.md)). The heart uses `end-2`, and the stock badge stays at `start-2`. Names come from `localize.ts` with no fallback. The count is an ICU plural, and prices go through `Price`. | Pass |
| II. Type safety, server validation | Zod parses every action input (`locale`, `productSlug`, `intent`, `returnTo`) and the login page's `wishlist` parameter. The `WishlistActionState` union is typed, with no `any`. Prices are always read from the product. | Pass |
| III. Mobile-first, clear UX | The heart is a 44 px target on cards. Pending states (`aria-busy`, a disabled button, a spinner or pulse) and translated, actionable errors (wishlist full, with a link; the reason a move was refused). The empty state has a shop link. No `loading.tsx`: links show `PendingLinkIndicator`. Everything works without JavaScript (research R3, R6). | Pass |
| IV. Tested commerce logic | The save limit, idempotency and the move outcomes (which touch the cart and stock) are pure functions in `src/lib/wishlist/wishlist-rules.ts` with unit tests. The cart's add logic is reused, not copied, so its existing tests still cover the cart rules. | Pass |
| V. Built only when needed | A wishlist is not one of the listed future phases, and it has its own spec. Sharing, named lists, alerts, "move all" and admin views are not built. There are no placeholder tables or UI. | Pass |
| VI. Secure by default | Every action and the API read the session on the server. The data is scoped to the session user (FR-023). The login `next` is checked with the existing `returnPathSchema` (no open redirect), and the `wishlist` slug with `SLUG_PATTERN`. Prisma only; the one parameterized `SELECT … FOR UPDATE` follows the existing pattern. Logs carry ids only. | Pass |
| VII. Garden design, content rules | The heart is a Lucide line icon (1.25 stroke) with theme tokens (`primary`, `card`, `ring`) and brisk 150 ms transitions. The page uses `Card`, `Button`, `StockBadge` and `PageSection`. No new imagery and no faces. | Pass |
| VIII. Single currency, integers | Nothing monetary is stored. The page shows `priceMinor` through `Price`, and moving uses the cart, which totals from product prices. | Pass |

**Post-design re-check (after Phase 1)**: Pass. The design adds one table with no unused columns.
Sharing the toast with the cart (R9) and refactoring `addItemInTx` (R7) reuse existing code
rather than adding new layers. No deviations, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/016-wishlist/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R13
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes.md        # page, API, Server Actions, login changes
│   └── ui-wishlist.md   # provider, heart, page, toasts, message keys
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # + WishlistItem, User/Product relations
└── migrations/<ts>_wishlist/             # generated

src/lib/wishlist/
├── wishlist-rules.ts                     # MAX_WISHLIST_ITEMS, decideSave, classifyMove, wishlistReturnUrl (pure)
├── wishlist-store.ts                     # server-only: readWishlist, readSavedSlugs, saveToWishlist,
│                                         #   saveAfterLogin, removeFromWishlist, moveToCart
├── action-state.ts                       # WishlistActionState, WishlistErrorKey
└── log.ts                                # ids only

src/lib/cart/cart-store.ts                # addItem → addItemInTx(tx, …) + wrapper; returns previousQuantity/quantity
src/lib/catalog/localize.ts               # + localizeWishlistItem
src/lib/auth/login-reason.ts              # + "wishlist"

src/app/api/wishlist/route.ts             # GET saved slugs (private, no-store)
src/app/[locale]/wishlist/
├── page.tsx                              # dynamic, noindex, requireCustomer, sweep, list or empty
└── actions.ts                            # toggleWishlistAction, moveToCartAction, removeFromWishlistAction
src/app/[locale]/(auth)/login/
├── page.tsx                              # reads ?wishlist=<slug>, passes it to LoginForm
└── actions.ts                            # saveAfterLogin after keepGuestCart; wishlist=full on the redirect

src/components/wishlist/
├── wishlist-provider.tsx                 # saved-slug set, refetch rules, ?wishlist=full notice
├── wishlist-heart-form.tsx               # card and page variants
├── wishlist-item.tsx                     # one row on the page
├── move-to-cart-form.tsx
├── remove-from-wishlist-form.tsx
└── wishlist-empty.tsx

src/components/cart/cart-provider.tsx     # + wishlist toast kinds
src/components/catalog/product-card.tsx   # article relative; + heart (card variant)
src/app/[locale]/products/[productSlug]/page.tsx  # + heart (page variant) beside AddToCartForm
src/app/[locale]/layout.tsx               # + WishlistProvider inside CartProvider
src/components/auth/login-form.tsx        # + hidden wishlistProduct
src/components/layout/account-menu.tsx, header-account.tsx  # + "My wishlist"

messages/en.json, messages/ar.json        # accountMenu.wishlist, auth…reasons.wishlist, wishlist.*

tests/unit/wishlist-rules.test.ts
tests/e2e/wishlist.spec.ts
tests/e2e/wishlist-no-js.spec.ts
tests/e2e/wishlist-limits.spec.ts         # catalog-mutating project (playwright.config.ts)
```

**Structure Decision**: The store is one Next.js project. The wishlist follows the
`lib/<feature>` + `components/<feature>` + `app/[locale]/<route>` layout used by the cart,
checkout and account. CLAUDE.md gets a short **Wishlist** entry in Project Overview and
Architecture when the feature is implemented.

## Complexity Tracking

No Constitution Check violations.
