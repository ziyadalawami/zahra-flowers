# Research: Discount Coupons

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-23

The spec left no open questions (four were settled in its Clarifications session). These are the
design decisions, each checked against the existing code: `order-pricing.ts`, `placeOrder` in
`order-store.ts`, the review page, `applyStatusChange`, the payment gateway seam, the admin order
list and the review limit tables from 017.

## R1. One `coupons` table; the status is derived, never stored

**Decision**: a `coupons` table holds the code (stored upper case, unique), `kind`
(`PERCENTAGE` | `FIXED_AMOUNT`), `percent` (1–100, percentage only), `amount_minor` (> 0, fixed
only), `max_discount_minor` (> 0, percentage only, optional), `min_order_minor` (> 0, optional),
`expires_on` (a calendar date), `usage_limit`, `per_customer_limit`, `enabled` and `version`.
CHECK constraints tie each value column to its kind. The admin status (Active, Disabled,
Expired, Used up) is worked out by `couponStatus` from these columns, today's store date and the
use count.

**Rationale**: a coupon has few fields, and a status column would go stale the moment a date
passes or an order is cancelled. Keeping the kind's value in separate columns lets the database
refuse impossible rows, such as a fixed coupon with a percentage.

**Alternatives considered**: one `value` column whose meaning depends on the kind (CHECKs can't
give each kind its own range as clearly); a stored status updated by a job (extra moving parts,
and Hobby-plan crons run once a day).

## R2. Uses are counted from orders, not stored as counters

**Decision**: `orders.coupon_id` points at the coupon. A coupon's uses are the orders with that
`coupon_id` whose status is not `CANCELLED`; a customer's uses add `user_id`. An index
`orders(coupon_id, status)` keeps the count cheap. There is no counter column and no separate
"coupon use" table: the spec's "Coupon use" entity is the order row itself.

**Rationale**: this is how slot bookings already work (012 research R3: counted from orders,
never stored). Every cancellation (customer, staff, or the payment-expiry sweep with the
`SYSTEM` actor) and every restore changes the count by itself, so none of the existing status
paths needs coupon code (clarification Q1: every cancellation gives the use back). A restore
that goes over a limit simply counts it, which is what the clarification asked for.

**Overdue card orders**: an unpaid card order past its `payment_deadline` is only cancelled
when a sweep runs (the opportunistic sweeps or the daily cron, 015 research R9), and the
customer-side sweeps only cover the viewer's own orders. So the count itself leaves such orders
out: a use counts when `status <> 'CANCELLED'` **and not** (`payment_method = 'CARD'` and
`payment_status <> 'PAID'` and `payment_deadline < now`). The pure predicate
`countsAsCouponUse(order, now)` documents the rule and `countCouponUses` turns it into the Prisma
`where`. `placeOrder`, the apply action, the review page, the admin coupon pages and
`couponRestoreWarning` all count through it, so an abandoned card payment never blocks a coupon
for anyone (FR-006, FR-018). The review page and the admin coupon pages also call
`sweepOverduePayments("render", …)` first, as CLAUDE.md asks of pages that read orders, so the
order statuses staff see match the counts soon after.

**Alternatives considered**: a `uses` counter updated in `applyStatusChange` (every status path,
including the sweep, would have to remember it, and a missed path drifts for good); a
`coupon_redemptions` table (duplicates what the order row already says).

## R3. Concurrency: the coupon row is locked inside `placeOrder`

**Decision**: `placeOrder` gains one step after the slot check: when the draft has a coupon,
`SELECT … FROM coupons WHERE id = $1 FOR UPDATE`, then counts total and customer uses inside the
transaction and evaluates the coupon. Lock order becomes **user → settings → slot → coupon →
products**. The per-customer count is already safe under the user-row lock taken in step 1.

**Rationale**: two customers taking the last use both wait on the coupon row, so the second one
counts the first one's order (FR-013, SC-003). The admin edit and enable/disable writes also
update that row, so a staff change can't slip in between the check and the insert.

**Alternatives considered**: a serializable transaction (retries on every conflict, and the rest
of `placeOrder` is written for read-committed with explicit locks); an `UPDATE … SET uses =
uses + 1 WHERE uses < limit` counter (rejected with R2).

