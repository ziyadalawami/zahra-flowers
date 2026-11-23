# Contract: Routes, Server Actions and Query Parameters

**Feature**: [../spec.md](../spec.md) | **Research**: [../research.md](../research.md)

Every page follows the page pattern in CLAUDE.md (`resolveLocale`, `getTranslations`,
`buildPageMetadata`). None of the new pages has a `loading.tsx`; links into them show
`PendingLinkIndicator`. Every action takes a hidden `locale` and is passed straight to
`useActionState` (no `.bind()`).

## Customer: checkout review page (changed)

`/{locale}/checkout/review` — dynamic, `noindex` (unchanged).

| Query | Values | Effect |
|---|---|---|
| `coupon` | `applied` \| `replaced` \| `removed` | A one-time status line above the coupon field (`checkout.coupon.notice.*`). Anything else is ignored. |

Rendering, in addition to 007/012:

0. `sweepOverduePayments("render", { userId })`, as the details page already does.
1. Read the draft's `couponId`. When set, load the coupon, count total and customer uses, and run
   `evaluateCoupon` with the live products subtotal and today's store date (read only, R5).
2. A coupon that applies → `orderTotals({ …, discountMinor })`; the summary shows the discount row
   and the `reviewedLines` snapshot carries `coupon: { couponId, discountMinor }`.
3. A coupon that doesn't apply → no discount, `coupon: null` in the snapshot, and a `couponNotice`
   alert naming the code and the reason (same reasons and wording as the apply errors). The field
   shows the code with "Remove".
4. `cardPaymentAllowed(totals.totalMinor, currency)` decides whether `PlaceOrderForm` offers card
   (R10).

## Server Action `applyCouponAction` (new)

File: `src/app/[locale]/checkout/actions.ts`.

| Field | Rules |
|---|---|
| `locale` | `en` \| `ar` (`parseActionLocale`). |
| `checkoutKey` | UUID of the current draft. |
| `intent` | `apply` \| `remove`. |
| `code` | Required for `apply`; ≤ 64 characters before normalization. |

Order of checks for `apply`:

1. Session; otherwise redirect to `/login?next=/checkout/review&reason=checkout`.
2. `sweepOverduePayments("action", { userId })`.
3. The draft for this user and `checkoutKey` exists and is fresh; otherwise redirect to `/checkout`.
4. `normalizeCouponCode(code)`; null → `{ fieldError: "format" }` (not counted as an attempt).
5. Recent failures ≥ 10 in 15 minutes → `{ formError: "tooManyAttempts" }`.
6. Load the coupon by normalized code; load the cart subtotal; count uses; `evaluateCoupon`.
7. Failure → insert a `coupon_attempt_failures` row, log `coupon refused` (reason), return
   `{ fieldError: reason, code, minimumMinor?, shortfallMinor? }`.
8. Success → set `checkout_drafts.coupon_id`, log `coupon applied`, redirect to
   `/checkout/review?coupon=applied` (or `replaced` when another coupon was set).

`remove`: steps 1–3, clear `coupon_id`, redirect to `/checkout/review?coupon=removed`.

Return type `CouponActionState` (stamped with a nonce like the other action states):

```ts
type CouponFieldError = "format" | "invalid" | "expired" | "usedUp" | "alreadyUsed" | "belowMinimum";
type CouponActionState =
  | { status: "idle"; nonce: string }
  | { status: "error"; nonce: string; code: string; fieldError?: CouponFieldError;
      formError?: "tooManyAttempts" | "unexpected"; minimumMinor?: number; shortfallMinor?: number };
```

## Server Action `placeOrderAction` (changed)

- `reviewedLines` gains `coupon: { couponId: string, discountMinor: number } | null`; its
  `totalMinor` is the discounted total.
- `placeOrder` order of checks, new step **6a** after the slot check: when the draft has a
  coupon, lock it (`FOR UPDATE`), count uses, evaluate it with the live subtotal. Lock order:
  user → settings → slot → coupon → products.
