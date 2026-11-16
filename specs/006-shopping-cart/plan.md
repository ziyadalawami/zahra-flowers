# Implementation Plan: Shopping Cart

**Branch**: `006-shopping-cart` | **Date**: 2026-11-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/006-shopping-cart/spec.md`

## Summary

Shoppers can add products from every product card and from product pages, review and change
their cart on `/cart`, and always see the item count in the header. Guests keep their cart on
their device for 30 days; customers keep it in their account on every device, and a guest's cart
is merged into the account at login.

Technical approach:
- **Data**: two new tables, `carts` (one owner: a user or a hashed guest token) and `cart_items`
  (one line per product, quantity 1–10, no stored price), in one migration (R1, data-model).
- **Rendering**: catalog pages stay static. Only the cart page is dynamic; the header count is
  fetched in the browser from `GET /api/cart`, like the session (R2).
- **Changes**: Server Actions bound with `useActionState`, so add, change and remove work
  without JavaScript. They validate with Zod and return the new count (R3).
- **Rules**: one pure, unit-tested module for quantities, totals, the badge text and the login
  merge (R5, R6). Adds are one atomic SQL upsert capped at 10 (R8).
- **Login merge**: inside the existing login Server Action, right after sign-in (R6).
- **Notice**: Radix Toast from the installed `radix-ui` package; no new dependency (R10).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**:
- Existing: Next.js 16.4.6 (App Router, Server Actions, `refresh` from `next/cache`), React
  19.3.0 (`useActionState`), next-intl 4, Prisma 7.10, Better Auth 1.7.23, Zod 4, Tailwind CSS
  4.3.3, shadcn/ui on `radix-ui` (Toast, new to the project), lucide-react.
- No new runtime or dev dependency.

**Storage**: PostgreSQL 17 through Prisma. One new migration, `cart`
([data-model.md](./data-model.md)), with two hand-written CHECK constraints.

**Testing**:
- Vitest: `cart-rules.test.ts` (quantity parsing, capping, totals, badge text, merge cases).
- Playwright: `cart.spec.ts` (adding, cart page, Arabic, no-JavaScript, axe) and
  `cart-account.spec.ts` (persistence, merge at login, second device, logout, session expiry),
  `cart-limits.spec.ts` (50-line limit, removed product, guest-cart creation limit) and
  `cart-header.spec.ts` (badge, plurals, two tabs).
- Existing 004/005 e2e specs updated for the new card markup where selectors change.

**Target Platform**: Modern evergreen browsers (e2e on Chromium), phones from 360 px up, a Node
server (Vercel).

**Project Type**: Web application (one Next.js app).

**Performance Goals**: The toast and updated count within 1 second of an add (SC-002): one
Server Action round trip with two small queries; no page re-render except the once-a-day guest
cookie refresh (R4).

**Constraints**:
- Add, change and remove work without JavaScript (FR-006).
- Catalog pages must stay prerendered (R2); no `loading.tsx` on catalog routes (004 R15).
- Prices and totals only from the database, as integer minor units (Principles II, VIII).
- Arabic is right-to-left with no letter-spacing; literal UI text is a lint error.

**Scale/Scope**:
- Tens of products; at most 50 lines × 10 per cart.
- One new page implementation (`/cart`), one new route handler, three Server Actions, one changed
  login action.
- About 10 new components and 4 new modules in `src/lib/cart/`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | All cart text is in both message files (contracts/ui-cart.md), with ICU plurals for counts including Arabic's six forms. Product names come from the existing bilingual columns through `localize-cart.ts`. The toast viewport, cart lines and steppers use logical utilities; the cart page is reviewed in both locales (quickstart step 5) | ✅ |
| II. Type safety & validation | No `any`. Every action validates `productId`, `quantity` and locale with Zod on the server; the form never sends a price, total or cart id. Prices and totals are computed on the server from `priceMinor` (FR-017) | ✅ |
| III. Mobile-first UX | Phone layout first: stacked lines, full-width toast above the bottom edge. Pending states on every add, quantity change and remove; the header cart link shows a pending bar while the cart page loads (no `loading.tsx`, research R13). Every error is a translated, actionable message (`cart.errors.*`); the empty state links to the shop. Steppers, remove buttons and toasts are keyboard-usable with product-specific labels | ✅ |
| IV. Tested commerce logic | Quantity rules, line and cart totals and the merge are pure functions in `src/lib/cart/cart-rules.ts` with unit tests; e2e covers the flows | ✅ |
| V. Built only when needed | No checkout button, delivery, tax, coupons, stock or saved-for-later. No columns for future phases: the cart stores no price and no gift message. The cart stays easy to extend: a checkout can read `CartView`, and discounts can plug into `cartTotalMinor` | ✅ |
| VI. Secure by default | No new secrets. Guest tokens are random, `HttpOnly`, and stored only as hashes. New guest carts are limited to 30 per connection per hour (R4). A failed login merge keeps the guest cart (R6). Every write is scoped to the cart resolved from the session or cookie on the server, never an id from the form (FR-027). Server Actions' origin check plus `SameSite=Lax` cover cross-site posts. Prisma throughout; the one raw statement is a parameterized `$executeRaw` template (R8). Logs carry cart and user ids only | ✅ |
| VII. Garden design & content | Product photos in cart lines are the existing real photos. The toast, steppers and lines use shadcn/ui pieces and theme tokens (no new colors). No illustrations or people | ✅ |
| VIII. Single currency & integer prices | All amounts are integer minor units of `STORE_CURRENCY`; totals use safe-integer checks; every amount is shown through `Price` | ✅ |
| Tech stack | Existing stack only. Schema change is a committed migration. Radix Toast ships inside the already-installed `radix-ui` package, so no new dependency is added | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations.
- `ProductCard` stops being one big link (R11). This changes 004's card contract, not a
  constitution rule, and keeps the card's link, photo and hover behaviour.
- Without JavaScript, static pages cannot show the header count (R2). The add itself still works
  and confirms inline, and the cart page is exact. The spec's User Story 1 scenario 7 states this.

## Project Structure

### Documentation (this feature)

```text
specs/006-shopping-cart/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R14
├── data-model.md        # Phase 1: schema, constraints, read models, pure functions
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes.md        # Cart page, GET /api/cart, Server Actions, cookies, login change
│   └── ui-cart.md       # Components, slots, message keys
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # + CartNotice, Cart, CartItem; User.cart, Product.cartItems
└── migrations/<timestamp>_cart/          # new, + two CHECK constraints

