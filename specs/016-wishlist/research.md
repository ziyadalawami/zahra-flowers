# Research: Wishlist

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-22

The Technical Context had no open unknowns: the stack, storage and test tools are the existing
ones. Each entry below records one design decision, the reason for it, and the alternatives that
were rejected.

## R1. Storage: one `wishlist_items` table

**Decision**: Add a `WishlistItem` model (`wishlist_items`): `id`, `userId`, `productId`,
`createdAt`. It has `@@unique([userId, productId])` and `@@index([userId, createdAt])`, and both
foreign keys use `onDelete: Cascade`. There is no "wishlist" parent row: a customer's wishlist is
simply their entries.

**Rationale**:
- The unique pair makes "each product at most once" (FR-019) a database guarantee, so two tabs
  can never list a product twice.
- Cascading from users covers FR-024: the wishlist is removed with the account.
- Cascading from products covers FR-020: a deleted product disappears from every wishlist and
  from the count, with no extra code. The cart, by contrast, keeps a row with a null product
  (006) because it has to announce the loss. The spec says a wishlist needs no notice, so there
  is nothing to keep.
- A parent table would hold nothing except the user id.

**Alternatives rejected**:
- A `wishlist` parent table mirroring `carts`: it is only needed for guest owners, and there are
  no guest wishlists.
- A product-id array column on `users`: it has no foreign keys (deleted products would linger),
  no ordering by saved time, and it can't be locked or counted cleanly.

## R2. Showing saved hearts while catalog pages stay static

**Decision**: Add a `WishlistProvider` (a client component in the locale layout, next to
`CartProvider`). For a logged-in user it reads `GET /api/wishlist`, which returns
`{ slugs: string[] }` with `Cache-Control: private, no-store`, and keeps a `Set` of saved product
slugs. It reads again when the session user changes (login and logout), when the page comes back
from the back/forward cache (`pageshow` with `persisted`), and when the tab becomes visible again.
This is the same pattern as the cart count in 006 research R2/R7. For guests it never fetches and
the set stays empty, so every heart shows as an outline (FR-007).

**Rationale**:
- The shop, category, occasion, home and product pages are prerendered or cached (004 R15, 005).
  Reading the session on the server to mark hearts would make every one of them dynamic and
  per-user, which breaks FR-025 and SC-007.
- One request per page view answers for every heart on the page.
- At most 100 slugs (R8) keeps the response small (about 4 KB at most).
- Slugs are what cards and product pages already carry, and they are public anyway.

**Alternatives rejected**:
- Server-rendered states: rejected for the reason above.
- One request per heart: dozens of requests on a shop page.
- Sending product ids: the views don't carry them, and slugs are enough.

## R3. The heart control: a form, progressively enhanced

**Decision**: `WishlistHeartForm` (client) is a `<form>` whose action is passed straight to
`useActionState(toggleWishlistAction, …)`. It has hidden `locale`, `productSlug`,
`intent=save|remove` and `returnTo` fields and a submit `Button` holding a Lucide `Heart`.

- **With JavaScript**: the shown state comes from the provider's set, and `intent` follows it.
  While pending, the button is disabled, `aria-busy` is set and the heart pulses (respecting
  `motion-reduce`). On success the provider's set is updated (`markSaved` / `markRemoved`), so
  every heart for that product on the page agrees (FR-003), and a notice shows. On failure the
  set is left alone, so the heart keeps its previous state (FR-004), and an error notice shows.
- **Before hydration or without JavaScript**: the server-rendered heart is an outline with
  `intent=save`, because the server render doesn't know the user. After a post, React re-renders
  the same page with the action's state, and the heart shows that result: filled with
  `intent=remove` after a save, plus a short status line under it like `AddToCartForm`'s. This
  satisfies FR-006 ("return to the same page, where the heart shows the new state").
- Both intents are idempotent. Saving a saved product succeeds, and removing an unsaved one
  succeeds. So a no-JavaScript visitor who presses an outline heart for a product that is already
  saved simply confirms it (the spec edge cases).
- Accessibility (FR-005): `aria-pressed` gives the saved state. The `aria-label` comes from
  `wishlist.heart.save` / `wishlist.heart.remove` with `{name}`. The icon has `aria-hidden`.

**Rationale**:
- This copies the proven `AddToCartForm` pattern, including the rule never to `.bind()` a Server
  Action in a client component (CLAUDE.md, Cart).
- An explicit intent rather than a server-side toggle means a double press, or a stale tab, can
  never flip the state back the wrong way.

**Alternatives rejected**:
- A server-side "toggle" intent: a no-JavaScript visitor who doesn't know the current state could
  remove a product while meaning to save it.
