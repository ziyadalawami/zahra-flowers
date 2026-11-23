# Contract: Formatting Rules and Review Record

**Feature**: [../spec.md](../spec.md) | **Research**: R7–R11

## Rules (FR-014 to FR-019)

1. **Digits**: Western (0–9) in both languages, everywhere (clarification Q2).
2. **Money**: only `formatStorePrice` (`src/lib/money.ts`), through `Price` on pages and the email
   helpers in emails. Currency is `STORE_CURRENCY`; the symbol, its position and separators come
   from the language.
3. **Plurals**: Arabic messages have `zero`/`=0`, `one`, `two`, `few`, `many`, `other`; English
   `one`, `other`. Numbers inside messages are `{x, number, latn}`, never `#` or `{x, number}`.
4. **Dates**: Gregorian, month names in the language, one style per kind (table below).
5. **Time zones**: clock values in `STORE_TIME_ZONE`; calendar dates at UTC from their ISO date.
6. **Direction**: Western values inside Arabic text in `<bdi dir="ltr">` on pages and
   `isolate()` / `<bdi dir="ltr">` in emails; names in `<bdi>`.

## Helpers (`src/lib/locale-format.ts`)

`src/lib/checkout/format.ts` moves here (its imports are updated; no re-export left behind).
Every helper takes a next-intl formatter (`getFormatter`, `useFormatter` or `createFormatter`
with `formats: INTL_FORMATS`).

| Helper | Kind | Replaces |
|--------|------|----------|
| `formatCount(format, n)` | integer, `latn` | `format.number(n)`, `format.number(n, { numberingSystem: "latn" })`, email `count` |
| `formatDecimal(format, n, digits)` | fixed fraction digits, `latn` | rating averages (`star-rating`, `rating-summary`) |
| `formatDeliveryDate(format, isoDate)` | `deliveryDate`, UTC | `formatCalendarDate(…, "full" \| "long" \| "medium")` for delivery and booking dates |
| `formatCalendarDay(format, isoDate)` | `date`, UTC | coupon expiry (`formatCalendarDate(…, "medium")`) |
| `formatDate(format, at, timeZone)` | `date`, store time | `formatPlacedDate`, joined date, review dates |
| `formatDateTime(format, at, timeZone)` | `dateTime`, store time | `formatStatusTime`, admin history times, password-changed email |
| `formatTime(format, at, timeZone)` | `time`, store time | payment deadline in `order-payment.tsx` |
| `formatSlotTime` / `formatSlotRange` | `time`, fixed UTC day | unchanged behaviour, now via the `time` format |
| `formatYear(format, at)` | `year` | `site-footer.tsx` |

`formatStorePrice` stays in `money.ts`. `format.list` stays where it is (words only).

## Review record (FR-020)

Status: **Fix** = changed by this feature; **OK** = already follows the rules (reason given);
**Check** = to be confirmed in both languages during implementation and then marked Fix or OK.
(done) = the fix is in place and covered by the automated checks below.

### Storefront

| Place | Values | Finding | Status |
|-------|--------|---------|--------|
| Header cart badge (`header-cart-link.tsx`, client) | count, "99+" | `format.number(value)` unpinned, runs in the browser | Fix → `formatCount` (done) |
| Header cart label (`cart.headerLabel`) | plural with `#` | `#` uses the locale default | Fix → `{count, number, latn}` (done) |
| Wishlist count (`wishlist.count`) | plural with `#` | same | Fix (done) |
| Shop/category/occasion/search: result count, "Show N products", pagination | counts, page numbers | messages use `#`; components pinned | Fix (messages) (done) |
| Shop price filter chips (`active-filters.tsx`) | prices | `formatStorePrice` | OK |
| Product card and page price | price | `Price` | OK |
| Flower info lifespan (`flowerInfo.lifespan.*`) | `{n}`, `{min}`, `{max}` | numbers pre-formatted in `lifespan.ts` | OK: `String(n)` always gives Western digits, and the values (whole days or weeks, under 1,000) never need grouping |
| Stock notices (`cart.line.onlyAvailable`, `cart.toast.stockCapped`, `cart.notices.stockCapped`, `cart.line.fitToStock`) | counts | `{available, number}` unpinned | Fix (done) |
| Ratings (`star-rating`, `rating-summary`, `reviews.summary.*`, `reviews.stars.option`, `reviews.prompt.yourRating`, `reviews.section.seeAll`) | average, counts | components pinned; messages use `#` | Fix (messages, `formatDecimal`) (done) |
| Review dates (`review-card.tsx`) | date | `formatPlacedDate` = `dateStyle: "medium"`, numeric in Arabic | Fix → `formatDate` (done) |
| Cart summary (`cart.summary.items`), totals, fee | count, prices | `#` in message; prices OK | Fix (message) (done) |
| Checkout date picker and hint (`delivery-date-field.tsx`, checkout page window) | dates | three styles (`full`, `long`, picker labels) | Fix → `formatDeliveryDate` (done) |
| Checkout slot times, last-order times | times | `formatSlotTime` pinned | OK (moves to `time` kind) |
| Gift message counter (`checkout.gift.remaining`) | count | `#` | Fix (done) |
| Review page totals, discount, card minimum | prices | `formatStorePrice` | OK |
| Order page: delivery date, slot, totals, timeline times, payment times and deadline | dates, times, prices | delivery date `full` OK; deadline `timeStyle: "short"` inline | Fix → `formatTime`, helpers (done) |
| Pay-within notice (`orders.payment.payWithin`) | minutes | `#` | Fix (done) |
| My orders (`order-list.tsx`) | placed date, delivery date | `medium` (numeric in Arabic); delivery date differs from order page | Fix → `formatDate`, `formatDeliveryDate` (done) |
| Account, addresses | phone | stored Western, shown as typed | OK: the account email, the saved-address phone and every order phone sit in an element with `dir="ltr"` or `<bdi dir="ltr">`, which isolates them (T043) |
| Auth throttle messages (`auth.errors.tooManyAttempts`, `resendTooSoon`, `account.errors.tooManyAttempts`) | minutes, seconds | `#`, no `zero` branch | Fix (count is never 0: add `zero` anyway for the test) (done) |
| Footer year (`site-footer.tsx`) | year | inline options | Fix → `formatYear` (done) |