## R4. The discount plugs into `orderTotals`, the one price calculation

**Decision**: `orderTotals` takes an optional `discountMinor` (default 0) and returns
`{ subtotalMinor, discountMinor, deliveryFeeMinor, totalMinor }` with
`total = subtotal − discount + fee`, throwing when the discount is outside 0…subtotal. The
discount itself is computed by the pure `couponDiscountMinor({ coupon, subtotalMinor })` in
`coupon-rules.ts`:

- percentage: `floor(subtotal × percent / 100)` in integers, then `min(…, max_discount_minor)`
  when set;
- fixed amount: `min(amount_minor, subtotal)`.

The delivery fee is never part of it. The CHECK `orders_total_parts` becomes
`total_minor = subtotal_minor − discount_minor + delivery_fee_minor`, a new CHECK keeps
`discount_minor` between 0 and `subtotal_minor`, and `orders_total_positive` (`> 0`) becomes
`orders_total_nonnegative` (`>= 0`), because a 100% coupon with free delivery leaves nothing to
pay (clarification Q4).

**Rationale**: constitution V asked for price calculation in one place so discounts could plug
in, and 012 R6 built `orderTotals` for exactly that. Integer floor division matches the spec's
rounding rule (15% of 10.05 is 1.50) with no floating point (constitution VIII).

**Alternatives considered**: computing the discount in `placeOrder` and the review page
separately (two places to get out of step); allowing the discount to reduce the fee (the spec
says it never does).

## R5. The applied coupon lives on the checkout draft

**Decision**: `checkout_drafts.coupon_id` (nullable, `ON DELETE SET NULL`) holds the applied
coupon. `saveDraft` (the details form) leaves it alone, so editing details keeps the code
(US1 scenario 8). The review page re-evaluates it on every render and never writes: when it no
longer applies, the summary shows no discount and a notice naming the code and the reason
(`couponNotice`), and the "Remove" button stays so the customer can clear it. A new valid code
replaces the old one in the same column, so there is never more than one (FR-007).

**Rationale**: the draft already carries everything the review page shows and is shared by every
tab of the same checkout (007 R5). "Reads never write" is the cart's rule (006), and keeping the
row until the customer removes it means a coupon that comes back (re-enabled, limit raised, or
the cart back above the minimum) works again without retyping.

**Alternatives considered**: a cookie (not shared across devices, and the server must still check
it); clearing the draft's coupon whenever it stops applying (a page render would write, and a
temporary problem such as a cart below the minimum would lose the code for good).

## R6. Placing the order compares the reviewed discount

**Decision**: the hidden `reviewedLines` snapshot (007 R6, 012 R7) gains
`coupon: { couponId, discountMinor } | null`, and its `totalMinor` is the discounted total.
`placeOrder` evaluates the draft's coupon under the lock (R3) and compares:

Comparison order: the coupon is compared first (`diffReviewedCoupon`). When it reports a change,
the result is `couponChanged` and the total-only check of `diffReviewedCart` is skipped, because
the different total is explained by the coupon; otherwise lines and totals are compared as before.

- reviewed coupon and live evaluation agree → place the order with that discount;
- the coupon no longer applies, gives a different amount, or applies when the customer saw none
  (a staff edit that leaves the amount the same, such as a later expiry date, is not a change) →
  `cartChanged` with `couponChanged: <reason>`; the action calls `refresh()` and the summary shows
  the current discount and a translated explanation (FR-012).

A draft coupon that did not apply when reviewed and still does not apply places the order
without a discount, because the customer confirmed that total.

**Rationale**: the snapshot is compared, never charged (007 R6), so a staff edit or the last use
being taken between review and "Place order" can never change the amount silently. Reusing
`cartChanged` keeps one refresh path for every "the summary changed" case.

**Alternatives considered**: placing the order with whatever discount is live (the customer
would pay an amount they did not confirm); a separate error and page for coupons (duplicates the
`cartChanged` handling).

## R7. Order rows copy the coupon