- Optimistic updates (`useOptimistic`): the save takes well under a second (SC-002), and showing
  a pending state is what FR-004 asks for. A rollback flicker on errors is worse.
  **Revised 2026-11-25 (owner's choice):** the heart now changes at once after hydration. It
  stays disabled while the post is in flight (still FR-004's pending state and single press),
  and a failure restores the previous state through `WishlistProvider` and shows the error
  notice. Without JavaScript nothing changes.

## R4. Where the heart sits

**Decision**:
- **Product card**: the `<article>` becomes `relative`, and the heart form sits absolutely in the
  photo's top-end corner (`top-2 end-2`), outside the product `Link`, because a button can't sit
  inside a link (006 R11). That is the corner away from the stock badge, which is checked in both
  directions. It is a 44 × 44 px round target on a translucent `bg-card/80` backdrop, so it stays
  visible on light and dark photos, with `ring` focus styles.
- **Product page**: the heart sits next to the "Add to cart" button, as an `outline` `Button` with
  the icon and a visible label ("Save to wishlist" / "Saved to wishlist").
- In both places the filled heart uses `fill-current text-primary` and the outline uses
  `text-foreground`. Strokes are 1.25, with 150 ms colour and fill transitions.

**Rationale**: FR-001 says the heart must not hide the photo's subject or the "Add to cart"
button, and must work in both directions (logical `end-2`). The card's bloom hover photo sits
below it in the stacking order. The visible label on the product page suits the larger layout and
gives touch users clear wording.

**Alternatives rejected**:
- A heart beside the card's "Add to cart" button: it squeezes the full-width button on two-column
  phone grids.
- A heart inside the link area: invalid HTML (a button inside a link).

## R5. Guests: from a heart to the login page and back, with the product saved

**Decision**:
- `toggleWishlistAction` reads the session first. With no session it saves nothing and calls
  `redirect` (from `@/i18n/navigation`) to
  `/login?reason=wishlist&next=<returnTo>&wishlist=<productSlug>`. This happens only for
  `intent=save`; a `remove` without a session just redirects to log in without a product.
- The same server redirect serves JavaScript and no-JavaScript posts (FR-007, US2 scenario 6).
- `returnTo`: the hidden field starts as next-intl's `usePathname()` (rendered on the server).
  After hydration an effect appends `window.location.search`, so filtered or paged shop views
  come back intact. The action checks it with the existing `returnPathSchema(locale)` and falls
  back to `/` if it is invalid.
- **Login page**:
  - `"wishlist"` is added to `LOGIN_REASONS`, and the page shows the note `auth.login.reasons.wishlist`.
  - The page reads `wishlist` from `searchParams`, checks it with the slug schema, and passes it to
    `LoginForm` as a hidden `wishlistProduct` field.
  - After a successful login, `loginAction` calls `saveAfterLogin(userId, slug)`, after
    `keepGuestCart` and with the same best-effort rule: it never fails the login.
- **Results**:
  - Saved, or already saved: redirect to `next`.
  - Unknown product: redirect to `next` silently (US2 scenario 4).
  - Wishlist full: redirect to `next` with `wishlist=full` appended. `WishlistProvider` reads that
    parameter once after hydration, shows the "wishlist full" notice, and removes it with
    `history.replaceState`. Without JavaScript this one message doesn't appear, which is
    acceptable: the heart is simply not filled.
- The wishlist page's own guard sends guests to `/login?reason=wishlist&next=/wishlist` (FR-009).
- Sign-up doesn't carry the product (clarification, Session 2026-11-22).

**Rationale**:
- This reuses the login page's `reason` and `next` machinery from 007/008/009.
- Carrying the slug in the URL needs no cookie and no table. A forged slug can only save an
  existing public product to the account that logs in, which is the same power as pressing the
  heart.

**Alternatives rejected**:
- A short-lived "pending save" cookie: it needs extra state and cleanup, for one value that fits
  in the URL.
- Opening the login page in a dialog: there's no such pattern in the store, and it doesn't work
  without JavaScript.

## R6. The wishlist page: `/wishlist`

**Decision**:
- **Route**: `src/app/[locale]/wishlist/page.tsx`, dynamic and `noindex` (FR-018), with no
  `loading.tsx`. Links to it show `PendingLinkIndicator`, like `/orders` and `/account` (007 R11).
- **Guard**: `requireCustomer(locale, "/wishlist", "wishlist")`, the helper the `/account` pages use.
- **Reading**:
  - The page first calls `sweepOverduePayments("page")`, because it shows stock (CLAUDE.md,
    Payments hosting limit).
  - It then reads the entries newest first through `readWishlist(userId)`
    (`src/lib/wishlist/wishlist-store.ts`, server-only, not cached). Each entry brings the
    product's slug, names, `priceMinor`, `stock` and main photo (position 1, as in `CARD_IMAGES`).
  - The rows are localized through a new `localizeWishlistItem` in `src/lib/catalog/localize.ts`,
    the only file that reads `*En`/`*Ar` fields. `inStock` is `stock > 0`, and the count is never
    sent.
- **Layout**: a page heading with the count (ICU plural), then a list (`<ul>`) of `WishlistItem`
  rows:
  - photo: 4:5 thumbnail;
  - name: a link to the product page;
  - price: through `Price`;
  - stock: a `StockBadge` when sold out;
  - actions: a "Move to cart" form, disabled when sold out (FR-014), and a "Remove" form.
  - Rows are cards stacked on phones and a two-column grid from `md`.
- **Empty state**: `WishlistEmpty` has a heart illustration line, the explanation and a shop
  link (FR-017).
- **After an action** (FR-016):
  - With JavaScript, the action calls `refresh()` (from `next/cache`, as the cart actions do), so
    the list and count re-render in place. The client then updates the header count with
    `useCart().setTotalQuantity` and shows a notice.
  - Without JavaScript, the posted page re-renders with an inline status line.

**Rationale**:
- A top-level `/wishlist` matches `/orders`, the other per-customer list in the account menu.
- Reading the database directly, without caching, keeps per-user data out of the shared catalog
  caches.

**Alternatives rejected**:
- `/account/wishlist`: the `/account` sections are profile settings. The wishlist is a shopping
  list, like `/orders`.
- Caching with `unstable_cache` per user: it gains little for a page one person sees, and it risks
  stale stock.

## R7. "Move to cart" is one transaction

**Decision**:
- **Cart store change**: refactor `addItem` in `src/lib/cart/cart-store.ts` into
  `addItemInTx(tx, input)`, holding the existing body, plus the existing `addItem` wrapper, which
  opens the transaction and sweeps stale guest carts. `addItemInTx` also returns
  `previousQuantity` and `quantity`, the line's quantity before and after the write.
- **`moveToCart(userId, productSlug)`** (`wishlist-store.ts`) runs one `prisma.$transaction`:
  1. Lock the user row (`SELECT … FOR UPDATE`, parameterized). This is the same first lock as
     `placeOrder` and the address store, so the lock order stays user → cart rows.
  2. Find the entry by the product's slug. If there is none, the result is `notSaved` (removed in
     another tab or already moved).
  3. Call `addItemInTx(tx, { owner: { kind: "user", userId }, productSlug, quantity: 1 })`.
  4. Pass the result to the pure `classifyMove` (R8):
     - a cart refusal maps to `outOfStock`, `cartFull` or `productNotFound`;
     - success with `quantity === previousQuantity` maps to `limitReached` (already at 10 or at
       the stock).
     - Any refusal throws a private `MoveRefused` error carrying the reason, so the transaction
       rolls back and even an empty cart created on the way is undone. It is caught outside the
       transaction and turned into the result.
  5. Otherwise, delete the entry and commit. The result is `{ ok: true, totalQuantity,
     productName }`.

**Rationale**:
- FR-012 requires both changes or neither.
- Reusing the cart's own add keeps a single implementation of the cart rules: the per-product
  limit, the stock cap, 50 lines and the atomic `LEAST` upsert (006 R8, 011 R5).
- Checking `quantity > previousQuantity` is the one way to tell "added 1" from "capped at the
  limit", because the upsert never lowers a line.

**Alternatives rejected**:
- Calling `addItem`, then deleting the entry in a second transaction: a crash in between leaves
  the product in both places, and the delete can't be rolled back if it fails.
- Adding `quantity > previousQuantity` checks inside the cart action: it would change the
  behaviour of "Add to cart", which treats capped adds as a success with a notice.

## R8. Pure rules and limits

**Decision**: `src/lib/wishlist/wishlist-rules.ts` (pure, unit-tested in
`tests/unit/wishlist-rules.test.ts`) holds:

- `MAX_WISHLIST_ITEMS = 100`.
- `decideSave({ alreadySaved, count })`, which returns `"alreadySaved" | "full" | "insert"`. An
  already saved product is never refused, even with a full wishlist.
- `classifyMove(cartResult)`, which maps the cart's result to `ok | outOfStock | cartFull |
  limitReached | productNotFound`.
- `wishlistReturnUrl(next, outcome)`, which appends `wishlist=full` to the login redirect target
  (R5) while keeping any existing query string.

`saveToWishlist(userId, slug)` (`wishlist-store.ts`) runs in one transaction: it locks the user
row, looks up the product (`productNotFound` if missing), finds any existing entry, counts the
entries, applies `decideSave`, and inserts if allowed. Sold-out products save normally (US1
scenario 7). `removeFromWishlist(userId, slug)` is a plain `deleteMany` scoped to the user, and
removing nothing still succeeds (spec edge case).

**Rationale**:
- Locking the user row serializes a customer's own writes, so two tabs can't both pass the
  100-limit check. This is the same technique as the 10-address limit (009).
- Constitution IV asks for unit tests on the rules. FR-027 names one entry per product, the 100
  limit and the move outcomes.

**Alternatives rejected**:
- A database CHECK or trigger counting rows: it can't be expressed as a CHECK, and a trigger is
  hand-written SQL that hides the rule from the tests.
- An advisory lock: the user-row lock already exists as the project's convention.

## R9. One notice system for the cart and the wishlist

**Decision**:
- Extend `CartProvider`'s single Radix Toast with wishlist kinds, with their text in the
  `wishlist.toast` messages:
  - `wishlistSaved`
  - `wishlistRemoved`
  - `wishlistMoved`, which has the "View cart" action
  - `wishlistFull`
  - `wishlistError`, with a `WishlistErrorKey`
- `WishlistProvider` and the wishlist forms call `useCart().showNotice`.

**Rationale**: The store already guarantees "one notice at a time" (006 FR-004). A second toast
viewport could stack two notices over each other on phones. Moving to the cart is also a cart
event.

**Alternatives rejected**: A separate wishlist toast provider: it would mean two live regions and
overlapping toasts.

## R10. Account menu entry

**Decision**: Add "My wishlist" (`accountMenu.wishlist`) after "My orders" in both the desktop
`AccountMenu` and the mobile menu's account links, pointing to `/wishlist` with
`PendingLinkIndicator`. There is no header icon (clarification, Session 2026-11-22). `/wishlist`
is not added to `NAV_ITEMS`.

## R11. Server actions and their inputs

**Decision**:
- The actions live in `src/app/[locale]/wishlist/actions.ts`: `toggleWishlistAction`,
  `moveToCartAction` and `removeFromWishlistAction`.
- Each one parses with Zod: `locale` (via `parseActionLocale`), `productSlug` (`SLUG_PATTERN`,
  `SLUG_MAX_LENGTH`, as the cart does), `intent` (`z.enum(["save","remove"])`) and `returnTo`
  (`returnPathSchema`).
- Each reads the session on the server. The user id never comes from the form (FR-022, FR-023).
- Each returns a `WishlistActionState`: a discriminated union with `nonce`, `saved: boolean`,
  `productName` in the page's language, `totalQuantity` for moves, and an error key. It never
  carries a price.
- `moveToCartAction` calls `sweepOverduePayments("action")` first, like `addToCartAction`, because
  it reads stock.
- Error keys (`wishlist.errors.*`): `productNotFound`, `wishlistFull`, `outOfStock`, `cartFull`,
  `limitReached`, `notSaved`, `unexpected`.

## R12. Logging

**Decision**: `src/lib/wishlist/log.ts` writes structured lines with ids only (user id, product
id). It logs only unexpected errors, refused saves because the list is full, and failed
saves after login. Normal saves, removals and moves are not logged. This follows the "ids only"
rule from 002/007/008/009.

## R13. Tests

**Decision**:
- **Unit**: `wishlist-rules.test.ts`, covering `decideSave` at 99, 100 and already saved,
  `classifyMove` for every cart outcome including capped-without-change, and the return URL
  builder. A test for `addItemInTx`'s new before/after quantities joins the existing cart tests
  where they test pure helpers. Message parity and lint run as usual.
- **E2E** (`tests/e2e/wishlist.spec.ts`, default project; fresh accounts and IPs, seeded products):
  - saving and removing from a card and from a product page in English and Arabic;
  - the state agreeing on another page and in a second browser context;
  - the guest flow (heart, then login with the note, then back on the same filtered shop URL with
    the heart filled);
  - the wishlist page guard;
  - move to cart, with the header count rising by 1 and the product leaving the list;
  - removing, and the empty state;
  - axe checks on `/wishlist` and a card heart in both languages.
- **E2E** (`tests/e2e/wishlist-limits.spec.ts`, serial `catalog-mutating` project, because it
  creates temporary products):
  - a sold-out saved product can't be moved;
  - a product already at the cart limit is refused and kept;
  - a deleted product vanishes from the list;
  - the 100 limit, with the rows seeded directly through the database helper.
- **No-JavaScript** (`tests/e2e/wishlist-no-js.spec.ts`, scripts turned off, like
  `account-no-js.spec.ts`): saving and removing with the heart on the shop, the guest redirect to
  log in, and moving and removing on `/wishlist`.