src/
├── app/
│   ├── api/cart/route.ts                 # new: GET summary (no-store)
│   └── [locale]/
│       ├── layout.tsx                    # + CartProvider
│       ├── cart/
│       │   ├── page.tsx                  # replaces placeholder: dynamic, noindex
│       │   ├── (no loading.tsx: research R13)
│       │   └── actions.ts                # new: add / set quantity / remove
│       ├── (auth)/login/actions.ts       # + merge guest cart after sign-in
│       └── products/[productSlug]/page.tsx  # AddToCartButton → AddToCartForm variant="page"
├── components/
│   ├── cart/                             # new folder
│   │   ├── cart-provider.tsx             # client: count, toasts, refetch rules
│   │   ├── header-cart-link.tsx          # client: icon + badge
│   │   ├── add-to-cart-form.tsx          # client
│   │   ├── quantity-stepper.tsx          # client
│   │   ├── cart-line.tsx                 # client
│   │   ├── cart-summary.tsx
│   │   ├── cart-notices.tsx
│   │   └── cart-empty.tsx
│   ├── catalog/
│   │   ├── product-card.tsx              # article: link + AddToCartForm variant="card"
│   │   └── add-to-cart-button.tsx        # removed
│   ├── layout/site-header.tsx            # cart Link → HeaderCartLink
│   ├── style-guide/                      # + cart samples
│   └── ui/toast.tsx                      # new (shadcn-style wrapper over Radix Toast)
├── lib/cart/                             # new folder
│   ├── cart-rules.ts                     # pure: limits, quantities, totals, badge, merge
│   ├── cart-store.ts                     # server-only: Prisma reads and writes, owner resolution
│   ├── guest-token.ts                    # server-only: token creation, hashing, cookie options
│   └── localize-cart.ts                  # one-language CartView
messages/en.json, messages/ar.json        # cart.* keys (contracts/ui-cart.md); product.addToCart* removed

tests/
├── unit/cart-rules.test.ts               # new
└── e2e/
    ├── cart.spec.ts                      # new (includes javaScriptEnabled: false)
    ├── cart-account.spec.ts              # new
    ├── cart-header.spec.ts               # new
    ├── cart-limits.spec.ts               # new: temporary products via the DB helper
    ├── helpers/cart.ts                   # new: seed prices, expected totals
    ├── product.spec.ts                   # notice test replaced by add-to-cart
    └── layout.spec.ts                    # keyboard order: cart link name may include the count
```

**Structure Decision**: The existing single Next.js app layout. Cart logic gets its own
`src/lib/cart/` and `src/components/cart/` folders beside `catalog/`. `CLAUDE.md` gets a "Cart"
entry under Architecture and the "no cart logic" line is updated during implementation.

## Complexity Tracking

No constitution violations to justify.