**Decision**: `orders` gains `coupon_id` (FK, `ON DELETE RESTRICT`; coupons are never deleted),
`coupon_code`, `coupon_kind`, `coupon_percent`, `coupon_amount_minor`,
`coupon_max_discount_minor` (copies at placement) and `discount_minor` (default 0). A CHECK
`orders_coupon_complete` requires the id, code and kind to be all set or all null, and
`discount_minor = 0` when there is no coupon. Older orders get `discount_minor = 0` and no
coupon (SC-006).

**Rationale**: orders already copy names, prices, the fee and slot times so later edits never
change them (007, 012 R10). Staff can change a coupon's value after it was used (FR-021), so the
order must keep what it was given. The code copy also backs the admin order filter (R11).

## R8. Applying and removing a code: one Server Action on the review page

**Decision**: `CouponForm` (client component) posts to `applyCouponAction` in
`src/app/[locale]/checkout/actions.ts` with `locale`, `checkoutKey`, `intent=apply|remove` and
`code`. It is passed straight to `useActionState` (no `.bind()`, so a no-JavaScript post doesn't
hang the server). Steps for `apply`:

1. session (`requireSessionFor`), then `sweepOverduePayments("action", { userId })` so lapsed
   card orders stop counting (CLAUDE.md "Payments");
2. `normalizeCouponCode` (trim, Arabic-Indic and Persian digits to Western, upper case, pattern
   check) → `format` field error;
3. the attempt limit (R9) → `tooManyAttempts`;
4. load the coupon by code and the live cart subtotal, count uses, `evaluateCoupon` → a failure
   records an attempt and returns `{ error: reason, code, minimum, shortfall }` with the typed
   code kept;
5. success → `UPDATE checkout_drafts SET coupon_id` for this user and `checkoutKey`, then
   `redirect` to `/checkout/review?coupon=applied|replaced`.

`remove` clears `coupon_id` and redirects with `?coupon=removed`. Failures return action state,
so the review page renders the error next to the field with and without JavaScript; success
redirects so the summary is rendered fresh.

**Rationale**: the same shape as the other checkout and account forms; a redirect after success
means a refresh never re-posts.

## R9. Unsuccessful attempts: a small table, counted per customer

**Decision**: `coupon_attempt_failures (id, user_id, created_at)` with an index on
`(user_id, created_at)`. Every failed `apply` except a format error and the limit itself inserts a
row; `apply` refuses when the customer has `MAX_COUPON_FAILURES` (10) rows in the last
`COUPON_FAILURE_WINDOW_MINUTES` (15). Each insert also deletes that customer's rows older than a
day. The decision is the pure `decideCouponAttempt({ recentFailures })`.

**Rationale**: the same pattern as `review_submissions` (017) and the password-change limit
(009). Keyed by user because checkout requires login. Format errors don't count, since they reveal
nothing about which codes exist.

**Alternatives considered**: reusing `auth_throttle_events` (keyed by email HMAC and designed to
have no relation to users, FR-035 of 002); an in-memory limiter (lost between serverless
instances).

## R10. Card payments: discounted total, zero totals and the provider minimum

**Decision**:

- `startPaymentAttempt` already sends `orders.total_minor`, which is now the discounted total;
  retrying and switching to cash read the same row (no change).
- `cardPaymentAllowed(totalMinor, currency)` (pure, `payment-rules.ts`) is false at 0 and below
  `CARD_MINIMUM_MINOR[currency]`, a table of the provider's published minimum charge per currency
  (for example USD 50, EUR 50, GBP 30, AED 200), each value checked against the provider's
  current minimum-charge table when it is written and linked in a code comment; a currency that
  can't be confirmed is left out. A currency missing from the table only excludes
  0; if the provider still refuses, the existing "payment unavailable" path lets the customer
  retry or switch to cash.
- The review page renders `PlaceOrderForm` with cash only when card isn't allowed, plus a note
  (`payment.cardUnavailableFree` at 0, `payment.cardUnavailableSmall` otherwise). At 0 the
  cash-on-delivery texts say nothing is due.
- `placeOrder` refuses `CARD` when the live total isn't allowed (`cardNotAllowed`), so a forged
  post can't open a zero-amount payment.

**Rationale**: Stripe refuses a Checkout session below its minimum; finding out before the
customer leaves the store is clearer (FR-017).

**Alternatives considered**: an environment variable for the minimum (one more setting to keep in
step with the provider); letting the session fail (the customer would leave and come back to an
error).

