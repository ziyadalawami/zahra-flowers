# Research: Shopping Cart

Phase 0 output for [plan.md](./plan.md). Each entry records a decision, why it was made, and what
else was considered. Sources checked: Next 16.4.6 docs in `node_modules/next/dist/docs/`
(`01-getting-started/07-mutating-data.md` on Server Actions, cookies and progressive enhancement;
`03-api-reference/04-functions/refresh.md`), Better Auth 1.7.23 as configured in
`src/lib/auth/auth.ts`, the login action (`src/app/[locale]/(auth)/login/actions.ts`), the
header (`site-header.tsx`, `header-account.tsx`), the catalog components, and 004/005 research.

## R1. Where carts are stored

**Decision**: Both guest and account carts live in PostgreSQL, in two new tables, `carts` and
`cart_items` ([data-model.md](./data-model.md)). A cart has exactly one owner: either a user
(`userId`, unique) or a guest token (`guestTokenHash`, unique). The guest is identified by an
opaque random token in an `HttpOnly` cookie; the database stores only its SHA-256 hash.

**Rationale**:
- Prices and totals must be computed on the server from database prices (FR-017, constitution
  II), so the server must know the cart's lines anyway.
- One storage model for guests and customers means one set of read, write and merge functions,
  and the login merge is a database operation between two rows (R6).
- Add, change and remove must work without JavaScript (FR-006); a cookie plus a server-side cart
  works with plain form posts, while browser storage would not.
- Storing only the token's hash means a database leak does not let anyone take over a guest's
  cart cookie.

**Alternatives considered**:
- *Guest cart in `localStorage`, account cart in the database*: no server-side prices without a
  second sync path, does not work without JavaScript, and needs a client-side merge.
- *Guest cart serialized into a signed cookie*: no table for guests, but a 50-line cart
  approaches cookie size limits, every request carries it, and a stale cookie can resurrect
  removed products.
- *Better Auth's anonymous plugin*: turns every visitor into a user row and session; much heavier
  than a cart token and changes the auth model the 002 feature was tested against.

## R2. Keeping catalog pages static

**Decision**: Catalog and content pages stay statically rendered (product, home and occasion
pages keep `revalidate = 300`; the shop stays as in 005). Only the cart page reads cookies and is
dynamic. The header's cart count is read in the browser by a client `CartProvider`, from
`GET /api/cart` (`Cache-Control: no-store`), the same way the header reads the session today
(002 research R3).

Without JavaScript the count cannot be shown on static pages; the add still works, the add form
shows its result inline, and the cart page always shows the exact contents. The spec's User
Story 1 scenario 7 is worded to match.