### Admin panel

| Place | Values | Finding | Status |
|-------|--------|---------|--------|
| Overview stock panel, refunds, reviews awaiting (`admin.home.*`, `admin.refundsNeeded`, `admin.reviewsAwaiting`) | counts | `#` | Fix (done) |
| Orders list (`admin-order-table.tsx`, `admin.orders.count`) | dates, totals, count | placed and delivery dates `medium` (numeric in Arabic); `#` | Fix (done) |
| Order detail (`admin-order-detail.tsx`) | placed date, delivery date, history times | history uses inline `format.dateTime` | Fix → helpers (done) |
| Order payment panel | times, amounts | `formatStatusTime`, `formatStorePrice` | OK (moves to `formatDateTime`) |
| Restore warning (`restoreOverCapacity`) | booked, capacity | `{x, number}` | Fix (done) |
| Products list and form (`admin-product-table.tsx`, `product-form.tsx`, product pages `maxPrice`) | stock, hint example, max price | unpinned `format.number` | Fix → `formatCount` (done) |
| Stock messages (`admin.products.stock.*`, `admin.errors.stock*`) | numbers | `{x, number}` | Fix (done) |
| Photos skipped (`admin.photos.skipped`) | count | `#` | Fix (done) |
| Categories and occasions product counts | counts | `#` | Fix (done) |
| Delivery settings and bookings (`delivery-settings-form.tsx`, `delivery-bookings-table.tsx`, `admin.delivery.bookings.count`) | times, days, booked/capacity | days `medium` (numeric in Arabic); `{x, number}` | Fix (done) |
| Coupons list and page (`admin-coupon-table.tsx`, `admin/coupons/[couponId]`) | uses, limits, expiry | unpinned `format.number`; expiry `medium` | Fix (done) |
| Reviews list and detail (`admin-review-table.tsx`, `admin-review-detail.tsx`, `admin.reviews.photosCount`) | dates, counts | `formatPlacedDate` (numeric in Arabic); `#` | Fix (done) |
| Customers (new) | joined, counts, totals | built with the helpers | Fix (new) (done) |
| Refund form total (`admin/orders/actions.ts`) | price | `formatStorePrice` | OK |
| Order list, history and payment panel time zone | times | already store time | OK |

### Emails

| Email | Values | Finding | Status |
|-------|--------|---------|--------|
| Verification, password reset (`emails.*.expiry`) | hours | `#` | Fix (done) |
| Password changed (`password-changed.ts`) | date and time | unpinned, with time-zone name | Fix → `formatDateTime` (done) |
| Order confirmation (`order-confirmation.ts`) | placed date, delivery date, slot, quantities, prices | placed date `medium` (numeric in Arabic) | Fix → `formatDate` (done) |
| Status emails (`order-status.ts`) | change time, order number | `formatStatusTime` | OK (moves to `formatDateTime`) |
| All emails | translators and formatters | created without `formats` | Fix → pass `INTL_FORMATS` (done) |
| Arabic plurals in throttle, expiry, pay-within, photos-skipped and products-removed messages | counts | no `zero` branch | Fix → `zero` branch added (done) |

## Automated checks (research R10)

| Check | Fails when |
|-------|-----------|
| `tests/unit/message-formatting.test.ts` | a message has `#`, a number argument without `latn`, a date/time argument, a missing plural category, or renders an Arabic-Indic digit with locale `ar-u-nu-arab` |
| `tests/unit/locale-format.test.ts` | a helper or `formatStorePrice` gives Arabic-Indic digits, a numeric Arabic date, a shifted calendar date, or not the expected text per kind |
| `tests/unit/no-direct-formatting.test.ts` | `format.number(`, `format.dateTime(`, `toLocale*String(`, `new Intl.NumberFormat(` or `new Intl.DateTimeFormat(` appears outside `locale-format.ts`, `money.ts`, `delivery-date.ts`, `env.ts` |
| `tests/e2e/formatting.spec.ts` | an Arabic page or email in the walk shows an Arabic-Indic digit or a date without an Arabic month name |