## R11. Admin: coupon pages and an order-list filter

**Decision**:

- Routes `/admin/coupons` (list: `?status=active|disabled|expired|usedUp`, `?q=` code search,
  `?page=`, 25 a page), `/admin/coupons/new` and `/admin/coupons/{id}`, dynamic, `noindex,
  nofollow`, no `loading.tsx`, `requireAdmin` on every page and `authorizeAdminAction` first in
  every action, like the other admin pages (008).
- `saveCouponAction` (create and edit) validates with `couponInputSchema`: code pattern and
  uniqueness (case-insensitive via the stored upper case), percent 1–100, amounts through
  `parseMoneyInput`, maximum discount only for percentages, a per-customer limit within 1…usage
  limit, and an expiry date no earlier than today's store date (on edit, an unchanged past date is
  accepted, so staff can edit other fields of an expired coupon). Edits are guarded by `version`
  (`updateMany` on id and version; stale → `stale` with the typed values kept, `key={nonce}`
  remount, as in 008). The code and kind are refused (`lockedWhenUsed`) once any order, cancelled
  ones included, has the coupon.
- `setCouponEnabledAction` (`intent=disable|enable`, `version`) flips `enabled` with the same
  guard. There is no delete action (FR-022).
- The use count on each row links to `/admin/orders?coupon=CODE`. The order list takes `coupon`
  (normalized like the customer input) and filters on `orders.coupon_code`, combined with the
  existing filters, cancelled orders included (FR-019a). The order list and detail show the
  discount.
- The admin nav gets "Coupons" after "Delivery".

**Rationale**: the same patterns as products and delivery settings; filtering on the copied code
needs no join and works for every order that ever used the coupon.

## R12. Restoring a cancelled order with a coupon

**Decision**: the admin status confirmation step (008 `intent=review`) adds a warning when the
move is out of `CANCELLED`, the order has a coupon, and restoring it would put the coupon over its
total or per-customer limit, or the coupon is now expired or disabled
(`couponRestoreWarning`, pure in `order-status-rules.ts`, next to `slotOverflowOnRestore`). The
restore is never refused: the order keeps its copied discount (FR-018). Customers can't restore
orders, so their path needs nothing.

## R13. Showing the discount everywhere amounts appear

**Decision**: `DeliveryCharges` (shared by the cart, the review page and the order page) gets an
optional discount row "Discount (CODE)" shown as a negative amount through `Price` with a
translated minus pattern (`cart.summary.discountAmount`, "−{amount}", next to the other `DeliveryCharges` labels), the code in
`<bdi dir="ltr">`. The cart page never passes one (codes are entered at checkout only,
clarification Q2). `localize-order.ts`, `order-email-view.ts` and `email/templates/order-confirmation.ts` (a
discount row in its `totals` block, the code through `isolate()`), the admin order detail and the admin order table read
`discount_minor` and `coupon_code`. Orders without a coupon render exactly as before (SC-006).

**Rationale**: one component already renders every order's charges; adding a row there keeps the
summary, the order page and the emails identical (SC-002).

## R14. Code format and normalization

**Decision**: codes match `^[A-Z0-9-]{3,32}$` after normalization, and the pattern is kept in step
with a CHECK `coupons_code_format`. `normalizeCouponCode` trims, maps Arabic-Indic (U+0660–0669)
and Eastern Arabic-Indic (U+06F0–06F9) digits to Western ones (reusing `toLatinDigits` from
`price-input.ts`), and upper-cases with `toUpperCase()` on the Latin-only result. The same
function serves the checkout field, the admin form and the order filter.

## R15. Logs, caches and other features

**Decision**:

- `src/lib/checkout/log.ts` gains coupon events (`coupon applied`, `coupon refused` with the
  reason, `coupon changed at placement`) carrying user id, coupon id and code only;
  `src/lib/admin/log.ts` logs coupon creates, edits and state changes with admin and coupon ids
  (FR-026).
- No catalog cache changes: coupons never appear on static pages. The review page and the admin
  pages are already dynamic.
- "Most popular", stock, slots, order limits, payments and status emails work as before; status
  emails don't show amounts today, so only the confirmation email changes.