**Rationale**: Reading cookies in the layout would make every page dynamic, undoing the
prerendering 004 and 005 rely on (and 004 R15's warning about slower first paint). Fetching one
small number after hydration costs one request per page view and keeps the CDN cache.

**Alternatives considered**: a server-rendered count in the layout (every page dynamic);
putting the count in a non-`HttpOnly` cookie the browser reads (two sources of truth that drift
when the account cart changes on another device).

## R3. Changing the cart: Server Actions

**Decision**: Every change is a Server Action in `src/app/[locale]/cart/actions.ts`:
`addToCartAction`, `setCartQuantityAction`, `removeCartItemAction`. Forms bind them with
`useActionState`, as the auth forms do, so they submit before hydration and without JavaScript
(the Next docs confirm progressive enhancement for Server Action forms). Each action:
1. validates its input with Zod (`productId`, `quantity`, the page locale), never trusting a
   price or total from the form (FR-017, FR-019);
2. finds the current cart owner (session user, else guest cookie);
3. writes through `src/lib/cart/cart-store.ts`;
4. returns a `CartActionState` with the new total quantity and a notice key, so the header count
   and the notice update without another request (FR-012, SC-002).

Actions on the cart page also call `refresh()` from `next/cache`, so the server-rendered lines and
totals re-render. Add actions do not, because the page they run on does not show the cart.

**Rationale**: Server Actions are the project's form pattern (CLAUDE.md "Forms") and come with
Next's built-in origin check against cross-site posts. Returning the summary avoids a second
round trip.

**Alternatives considered**: route handlers with `fetch` (no progressive enhancement, and a CSRF
check to write by hand); optimistic client state with background sync (two sources of truth for
prices).

## R4. Guest cookie

**Decision**: Cookie `cart_token`: 32 random bytes, base64url; `HttpOnly`, `SameSite=Lax`,
`Secure` in production, `Path=/`, `Max-Age` 30 days (FR-023). It is set only when a guest first
adds a product, so visitors who only browse get no cookie and no database row. The expiry slides:
an action re-sets the cookie when the cart's `updatedAt` is more than a day old, so it is re-sent
at most once a day per guest. A guest cart whose `updatedAt` is older than 30 days is treated as
missing by every read (`GET /api/cart` and the cart page never write); actions delete it when
they touch it. When a new guest cart is created, stale guest carts are also deleted in the same
request (bounded batch of 100), so abandoned carts do not pile up without a scheduled job.

**Abuse limit**: each new guest cart stores `deviceKey`, the same keyed HMAC of the client IP the
login throttle uses (`deviceKey()` and `getClientIp()` in `src/lib/auth/throttle-store.ts`). A
request that would create a 31st guest cart within one hour for the same `deviceKey` is refused
with `tooManyCarts`; adding to an existing cart is never limited. The e2e tests already give every
test its own `X-Forwarded-For` IP (`tests/e2e/helpers/users.ts`), so they never hit the limit.

**Rationale**: Setting a cookie in a Server Action makes Next re-render the current page and its
layouts; limiting re-sets to once a day keeps most adds fast (SC-002) while still giving "30 days
after the last change". `SameSite=Lax` plus Server Actions' origin check covers cross-site posts.

**Alternatives considered**: re-setting the cookie on every change (an extra page render on
every add); a cron job for cleanup (the project has no scheduler, and Vercel cron is a new moving
part for little gain at this scale); no creation limit (anyone could fill the `carts` table with
scripted posts, since each cookieless add creates a row); reusing `auth_throttle_events` (its
`emailKey` is required and the table belongs to auth).

## R5. Quantity rules and money: one pure module

**Decision**: `src/lib/cart/cart-rules.ts` holds the constants and pure functions:
`MAX_QUANTITY_PER_PRODUCT = 10`, `MAX_CART_LINES = 50`, `quantitySchema` (Zod: integer 1–10,
accepts Arabic-Indic digits like 005's price input), `addQuantity(current, added)` (returns the
capped quantity and whether it was capped), `lineTotalMinor`, `cartTotalMinor`,
`totalQuantity`, `formatBadgeCount` ("99+" rule, FR-021) and `mergeCartLines` (R6). All money is
integer minor units; totals use `Number.isSafeInteger` checks like `money.ts`.

**Rationale**: Constitution IV requires prices, totals and the merge to be tested as plain
functions; keeping the rules in one module means the cart page, the header and the actions can
never disagree.

**Alternatives considered**: computing totals in SQL (harder to unit-test; still needs the same
rules for the header).

## R6. Merging the guest cart at login

**Decision**: The login action calls `mergeGuestCartIntoAccount(userId, guestToken)` right after
`auth.api.signInEmail` succeeds, then deletes the `cart_token` cookie. In one transaction it reads
both carts, runs the pure `mergeCartLines(accountLines, guestLines)`, writes the result into the
account cart (creating it if needed), and deletes the guest cart. The merge rules (clarified in
the spec) are: products in one cart are kept; quantities of products in both are added and capped
at 10; if the result exceeds 50 lines, account lines are kept first and guest lines follow in the
order they were added until the limit. If anything was capped or left out, the account cart
records a pending notice (`Cart.pendingNotices`), shown on the cart page until the shopper
dismisses it (R13, FR-025). The cookie is deleted **only after the merge transaction commits**. A
merge failure is logged and never blocks the login; the cookie and the guest cart are kept, so the
merge runs again at the next login and nothing the guest added is lost. (While logged in, the
session owns the cart and the leftover cookie is ignored, R7.)

The login action is the only place a session starts: sign-up has `autoSignIn: false`, email
verification has `autoSignInAfterVerification: false`, and password reset does not sign in
(`src/lib/auth/auth.ts`). Story 4 scenario 7 (sign up, verify, log in) therefore goes through the
same merge.

**Rationale**: Doing it inside the existing Server Action keeps it on the server, inside the
throttled, validated flow, with no extra request and no reliance on Better Auth internals.

**Alternatives considered**: a Better Auth `databaseHooks.session.create.after` hook (runs for
every session creation, but has no clean access to the request's cookies and couples the cart to
auth internals pinned at 1.7.23); merging in the browser after login (unreliable if the tab
closes; no JavaScript, no merge).

## R7. Logout

**Decision**: Nothing in the cart changes on logout (FR-026). The account cart stays in the
database. The guest cookie was removed at login, so after logout the visitor has no cart and
the header shows no count. (If that login's merge failed, the cookie was kept on purpose, R6:
the guest cart shows again after logout and merges at the next login. A logged-in session always
wins over a leftover cookie.) `CartProvider` refetches the count whenever the session's
user id changes (it already re-renders on `useSession`), on `pageshow` from the back/forward
cache, and when the tab becomes visible again.

**Rationale**: Matches the spec, and the visibility refetch also covers the "two tabs" edge case
cheaply.

## R8. Two tabs, double clicks and races

**Decision**: `cart_items` has a unique key on `(cart_id, product_id)`. Adding uses one
parameterized `INSERT … ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity =
LEAST(cart_items.quantity + EXCLUDED.quantity, 10)` through Prisma's `$executeRaw` tagged
template (constitution VI allows parameterized raw SQL), inside a transaction that first checks
the 50-line limit for a new product. Setting a quantity is a plain `update`; removing is
`deleteMany` scoped by cart id (so a stale form for another cart cannot touch it). The cart's
`updatedAt` is bumped on every change. The add button is disabled while its action is pending
(FR-005).

**Rationale**: The atomic upsert guarantees one line per product and correct quantities even
when two tabs add at once, without application-level locking.

**Alternatives considered**: read-then-write in an interactive transaction at `Serializable`
isolation with retries (more code, retries to test); Prisma `upsert` with `increment` (cannot
cap at 10 atomically).

## R9. Products leaving the store

**Decision**: `cart_items.product_id` is nullable with `onDelete: SetNull`. A line whose product
was deleted keeps existing with a null product. Reads never write: every read leaves such lines
out of the lines, totals, count and the 50-line limit, and the cart page reports how many there
are as a `productsRemoved` notice (FR-020). The lines are deleted when the shopper dismisses the
notices (R13). Lines with a product always read the product's current price (no price is stored,
Edge Cases).