- Step 7 compares the coupon **first**; when it differs, the total-only part of
  `diffReviewedCart` is skipped (research R6). It also compares the coupon: a different `couponId`, a different discount, or a coupon that
  applied at review but doesn't now (or the reverse) → `cartChanged` with
  `couponChanged: CouponFieldError | "changed"`. The action calls `refresh()`, and the form shows
  `checkout.errors.couponChanged.*`.
- A `CARD` post whose live total fails `cardPaymentAllowed` → `{ formError: "cardNotAllowed" }`.
- The order row copies the coupon and stores `discount_minor` (data-model.md).

## Admin pages (new)

All dynamic, `noindex, nofollow`, `requireAdmin(locale, returnPath)` first, then
`sweepOverduePayments("render")` (like the admin orders list) before reading use counts. Use
counts always go through `countCouponUses` (overdue unpaid card orders excluded, research R2).

| Route | Content |
|---|---|
| `/{locale}/admin/coupons` | List. Query: `status` = `active` \| `disabled` \| `expired` \| `usedUp`; `q` = code search (normalized, prefix match); `page` (25 a page). Invalid values are ignored. Columns: code, type and value, maximum discount, minimum order, expiry date, uses / usage limit (link to `/admin/orders?coupon=CODE`), per-customer limit, status. "New coupon" button. Empty state. |
| `/{locale}/admin/coupons/new` | Create form. |
| `/{locale}/admin/coupons/{id}` | Edit form, the enable/disable form and the use count. Unknown id → 404. |

## Server Action `saveCouponAction` (new)

File: `src/app/[locale]/admin/coupons/actions.ts`. `authorizeAdminAction` first.

| Field | Rules (`couponInputSchema`) |
|---|---|
| `id`, `version` | Present on edit only. |
| `code` | `normalizeCouponCode`; unique (`codeTaken`); on edit, unchanged once used (`lockedWhenUsed`). |
| `kind` | `PERCENTAGE` \| `FIXED_AMOUNT`; on edit, unchanged once used. |
| `percent` | Percentage: whole number 1–100 (`percentRange`). |
| `amount` | Fixed amount: `parseMoneyInput` > 0 (`amountRequired`, `format`, `tooManyDecimals`, `tooLarge`). |
| `maxDiscount` | Optional; percentage only; > 0. Ignored for fixed-amount coupons. |
| `minOrder` | Optional; ≥ 0 (0 or blank = none). |
| `expiresOn` | `YYYY-MM-DD`; ≥ today's store date (`expiryPast`), except an unchanged date on edit. |
| `usageLimit` | Whole number 1–1,000,000. |
| `perCustomerLimit` | Whole number 1 … `usageLimit` (`perCustomerAboveTotal`). |

Results: success → redirect to `/admin/coupons/{id}?notice=created|saved`; field errors or
`stale` → `AdminActionState` with the typed values (`withAdminNonce`, form remounts with
`key={state.nonce}`).

## Server Action `setCouponEnabledAction` (new)

Fields `id`, `version`, `intent` = `disable` \| `enable`. Guarded `updateMany` on id and version;
stale → `stale`. Success → redirect to `/admin/coupons/{id}?notice=disabled|enabled`.

## Admin order list (changed)

`/{locale}/admin/orders` takes `coupon` (normalized with `normalizeCouponCode`; invalid values are
ignored), filtering on `orders.coupon_code`, combined with `status`, `number`, `date`, `slot` and
`payment`; cancelled orders are included unless `status` excludes them. The filter form gets a
"Coupon code" input, and active filters show as removable chips like the others.

## Admin status change (changed)

The `intent=review` step returns `couponRestore: { code, reason: "overTotal" | "overCustomer" |
"expired" | "disabled" }` when `couponRestoreWarning` finds one (R12); the confirm step is
unchanged.

## Order views and emails (changed)

The order page, the admin order detail and the confirmation email show the discount row through
the shared charges rendering (R13). "My orders" rows and the admin order table keep showing the
total (now discounted) and add a small "Coupon CODE · −amount" line under it when the order has
a coupon (FR-016).
