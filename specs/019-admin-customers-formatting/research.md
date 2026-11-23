# Research: Admin Customer List and Language Formatting Review

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-23

The spec has no open questions (four were settled in its Clarifications session). These are the
design decisions, each checked against the existing code: `order-admin-store.ts`,
`order-status-rules.ts`, the admin orders page, `admin-nav.tsx`, `money.ts`,
`src/lib/checkout/format.ts`, the email templates, both message files, and the `use-intl` /
`intl-messageformat` sources in `node_modules`.

## R1. The customer list is one parameterized SQL query

**Decision**: `listAdminCustomers` in `src/lib/admin/customer-admin-store.ts` runs one
`prisma.$queryRaw` tagged template (every value a parameter): `users` left-joined to a per-user
aggregate of `orders` (`COUNT(*)` and the spent sum, R2), filtered by the search (R3), ordered by
the chosen sort with `users.created_at DESC, users.id DESC` as the tie-breaker, `LIMIT 25
OFFSET …`. A second query counts the matching users for the page count. `COUNT` and `SUM` are cast
to `bigint` and converted with `Number()` (a customer's spending stays far below 2^53 cents).
The result rows are narrowed by a small Zod schema, so no `any` leaks from raw SQL.

**Rationale**: Prisma can sort by a relation count (`orders: { _count: "desc" }`) but not by a
*filtered sum*, which "Highest spending" needs (FR-008). One query for all three sorts keeps the
figures and the order consistent. At 10,000 users and 50,000 orders, a grouped scan of `orders`
(index `orders(user_id, status)` exists) takes tens of milliseconds, well inside SC-003.

**Alternatives considered**: a stored `total_spent` column on users (goes stale on every status,
payment and refund change, the same reason 018 R2 counts coupon uses); Prisma `groupBy` over
orders then sorting every user in memory (loads all users on each page view); a database view
(a migration for a read that one query covers).

## R2. "Total spent" is one SQL fragment and one pure predicate

**Decision**: an order counts as spent when `payment_status = 'PAID' AND refund_state <>
'REFUNDED'` (clarification Q1). The pure `countsAsSpent({ paymentStatus, refundState })` in
`src/lib/admin/customer-rules.ts` states the rule for unit tests; the SQL fragment lives once in
`customer-admin-store.ts` and is used by both the list and the customer page, because the
customer page reads its summary through the same function with an id filter
(`readAdminCustomer`). Order count is `COUNT(*)` of every order (FR-005).

**Rationale**: a cash order is Paid exactly while Delivered and a card order once paid (015
`applyStatusChange` rules), and a refunded card order keeps `PAID` with `refund_state =
REFUNDED`, so this pair of columns is exactly "money received and kept". Reading both pages
through one query makes SC-002 (same figures everywhere) true by construction.

**Alternatives considered**: `status = 'DELIVERED'` (misses paid card orders not yet delivered
and counts nothing for refunds); summing every non-cancelled order (rejected in clarification Q1).

## R3. Search is a trimmed, case-insensitive "contains" on name and email

**Decision**: `customerListQuerySchema` (Zod, in `customer-rules.ts`) trims `q`; an empty value
means no search; more than 100 characters is refused with `admin.customers.errors.queryTooLong`
and the full list is shown (spec Edge Cases). The SQL uses `name ILIKE $1 OR email ILIKE $1` with
`$1 = '%' || escapeLike(q) || '%'` and `ESCAPE '\'`; `escapeLike` (pure, tested) escapes `\`, `%`
and `_`. `sort` is `joined` (default, left out of URLs), `orders` or `spent`; `page` is a positive
integer; invalid values fall back to their defaults like the order list.

**Rationale**: emails are stored lower case and Arabic has no letter case, so `ILIKE` covers
FR-009. A full scan of 10,000 short rows is fast; no trigram index is needed at this scale.
Escaping keeps a typed `%` or `_` literal.

**Alternatives considered**: reusing `normalizeSearchText` from product search (folds Arabic
letter forms; the spec's Assumptions keep names as typed); `pg_trgm` (an extension and index for
a list of this size).

## R4. The customer page reuses the admin order list

**Decision**: `listAdminOrders` gains an optional `userId` filter (`AdminOrderListInput.userId`).
The customer page shows the summary from `readAdminCustomer` and the orders through the existing
`AdminOrderTable` and `PaginationLinks` (25 per page, newest first, `?page=`). The page calls
`sweepOverduePayments("render")` first, like the admin order list (CLAUDE.md "Payments": pages
that read a customer's orders sweep first). The admin order page gets the user id in
`readAdminOrder` and links the customer name to `/admin/customers/{id}` (FR-013).

**Rationale**: the order table already shows number, dates, recipient, total, status and payment
badges in both languages, works on phones and links to the order page (FR-012). One more `where`
key is the whole change.

**Alternatives considered**: a separate customer-order table (duplicates the columns and badges);
linking to `/admin/orders?customer=…` instead of listing (the spec asks for the orders on the
page).

## R5. Routes, access and not-found

**Decision**: `/admin/customers` and `/admin/customers/{userId}`, both `force-dynamic`,
`noIndex: true` metadata (`noindex, nofollow` like every admin page), no `loading.tsx` (links show
`PendingLinkIndicator`). Each page calls `requireAdmin(locale, returnPath)` first (FR-001). The
id segment is checked with `z.string().min(1).max(100)`; an invalid or unknown id calls
`notFound()`, which renders the translated 404 like an unknown admin order number. "Customers" is
added to `ITEMS` in `admin-nav.tsx` after "Orders".

**Rationale**: the same access, caching and pending-state rules as the other admin pages (008
contracts), so nothing new to review for security.

## R6. Labels and privacy

**Decision**: a `CustomerLabels` component shows `Badge variant="muted"` "Staff" when `isAdmin`
and `Badge variant="warning"` "Not verified" when `!emailVerified`. The customer page shows name,
email, phone (`<bdi dir="ltr">`, or "Not given"), joined date, account language (from
`users.locale`, as the language's own name: "English", "العربية"), labels and the two figures.
Saved addresses, sessions and payment details are never selected (clarification Q4, FR-022). The
pages write no logs (they change nothing).

## R7. Why Arabic digits can still appear, and how the numbers get pinned

**Finding**: Western digits are set call by call (`numberingSystem: "latn"` in about 15 places).
Three gaps remain:

1. **Inside messages.** `intl-messageformat` formats `#` in plural branches with
   `getNumberFormat(locale)` and `{x, number}` with no options (checked in
   `node_modules/intl-messageformat/index.js`), so neither can be given a numbering system by the
   caller. `ar.json` has 48 messages using `#`, `{x, number}` or plurals.
2. **Unpinned `format.number` calls**: `admin-coupon-table.tsx`, `admin/coupons/[couponId]/page.tsx`,
   `admin-product-table.tsx`, `product-form.tsx` (stock hint), both admin product pages
   (`maxPrice`) and `header-cart-link.tsx` (a client component, so it formats in the browser).
3. **Unpinned dates**: `password-changed.ts` (email) and `site-footer.tsx`'s year are fine today
   only by accident.

Node 24 (ICU 77.1) happens to default `ar` to Western digits (`new Intl.NumberFormat("ar")
.format(12)` gives `12`), which is why the server-rendered pages look right. Browsers with older
ICU data still default `ar` to Arabic-Indic digits, and the cart badge and every client
component format in the browser. The result depends on the runtime, which is the inconsistency
FR-014 forbids.

**Decision**: pin every number explicitly, from one module:

- `src/lib/locale-format.ts` exports `INTL_FORMATS` (next-intl global formats): a named number
  format `latn` (`{ numberingSystem: "latn" }`) and the named date formats of R8. The request
  config (`src/i18n/request.ts`) returns `formats: INTL_FORMATS`; `NextIntlClientProvider`
  inherits them (it reads `getFormats()` on the server, checked in
  `NextIntlClientProviderServer.js`). The email translators (`getEmailTranslator`,
  `getSiteTranslator`) and formatters (`createFormatter` in `order-shared.ts`,
  `password-changed.ts`) pass the same `formats`. `src/types/next-intl.d.ts` declares
  `Formats: typeof INTL_FORMATS`, so a misspelled format name fails the type check.
- Messages never use `#` or a bare `{x, number}`: each becomes `{x, number, latn}` (in both files,
  so the English and Arabic messages read alike). A named format's options override the locale's
  default numbering system (verified: with locale `ar-u-nu-arab`, `{n, number, latn}` gives `12`
  and `#` gives `١٢`).
- Call sites use the helpers in `locale-format.ts` (`formatCount`, `formatDecimal`, and the date
  helpers of R8) or `formatStorePrice` in `money.ts`; none passes options to `format.number` or
  `format.dateTime` by itself.

**Alternatives considered**: a locale of `ar-u-nu-latn` for next-intl (the locale must equal the
route segment, and it would leak into `lang` and links); the private `_formatters` option of
`use-intl` (not public API); formatting every number to a string before passing it to a message
(plural selection then needs a second argument everywhere).

## R8. Date kinds: Arabic "medium" dates have no month name

**Finding**: `dateStyle: "medium"` in Arabic is numeric: `23‏/11‏/2026` (English: `Nov 23, 2026`).
`formatPlacedDate` and several `formatCalendarDate(…, "medium")` calls use it, so order, review
and coupon dates in Arabic show no month name (FR-017). Delivery dates also appear in three
styles: `full` (order page, emails), `long` (checkout window hint) and `medium` (My orders, admin
list, bookings).

**Decision**: five named kinds in `INTL_FORMATS.dateTime`, each with `numberingSystem: "latn"`,
and one helper per kind:

| Kind | Options | English | Arabic | Used for |
|------|---------|---------|--------|----------|
| `deliveryDate` | weekday long, day numeric, month long, year numeric | Monday, November 23, 2026 | الاثنين، 23 نوفمبر 2026 | every delivery date, bookings days, checkout window hint |
| `date` | day numeric, month short, year numeric | Nov 23, 2026 | 23 نوفمبر 2026 | order placed, joined, review dates, coupon expiry |
| `dateTime` | `date` + hour numeric, minute 2-digit | Nov 23, 2026, 2:05 PM | 23 نوفمبر 2026، 2:05 م | status changes, payment and refund times, password-changed email |
| `time` | hour numeric, minute 2-digit | 2:05 PM | 2:05 م | slot times, payment deadline |
| `year` | year numeric | 2026 | 2026 | footer |

Calendar-only dates (delivery dates, coupon expiry, booking days) are formatted at `timeZone:
"UTC"` from their ISO date, as now (`isoDateToUtcDate`); clock dates use `STORE_TIME_ZONE`
(FR-018). The password-changed email drops `timeZoneName` and uses `dateTime` like every other
time, since all times are store time.

**Alternatives considered**: keeping `dateStyle` and accepting numeric Arabic dates (fails
FR-017); a short delivery date in tables (two styles for one kind, which FR-017 forbids; the full
form fits in the admin table's date column on wrap).

## R9. Plural forms

**Decision**: every Arabic plural message has the branches `zero` (or `=0`), `one`, `two`, `few`,
`many` and `other`; every English plural has `one` and `other`. Messages missing a branch today
(for example `auth.errors.tooManyAttempts` has no `zero`; `cart.notices.productsRemoved` lacks
some) get it, or a comment in the review record says why the count can never take that value.

**Rationale**: `Intl.PluralRules("ar")` returns all six categories; a missing branch silently
falls back to `other`, which reads wrong for 0, 1 and 2 in Arabic (FR-016).

## R10. Enforcement: three automated checks

**Decision**:

1. **`tests/unit/message-formatting.test.ts`** (new). For both message files: no `#` anywhere in
   a plural branch, every `{x, number…}` names the `latn` format, no `{x, date}`/`{x, time}`
   arguments, and Arabic plurals have all six categories (English: `one`, `other`). It then
   renders every message containing an argument with `createTranslator({ locale: "ar-u-nu-arab",
   formats: INTL_FORMATS })` and sample values (numbers for plural/number arguments, short text
   for the rest) and asserts no Arabic-Indic digit (`[٠-٩۰-۹]`) appears. Forcing `-u-nu-arab`
   makes any unpinned number visible even on Node's ICU, which would otherwise hide it (R7).
2. **`tests/unit/locale-format.test.ts`** (new). Each helper and `formatStorePrice` with
   `ar-u-nu-arab` and `en`: Western digits, month names in Arabic dates, delivery dates never
   shifted by time zone, a known value per date kind.
3. **`tests/unit/no-direct-formatting.test.ts`** (new, like `no-physical-direction-classes`).
   Scans `src/**/*.{ts,tsx}` and fails on `format.number(`, `format.dateTime(`,
   `.toLocaleString(`, `.toLocaleDateString(`, `.toLocaleTimeString(`, `new Intl.NumberFormat(`
   and `new Intl.DateTimeFormat(` outside the allowed files: `src/lib/locale-format.ts`,
   `src/lib/money.ts`, and the non-display uses `src/lib/checkout/delivery-date.ts` (store-date
   arithmetic with `en-CA`) and `src/lib/env.ts` (time-zone validation). `format.list` and
   `Intl.ListFormat` stay allowed (they join words, not numbers).

Plus one end-to-end regression check, `tests/e2e/formatting.spec.ts`: it opens the Arabic shop,
product, cart, checkout review, order, My orders, admin orders, admin customers and customer
pages, and reads the order confirmation and a status email from the outbox, asserting no
Arabic-Indic digits and Arabic month names in dates. Because Node's ICU already defaults to
Western digits it mainly guards against hard-coded text and data, so the unit checks above are
the real gate.

## R11. The review record

**Decision**: `contracts/formatting.md` lists every place a price, number, date or time appears
(FR-020), grouped by area, with the helper or message it uses and its finding. The findings found
while planning are already listed there (R7, R8, R9). Each one is fixed in the implementation or
marked "correct as is" with the reason. The record ships with the feature, so later reviews start
from it.