**Rationale**: `Cascade` would delete the lines silently, so the cart page could not say why a
product vanished; `Restrict` would block catalog maintenance (the seed or a future admin).
Keeping reads free of writes means a prefetched, retried or abandoned render of the cart page can
never use up a notice before the shopper sees it (analysis U1).

## R10. The "added" notice

**Decision**: Use the Radix Toast primitive from the already-installed `radix-ui` package,
wrapped as `src/components/ui/toast.tsx` in the project's style. One `Toast.Provider` and
viewport live in `CartProvider`; the viewport sits at the bottom of the screen on phones and the
bottom inline end on desktop, so it never covers the header or the add buttons. Duration 6 s;
Radix pauses the timer while the pointer or focus is on the toast and on window blur, provides a
close button slot, swipe to dismiss, and the F8 hotkey to reach the viewport. Messages: the
product name and a "View cart" link (FR-004). Errors use the same toast with a destructive style.

Without JavaScript (and before hydration) the add form renders its own `role="status"` text
from the action state under the button instead (FR-006).

**Rationale**: Radix Toast already handles the accessibility details FR-004 lists (announcement,
pause on hover and focus, a reachable close control) and adds no new dependency.

**Alternatives considered**: `sonner` (shadcn's default toast; a new runtime dependency for what
Radix already provides); a hand-written live region (re-implementing pause, focus and swipe).

## R11. Product cards with an add button

**Decision**: `ProductCard` changes from "the whole card is one link" to an `article` holding the
link (photo, name, price) and, below it, an `AddToCartForm` with the "Add to cart" button
(`variant="outline"`, full width, 44 px tall). A button cannot sit inside a link, so the link no
longer wraps the whole card; its hover and focus styles stay on the photo and name.

**Rationale**: Valid HTML and separate keyboard stops for "open the product" and "add to cart";
every card gets the add button from one place, covering the shop, categories, occasions, search
results and home featured products (FR-001).

**Alternatives considered**: a stretched-link overlay with the button above it in the stacking
order (works, but the hover and focus rules get fragile and screen readers announce the whole card
text as the link name).

## R12. Quantity control

**Decision**: One `QuantityStepper` component: a decrease button, a text input
(`inputMode="numeric"`, `pattern` for 1–2 digits, labelled per product) and an increase button.
On the product page it is part of the add form (default 1). On the cart page each line's stepper
is its own form posting `setCartQuantityAction`; buttons submit the new value directly, and a
typed value is submitted on blur or Enter. The decrease button is disabled at 1 and the increase
button at 10. Invalid typed values are rejected by the server schema and shown as the line's
error (FR-011). Without JavaScript, the buttons are submit buttons carrying the target quantity,
so they still work.

**Rationale**: Native `type="number"` inputs disagree across browsers on Arabic digits and
scroll-wheel changes; a text input with a pattern plus server parsing is the 005 approach for
prices.

## R13. Cart page

**Decision**: `/[locale]/cart` becomes a dynamic Server Component (it reads cookies) with
`robots: noindex` (FR-014). It calls `readCart` and renders:
- notices (`productsRemoved`, merge notices) in one `Alert` with a "Dismiss" button: a form
  posting `dismissCartNoticesAction`, which deletes lines without a product, clears
  `pendingNotices`, and calls `refresh()`. It works without JavaScript like every other cart
  form, and nothing else clears notices;
- the lines in `addedAt` order, each with photo, name link, `Price` unit price, stepper,
  line total and "Remove" (`CartLine`, client, for pending states);
- the summary with the item count and total, through `Price`;
- the empty state with a link to the shop.

Each line form shows `aria-busy` and dims while pending; a failed change keeps the server values
(the page did not refresh) and shows the translated error in the line. **Changed during
implementation:** the page has no `loading.tsx`. Its content would be streamed in behind a script,
so without JavaScript the shopper only ever saw the skeleton (the same problem as 004 R15), and
end-to-end tests saw a hidden second copy of each line. The header cart link shows
`PendingLinkIndicator` while the page loads instead.

**Rationale**: Server-rendered lines mean the prices shown are always the server's.

## R14. Testing

**Decision**:
- **Unit (Vitest)**: `cart-rules.test.ts` covers quantity parsing (including Arabic-Indic
  digits), capping, line and cart totals (no rounding, large values), badge text, and every merge
  case from Story 4 and FR-025, including the 50-line truncation order.
- **E2E (Playwright)**:
  - `cart.spec.ts`: add from a card, from the product page (with an in-page timing check for
    SC-002, as `filters.spec.ts` does), increase/decrease/type/remove on the cart page, empty
    state, totals equal the computed values, Arabic layout and formatting, no-JavaScript add and
    change, keyboard-only flow, axe checks;
  - `cart-limits.spec.ts`: the 50-line limit and a product leaving the store, using temporary
    products created and deleted through the e2e database helper (so seeded products are never
    touched by parallel tests);
  - `cart-account.spec.ts`: guest cart survives a new page context with the same cookies, merge
    at login with an existing account cart (A × 2, B × 4, C × 1), cap notice, second browser
    context sees the same cart, logout shows an empty cart.

  Each test uses a fresh browser context (so a fresh guest cookie) and fresh accounts, as the auth
  tests already do.

**Rationale**: Constitution IV asks for tests on price and total logic; the e2e checks cover the
progressive-enhancement and session behaviour that unit tests cannot.
