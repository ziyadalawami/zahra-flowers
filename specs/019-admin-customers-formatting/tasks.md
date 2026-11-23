---

description: "Task list for the admin customer list and language formatting review"
---

# Tasks: Admin Customer List and Language Formatting Review

**Input**: Design documents from `specs/019-admin-customers-formatting/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes.md](./contracts/routes.md),
[contracts/ui-customers.md](./contracts/ui-customers.md),
[contracts/formatting.md](./contracts/formatting.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Spec FR-021 requires automated formatting checks, constitution Principle IV
requires tests for money figures, and plan.md lists the unit and e2e files.

**Organization**: Tasks are grouped by user story, in spec order: US1 customer list (P1), US2
search (P1), US3 customer page (P1), US4 formatting review (P2). The foundational phase adds the
formatting module (the customer pages are built with it), the pure customer rules, the customer
store and an e2e helper that inserts orders directly, so each story can be tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US4 (from spec.md)

## Rules that apply to every task

These come from CLAUDE.md and the constitution:
- **Text**: no literal text or literal `aria-label`/`alt`/`title`/`placeholder` in `.tsx`. Every
  key goes in both `messages/en.json` and `messages/ar.json` (`messages-parity.test.ts`). New
  messages with numbers use `{x, number, latn}`, never `#` or a bare `{x, number}`; Arabic plurals
  have `zero` (or `=0`), `one`, `two`, `few`, `many`, `other`.
- **Layout**: logical utilities only (`ms-`, `end-`, `text-start`, `text-end`); phone first.
- **Imports**: `Link`, `redirect`, `usePathname` from `@/i18n/navigation`; only `notFound` comes
  from `next/navigation`.
- **Types**: no `any`. **Database**: Prisma only; raw SQL only as a `prisma.$queryRaw` tagged
  template (every value a parameter), never `$queryRawUnsafe`.
- **Money**: integer minor units of `STORE_CURRENCY`; amounts only through `Price` /
  `formatStorePrice`. Names in `<bdi>`, emails and phones in `<bdi dir="ltr">`.
- **Formatting**: numbers and dates only through the helpers in `src/lib/locale-format.ts` (or
  `formatStorePrice`); never `format.number(…)`/`format.dateTime(…)` directly in a component.
- **Pages**: follow the page pattern (`resolveLocale`, `getTranslations`, `buildPageMetadata` with
  `noIndex: true`), `export const dynamic = "force-dynamic"`, `requireAdmin(locale, returnPath)`
  before any read. No `loading.tsx`; links into the pages show `PendingLinkIndicator`.
- **Read-only**: no Server Actions, no writes, no logs in this feature (FR-003, FR-022).
- **Comments**: cite spec IDs (for example `specs/019-admin-customers-formatting FR-006, research R2`).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: A clean starting point. No schema change and no migration in this feature.

- [X] T001 Create the branch `019-admin-customers-formatting` from `main`, then run `npm run typecheck`, `npm run lint` and `npm run test` to confirm the baseline is green before any change (if something already fails, note it in the task and check whether it predates the branch).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The formatting module and configuration (used by the new pages and by US4), the
pure customer rules, the customer store, and the e2e helpers.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T002 Create `src/lib/locale-format.ts` (research R7, R8; contracts/formatting.md "Helpers"):
  - `export const INTL_FORMATS` (`as const satisfies Formats` from `next-intl`), exactly:
    `number: { latn: { numberingSystem: "latn" } }` and `dateTime: { deliveryDate: { weekday: "long", day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" }, date: { day: "numeric", month: "short", year: "numeric", numberingSystem: "latn" }, dateTime: { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", numberingSystem: "latn" }, time: { hour: "numeric", minute: "2-digit", numberingSystem: "latn" }, year: { year: "numeric", numberingSystem: "latn" } }`.
  - A `Formatter` type: `Pick<ReturnType<typeof createFormatter>, "number" | "dateTime">` (works with `getFormatter`, `useFormatter`, `createFormatter`).
  - Helpers, each passing explicit options (spread from `INTL_FORMATS`, so they work even with a formatter created without `formats`): `formatCount(format, n)` (integer, `latn`); `formatDecimal(format, n, digits)` (`minimumFractionDigits = maximumFractionDigits = digits`, `latn`); `formatDeliveryDate(format, isoDate)` (`deliveryDate`, `timeZone: "UTC"`, via `isoDateToUtcDate`); `formatCalendarDay(format, isoDate)` (`date`, `timeZone: "UTC"`); `formatDate(format, at, timeZone)` (`date`); `formatDateTime(format, at, timeZone)` (`dateTime`); `formatTime(format, at, timeZone)` (`time`); `formatSlotTime(format, minute)` and `formatSlotRange(format, start, end)` (same behaviour as in `src/lib/checkout/format.ts`, using the `time` options on a fixed UTC day); `formatYear(format, at, timeZone)` (`year`).
  - Do not delete `src/lib/checkout/format.ts` yet (US4 moves its callers and deletes it, T042).
- [X] T003 [P] Write `tests/unit/locale-format.test.ts` (research R10 check 2): with `createFormatter({ locale: "ar-u-nu-arab", timeZone: "UTC", formats: INTL_FORMATS })` and the same for `en`, assert for every helper and for `formatStorePrice` (`src/lib/money.ts`): no character in `[٠-٩۰-۹]`; `formatDate`/`formatCalendarDay` in Arabic, for the 15th of each month of 2026, contain exactly the month names `يناير`, `فبراير`, `مارس`, `أبريل`, `مايو`, `يونيو`, `يوليو`, `أغسطس`, `سبتمبر`, `أكتوبر`, `نوفمبر`, `ديسمبر` in that order, never a Levantine name (`كانون`, `شباط`, `آذار`, `نيسان`, `أيار`, `حزيران`, `تموز`, `آب`, `أيلول`, `تشرين`) and no `/`; `formatDeliveryDate("2026-11-23")` gives `Monday, November 23, 2026` (en) and contains `الاثنين` and `نوفمبر` (ar) in `America/Los_Angeles` and `Asia/Tokyo` formatter time zones alike (never shifted); `formatTime` of 14:05 store time gives `2:05 PM` (en) and contains `م` (ar); `formatSlotTime(…, 990)` gives `4:30 PM`; `formatCount(…, 1234)` gives `1,234`; `formatDecimal(…, 4.5, 1)` gives `4.5`.
- [X] T004 Wire the formats into next-intl: in `src/i18n/request.ts` return `formats: INTL_FORMATS` next to `locale` and `messages`; in `src/types/next-intl.d.ts` add `Formats: typeof INTL_FORMATS` to `AppConfig` (import the type from `@/lib/locale-format`). `NextIntlClientProvider` in `src/app/[locale]/layout.tsx` inherits them (research R7); do not pass them by hand. Run `npm run typecheck`.
- [X] T005 [P] Create `src/lib/admin/customer-rules.ts` (pure; research R2, R3; data-model.md):
  - `export const CUSTOMERS_PER_PAGE = 25;` and `export const MAX_CUSTOMER_QUERY_LENGTH = 100;`
  - `export const CUSTOMER_SORTS = ["joined", "orders", "spent"] as const;` and `type CustomerSort`.
  - `countsAsSpent({ paymentStatus, refundState })` → `paymentStatus === "PAID" && refundState !== "REFUNDED"` (clarification Q1, FR-006; doc comment with the table from data-model.md).
  - `escapeLike(text)` → escapes `\`, `%` and `_` with a backslash (for `ILIKE … ESCAPE '\'`).
  - `customerListQuerySchema` (Zod) over the raw search params: `q` — trimmed text; empty means no search; "> 100 → `error: "queryTooLong"`, no search" (output `{ q?: string; queryError?: "queryTooLong"; rawQ?: string }` so the page can show the typed text back); `sort` — `joined` · `orders` · `spent`, invalid → `joined`; `page` — integer ≥ 1, invalid → 1. A repeated param (array) takes the first value.
- [X] T006 [P] Write `tests/unit/customer-rules.test.ts`: every row of the data-model.md "Order" table through `countsAsSpent` (`PAID`+`NONE` true, `PAID`+`NEEDED` true, `PAID`+`REFUNDED` false, `UNPAID`/`FAILED` false); `escapeLike` on `50%_off\x` → `50\%\_off\\x`; the schema: `"  sara  "` → `q: "sara"`, `"   "` → no `q`, 101 characters → `queryError: "queryTooLong"` and no `q`, 100 characters accepted, `sort=bogus` → `joined`, `page=0`/`-1`/`abc` → 1, `page=3` → 3, `sort=["orders","spent"]` → `orders`.
- [X] T007 Create `src/lib/admin/customer-admin-store.ts` (`import "server-only"`; research R1, R2; data-model.md). Only call it after `requireAdmin`.
  - `listAdminCustomers({ q, sort, page })`: one `prisma.$queryRaw` tagged template: `users u` `LEFT JOIN (SELECT user_id, COUNT(*)::bigint AS order_count, COALESCE(SUM(total_minor) FILTER (WHERE payment_status = 'PAID' AND refund_state <> 'REFUNDED'), 0)::bigint AS spent_minor FROM orders GROUP BY user_id) o ON o.user_id = u.id`, `WHERE` (only when `q` is set) `u.name ILIKE ${pattern} ESCAPE '\' OR u.email ILIKE ${pattern} ESCAPE '\'` with `pattern = "%" + escapeLike(q) + "%"`, the `ORDER BY` from data-model.md "Sort orders" (`COALESCE(o.order_count, 0)` / `COALESCE(o.spent_minor, 0)` then `u.created_at DESC, u.id DESC`), `LIMIT 25 OFFSET (page - 1) * 25`. Build the `WHERE`/`ORDER BY` variants with `Prisma.sql` fragments chosen from a fixed map (never from user text). A second tagged query counts the matching users; `pageCount = max(1, ceil(total / 25))`; a page past the end uses the last page (re-query with the clamped page), like `listAdminOrders`.
  - Parse each row with a Zod schema: `id`, `name`, `email` strings; `email_verified`, `is_admin` booleans; `created_at` Date; `order_count`, `spent_minor` bigint → `number` with a `Number.isSafeInteger` check. Return `{ rows: AdminCustomerRow[], page, pageCount, total }` with `AdminCustomerRow = { id, name, email, emailVerified, isAdmin, createdAt, orderCount, spentMinor }`.
  - `readAdminCustomer(userId)`: the same aggregate restricted to `u.id = ${userId}` (one shared SQL fragment for the summary, so the list and the page can never disagree, SC-002), plus `phone` and `locale`; returns null for an unknown id. Never select addresses, sessions, accounts or payment data (FR-022).
- [X] T008 [P] Create `tests/e2e/helpers/customers.ts`: `insertOrder(email, { status = "PENDING", paymentMethod = "CASH_ON_DELIVERY", paymentStatus = "UNPAID", refundState = "NONE", totalMinor = 5000 })` modelled on `insertCouponOrder` in `tests/e2e/helpers/coupons.ts` (same required columns, no coupon columns, `subtotal_minor = total_minor`, `discount_minor = 0`, `payment_status`/`refund_state` cast to their enums, `payment_deadline` 20 minutes ahead for card orders, returns the order number); `setCreatedAt(email, date)` (to control the "newest" order and ties); `userIdOf(email)`.

**Checkpoint**: Foundation ready. `npx vitest run tests/unit/locale-format.test.ts tests/unit/customer-rules.test.ts` passes and `npm run typecheck` is green.

---

## Phase 3: User Story 1 - Staff see the list of customers (Priority: P1) 🎯 MVP

**Goal**: `/admin/customers` lists every account with name, email, joined date, order count,
total spent and labels, 25 per page, with three sort orders, for staff only.

**Independent Test**: With accounts A (cash Delivered/Paid 80.00, card Paid 50.00, cancelled
unpaid 30.00), B (card Paid then Cancelled and Refunded), C (no orders), D (unverified) and the
admin, open `/en/admin/customers` and `/ar/admin/customers` and check every row, the labels, the
three sorts and paging; open it as a customer and logged out and check the refusals.

### Tests for User Story 1

- [X] T009 [P] [US1] Write `tests/e2e/admin-customers.spec.ts` "list" tests (fresh accounts per test, orders through `insertOrder`): A shows 3 orders and the price of 130.00 (`formatPrice` from `tests/e2e/helpers/cart.ts`), B shows 1 order and 0.00, C shows 0 and 0.00; D shows "Not verified"; the admin shows "Staff"; "Highest spending" puts A above B and C, "Most orders" puts A first, ties ordered newest first (use `setCreatedAt`); with 26 matching accounts (search by a shared unique name prefix so other tests' accounts don't interfere) page 2 exists and keeps `sort`; a customer opening `/en/admin/customers` lands on the home page and a logged-out visitor on `/en/login?reason=admin…`; the Arabic page shows Western digits and an Arabic month name in the joined date; `expectNoSeriousA11yIssues` on both languages.

### Implementation for User Story 1

- [X] T010 [P] [US1] Add the US1 message keys to `messages/en.json` and `messages/ar.json` (contracts/ui-customers.md): `admin.nav.customers`; `admin.customers.title`, `.description`; `admin.customers.sort.label`, `.joined` ("Newest"), `.orders` ("Most orders"), `.spent` ("Highest spending"); `admin.customers.count` (`{count, plural, …}` with `{count, number, latn}` in every branch, Arabic six forms); `admin.customers.columns.name`, `.email`, `.joined`, `.orders`, `.spent`, `.caption`; `admin.customers.labels.staff`, `.unverified`; `admin.customers.empty`.
- [X] T011 [P] [US1] Create `src/components/admin/customer-labels.tsx` (Server): renders nothing, or `Badge variant="muted"` with `admin.customers.labels.staff` when `isAdmin` and `Badge variant="warning"` with `admin.customers.labels.unverified` when `!emailVerified` (FR-007).
- [X] T012 [US1] Create `src/components/admin/admin-customer-table.tsx` (Server; contracts/ui-customers.md): props `rows: AdminCustomerRow[]`, `query?: string`. Below `sm`: one `Card` per row (name link, email, labels, joined, orders, spent). From `sm`: a `<table>` with `<caption className="sr-only">`, `scope="col"` headers, columns Name (+ `CustomerLabels`), Email, Joined, Orders, Total spent; numeric cells `text-end tabular-nums`. Name links to `/admin/customers/{id}` with `PendingLinkIndicator`; name in `<bdi>`, email in `<bdi dir="ltr">`, both `break-words`. Joined: `formatDate(format, row.createdAt, env.STORE_TIME_ZONE)`; orders: `formatCount`; spent: `<Price amountMinor={row.spentMinor} />`. Empty rows without a query: `admin.customers.empty` (the no-match state is added in US2, T020).
- [X] T013 [US1] Widen `PaginationLinksProps.pathname` in `src/components/admin/pagination-links.tsx` to accept `"/admin/customers"` and the customer page path (`` `/admin/customers/${string}` ``), checking that the next-intl `Link` `href` still type-checks.
- [X] T014 [US1] Create `src/app/[locale]/admin/customers/page.tsx` (contracts/routes.md): `generateMetadata` (`href: "/admin/customers"`, `noIndex: true`); parse `searchParams` with `customerListQuerySchema`; build `kept` (`sort` when not `joined`; `q` is added in US2) and the return path; `await requireAdmin(locale, returnPath)`; `await sweepOverduePayments("render")` (CLAUDE.md "Payments": pages that read customers' orders sweep first; the figures don't depend on it, but staff then see the same statuses on the customer page); `listAdminCustomers`; render `AdminPageHeader`, the sort links (a `<nav aria-label>` list of three `Link`s that keep the other query values and drop `page`, `aria-current="true"` on the current one, min height 44 px), the `admin.customers.count` line, `AdminCustomerTable` and `PaginationLinks`.
- [X] T015 [US1] Add `{ href: "/admin/customers", key: "customers" }` after Orders in `ITEMS` in `src/components/admin/admin-nav.tsx` (current on `/admin/customers` and below, FR-002).

**Checkpoint**: US1 works on its own: `npx playwright test tests/e2e/admin-customers.spec.ts -g list` passes.

---

## Phase 4: User Story 2 - Staff find a customer by name or email (Priority: P1)

**Goal**: A search box on the customer list finds accounts whose name or email contains the text,
in either language and any letter case, keeping sort and paging.

**Independent Test**: With "Sara Ahmed", "سارة علي" and "Omar" (`omar.k@example.com`), search
"sara", "SARA", "سارة", "omar.k", "example.com", a literal `%`, a 101-character text and
"zzzz", with and without JavaScript.

### Tests for User Story 2

- [X] T016 [P] [US2] Add "search" tests to `tests/e2e/admin-customers.spec.ts` (names include a per-test unique token so results are deterministic): "sara"/"SARA" find "Sara Ahmed {token}", "سارة" finds "سارة علي {token}", part of an email finds it, "%" alone finds no test account unless its name has one, the 101-character search shows `admin.customers.errors.queryTooLong` text and the full list, "zzzz{token}" shows the no-match message and "Clear search" returns to the full list; a search then "Most orders" keeps `q`; page links keep `q` and `sort`.
- [X] T017 [P] [US2] Write `tests/e2e/admin-customers-no-js.spec.ts` (`javaScriptEnabled: false`): submitting the search form filters the list, the sort links and "Clear search" work, and the customer page opens from a result.

### Implementation for User Story 2

- [X] T018 [P] [US2] Add the US2 keys to both message files: `admin.customers.search.label` ("Search by name or email"), `.placeholder`, `.submit`, `.clear`; `admin.customers.noMatch` (`{query}`); `admin.customers.errors.queryTooLong` (`{max, number, latn}`).
- [X] T019 [US2] Create `src/components/admin/customer-list-filters.tsx` (Server; contracts/ui-customers.md): a `GET` form to `/admin/customers` with a labelled `Input type="search" name="q"` (value = the typed text, no `maxLength` so the server message can show), a hidden `sort` when not `joined`, a submit `Button`, a "Clear search" `Link` (keeps `sort`) when a search is active, and the `queryTooLong` error linked with `aria-describedby` and `aria-invalid`. Move the sort links from T014 into this component so they sit with the search (they keep `q`).
- [X] T020 [US2] Wire search into `src/app/[locale]/admin/customers/page.tsx`: pass `q` to `listAdminCustomers`, add `q` to `kept` (so sort and page links keep it), render `CustomerListFilters`, and in `src/components/admin/admin-customer-table.tsx` show `admin.customers.noMatch` with the query in `<bdi>` plus a "Clear search" link when `query` is set and there are no rows.

**Checkpoint**: US1 and US2 work: the list and search e2e tests and the no-JS spec pass.

---

## Phase 5: User Story 3 - Staff open a customer's details and orders (Priority: P1)

**Goal**: `/admin/customers/{userId}` shows the customer's details, the same figures as the list
and every order (25 per page) linking to the admin order page; the admin order page links back.

**Independent Test**: Open customer A: details, labels, the same two figures, all three orders
newest first with status and payment badges, each linking to `/admin/orders/{number}`; customer C
shows "No orders yet"; `/en/admin/customers/unknown` is a 404; A's admin order page links to A.

### Tests for User Story 3

- [X] T021 [P] [US3] Add "customer page" tests to `tests/e2e/admin-customers.spec.ts`: the figures on A's page equal A's list row (SC-002); the three orders appear newest first with status and payment text and link to `/en/admin/orders/{number}`; phone shows "Not given" until `setPhone` (`tests/e2e/helpers/account.ts`) sets one, then shows it left to right; language shows "English" for an `en` sign-up and "العربية" for an `ar` one; C shows the empty orders text; `/en/admin/customers/unknown` shows the 404 page; the customer name on A's admin order page opens A's customer page; a customer and a logged-out visitor are refused on the customer page; no saved address text appears even when A has one (`insertAddresses`); Arabic page: Western digits, Arabic month names; `expectNoSeriousA11yIssues`.

### Implementation for User Story 3

- [X] T022 [P] [US3] Add the US3 keys to both message files: `admin.customers.detail.back` ("All customers"), `.details`, `.name`, `.email`, `.phone`, `.phoneNotGiven` ("Not given"), `.joined`, `.language`, `.labels`, `.orders`, `.ordersCount` (`{count, plural, …}` with `{count, number, latn}`), `.spent`; `admin.customers.languages.en` ("English" in both files), `admin.customers.languages.ar` ("العربية" in both files); `admin.orders.detail.viewCustomer` ("View customer {name}").
- [X] T023 [P] [US3] Add an optional `userId?: string` to `AdminOrderListInput` and its `where` in `listAdminOrders` (`src/lib/admin/order-admin-store.ts`, research R4); add `id: true` to the `user` select of `readAdminOrder`.
- [X] T024 [US3] Create `src/components/admin/admin-customer-detail.tsx` (Server; contracts/ui-customers.md): a `<dl>` with name (`<bdi>`), email and phone (`<bdi dir="ltr">`, or `admin.customers.detail.phoneNotGiven`), joined (`formatDate`, store time zone), language (`admin.customers.languages.{locale}`), `CustomerLabels`, order count (`formatCount`) and total spent (`Price`); then an "Orders" heading, the `ordersCount` line, `AdminOrderTable` (`filtered={false}`, so its empty text is the existing "There are no orders yet.") and `PaginationLinks` for `/admin/customers/{id}`.
- [X] T025 [US3] Create `src/app/[locale]/admin/customers/[userId]/page.tsx` (contracts/routes.md): validate `userId` with `z.string().min(1).max(100)` (else `notFound()`); parse `page` (integer ≥ 1, else 1); `await requireAdmin(locale, `/admin/customers/${userId}…`)`; `await sweepOverduePayments("render")`; `readAdminCustomer(userId)` (null → `notFound()`); `listAdminOrders({ userId, page })`; `generateMetadata` uses the generic `admin.customers.title`, never the customer's name (metadata runs without the admin check, so a name there would reach non-staff); render a back `Link` to `/admin/customers` with `PendingLinkIndicator`, `AdminPageHeader` with the name, and `AdminCustomerDetail`.
- [X] T026 [US3] In `src/app/[locale]/admin/orders/[orderNumber]/page.tsx` pass `row.user` (now with `id`) to `AdminOrderDetail`, and in `src/components/admin/admin-order-detail.tsx` (prop `customer: { id: string; name: string; email: string }`) make the customer name a `Link` to `/admin/customers/{id}` with `PendingLinkIndicator` and accessible name `admin.orders.detail.viewCustomer` (FR-013).

**Checkpoint**: US1–US3 work: all `admin-customers` e2e tests pass in both languages.

---

## Phase 6: User Story 4 - Every price, number and date reads correctly in both languages (Priority: P2)

**Goal**: Every page and email follows the rules in contracts/formatting.md: Western digits in
both languages, one price format, correct plurals, one style per date kind, store time zone, and
values that keep their reading order.

**Independent Test**: The three new unit checks pass; the e2e walk shows no Arabic-Indic digit and
Arabic month names; a manual pass through the review record in both languages finds nothing open.

### Tests for User Story 4

- [X] T027 [P] [US4] Write `tests/unit/message-formatting.test.ts` (research R10 check 1). For both message files, walk every string and assert: no `#` inside any plural branch; every `{name, number` argument is exactly `{name, number, latn}`; no `{name, date` or `{name, time` argument; every Arabic `plural` has `zero` or `=0`, and `one`, `two`, `few`, `many`, `other`; every English `plural` has `one` and `other`. Then, for every message with an argument, render it with `createTranslator({ locale: "ar-u-nu-arab", messages: ar, formats: INTL_FORMATS })` (and `en-u-nu-arab` with `en`) using sample values (numbers 0, 1, 2, 3, 11, 100 for arguments named in a `plural` or `number`, `"x"` for others; rich-text tags as `(chunks) => chunks`) and assert no `[٠-٩۰-۹]` in the output. Expected to fail until T033–T035.
- [X] T028 [P] [US4] Write `tests/unit/no-direct-formatting.test.ts` (research R10 check 3, modelled on `tests/unit/no-physical-direction-classes.test.ts`): scan `src/**/*.{ts,tsx}` and fail on `format.number(`, `format.dateTime(`, `.toLocaleString(`, `.toLocaleDateString(`, `.toLocaleTimeString(`, `new Intl.NumberFormat(`, `new Intl.DateTimeFormat(` outside `src/lib/locale-format.ts`, `src/lib/money.ts`, `src/lib/checkout/delivery-date.ts` and `src/lib/env.ts`; the failure message names the file and line and points to `locale-format.ts`. Expected to fail until T036–T042.
- [X] T029 [P] [US4] Write `tests/e2e/formatting.spec.ts` (research R10): one customer with an order placed in Arabic (`/ar/…` checkout, cash) and a status change to Preparing; then, in Arabic, read the visible text (`page.locator("main").innerText()` plus the header) of the shop, a product page, the cart, the checkout review, the order page, My orders, and, as an admin, `/ar/admin`, `/ar/admin/orders`, the order's admin page, `/ar/admin/products`, `/ar/admin/delivery`, `/ar/admin/coupons`, `/ar/admin/reviews`, `/ar/admin/customers` and the customer's page; and the `html` of the Arabic emails: the verification email of an account signed up on `/ar/signup`, a password-reset email requested on `/ar/forgot-password`, the password-changed email after changing the password on `/ar/account`, and the order confirmation and status emails (`waitForEmail`). Assert no `[٠-٩۰-۹]` anywhere (pages and all five emails) and that each order, joined or email date matches `/\d{1,2} (يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر) \d{4}/` (no `dd/mm/yyyy`).
- [X] T030 [P] [US4] Update `tests/unit/order-email-templates.test.ts` and `tests/unit/email-templates.test.ts` for the new date text (`date` kind for the placed date, `dateTime` for the password-changed time without a time-zone name), and `tests/unit/lifespan.test.ts` if its numbers change; keep every other assertion. Switch every test import of `@/lib/checkout/format` (at least `tests/unit/order-email-templates.test.ts`) to `@/lib/locale-format` and the new helper names, so T042 can delete the old file.

### Implementation for User Story 4

**Configuration for emails**

- [X] T031 [US4] In `src/lib/email/render.ts` pass `formats: INTL_FORMATS` to both `createTranslator` calls (`getEmailTranslator`, `getSiteTranslator`); in `src/lib/email/templates/order-shared.ts` create the formatter with `formats: INTL_FORMATS` and replace `count` with `formatCount`, `formatCalendarDate(…, "full")` with `formatDeliveryDate`, and `formatSlotRange` with the one from `locale-format.ts`.
- [X] T032 [US4] In `src/lib/email/templates/order-confirmation.ts` use `formatDate` for the placed date; in `src/lib/email/templates/order-status.ts` use `formatDateTime` for `changedAt`; in `src/lib/email/templates/password-changed.ts` create the formatter with `formats: INTL_FORMATS` and use `formatDateTime(format, changedAt, timeZone)` (research R8: no `timeZoneName`).

**Messages** (contracts/formatting.md "Review record"; the list of affected keys is in research R7)

- [X] T033 [US4] In `messages/ar.json` replace every `#` in a plural branch with `{name, number, latn}` (the plural's own argument) and every bare `{name, number}` with `{name, number, latn}`; this covers `filters.showCount`, `filters.resultCount`, `cart.headerLabel`, `cart.summary.items`, `cart.notices.productsRemoved`, `wishlist.count`, `auth.errors.tooManyAttempts`, `auth.errors.resendTooSoon`, `emails.verification.expiry`, `emails.passwordReset.expiry`, `checkout.gift.remaining`, `orders.payment.payWithin`, `admin.home.stock.outOfStock`, `admin.home.stock.lowStock`, `admin.orders.count`, `admin.photos.skipped`, `admin.categories.productCount`, `admin.occasions.productCount`, `admin.refundsNeeded`, `admin.reviewsAwaiting`, `admin.reviews.photosCount`, `account.errors.tooManyAttempts`, `reviews.stars.option`, `reviews.summary.label`, `reviews.summary.pageText`, `reviews.section.seeAll`, `reviews.prompt.yourRating`, and the `{x, number}` keys `cart.toast.stockCapped`, `cart.line.onlyAvailable`, `cart.line.fitToStock`, `cart.notices.stockCapped`, `admin.orders.statusForm.restoreOverCapacity`, `admin.products.stock.startHint`, `admin.products.stock.current`, `admin.products.stock.inline`, `admin.errors.stockInvalid`, `admin.errors.stockChangeInvalid`, `admin.errors.stockOutOfRange`, `admin.delivery.bookings.count`. Keep the Arabic wording otherwise unchanged; edit with a UTF-8-safe tool (not PowerShell `Set-Content`).
- [X] T034 [US4] Make the same `#` / `{x, number}` replacements in `messages/en.json`, so both files follow one rule (find them with the same walk as T027).
- [X] T035 [US4] Add the missing plural branches (research R9): every Arabic plural gets `zero` (or `=0`), `one`, `two`, `few`, `many`, `other` with correct Arabic wording (for example `auth.errors.tooManyAttempts`, `auth.errors.resendTooSoon`, `account.errors.tooManyAttempts`, `emails.*.expiry`, `orders.payment.payWithin`, `admin.photos.skipped`, `cart.notices.productsRemoved`, `reviews.section.seeAll`); every English plural has `one` and `other`. Run `npx vitest run tests/unit/message-formatting.test.ts tests/unit/messages-parity.test.ts` until both pass.

**Call sites** (each row of the review record marked Fix)

- [X] T036 [P] [US4] Storefront counts and ratings: `src/components/cart/header-cart-link.tsx` (badge: `formatCount`), `src/components/catalog/listing-pagination.tsx` and `src/components/catalog/listing-summary.tsx` (`formatCount`), `src/components/reviews/star-rating.tsx` and `src/components/reviews/rating-summary.tsx` (`formatDecimal(format, average, 1)`, `formatCount`), `src/components/reviews/review-card.tsx` (`formatDate`), `src/components/layout/site-footer.tsx` (`formatYear`).
- [X] T037 [P] [US4] Lifespan: check `src/lib/catalog/lifespan.ts` (and its caller in the flower-info component) formats `n`, `min`, `max` through `formatCount`; change it if not.
- [X] T038 [P] [US4] Checkout dates: `src/components/checkout/delivery-date-field.tsx` (the chosen-date text and the calendar day labels: `formatDeliveryDate`), `src/app/[locale]/checkout/page.tsx` (window `earliest`/`latest`: `formatDeliveryDate`; last-order times: `formatSlotTime` from `locale-format.ts`), `src/components/checkout/order-summary.tsx`, `src/components/checkout/delivery-slot-field.tsx` (imports from `locale-format.ts`, `formatDeliveryDate`).
- [X] T039 [P] [US4] Orders: `src/components/orders/order-confirmation.tsx` (`formatDeliveryDate`, `formatSlotRange`), `src/components/orders/order-list.tsx` (`formatDate` for placed, `formatDeliveryDate` for delivery), `src/components/orders/order-payment.tsx` (`formatDateTime` for paid/refunded, `formatTime` for the deadline), `src/components/orders/order-timeline.tsx` (`formatDateTime`), `src/components/orders/delivery-slot-text.tsx` (`formatSlotRange`).
- [X] T040 [P] [US4] Admin orders and delivery: `src/components/admin/admin-order-table.tsx` (`formatDate`, `formatDeliveryDate`), `src/components/admin/admin-order-detail.tsx` (placed `formatDate`, delivery `formatDeliveryDate`, history `formatDateTime` instead of the inline `format.dateTime`), `src/components/admin/admin-order-payment.tsx` (`formatDateTime`), `src/components/admin/delivery-bookings-table.tsx` (`formatDeliveryDate`), `src/components/admin/delivery-settings-form.tsx` (`formatSlotTime` from `locale-format.ts`).
- [X] T041 [P] [US4] Admin catalog, coupons and reviews: `src/components/admin/admin-product-table.tsx` (stock `formatCount`), `src/components/admin/product-form.tsx` (hint example `formatCount`), `src/app/[locale]/admin/products/new/page.tsx` and `src/app/[locale]/admin/products/[productId]/page.tsx` (`maxPrice` `formatCount`), `src/components/admin/admin-coupon-table.tsx` (uses, limits `formatCount`; expiry `formatCalendarDay`), `src/app/[locale]/admin/coupons/[couponId]/page.tsx` (`formatCount`), `src/components/admin/admin-review-table.tsx` (`formatDate`), `src/components/admin/admin-review-detail.tsx` (`formatDateTime`).
- [X] T042 [US4] Remove `src/lib/checkout/format.ts` once nothing imports it (`grep -r "checkout/format"` is empty); run `npm run typecheck`, `npx vitest run tests/unit/no-direct-formatting.test.ts tests/unit/locale-format.test.ts tests/unit/message-formatting.test.ts`.
- [X] T043 [US4] Direction review (FR-019): on the pages and emails in the review record, confirm amounts (`Price`), order numbers, phone numbers, emails and codes sit in `<bdi dir="ltr">` (emails: `isolate()` or `<bdi dir="ltr">`) and names in `<bdi>`; fix any that don't (for example the account page phone, `src/components/account/`), and note each in the record.
- [X] T044 [US4] Manual pass in both languages through every row of `specs/019-admin-customers-formatting/contracts/formatting.md` (quickstart.md Scenario 4, including `.outbox/` emails): change each **Fix** row to done and each **Check** row to Fix or OK with the reason; add any new finding as a row. Update existing e2e specs whose text assertions change because of the new date kind or plural wording (search `tests/e2e/` for the old date formats and messages).

**Checkpoint**: All four stories work; the three formatting unit checks and `formatting.spec.ts` pass.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T045 [P] Update `CLAUDE.md`: a **Customers** bullet in Project Overview (`specs/019-admin-customers-formatting/`: read-only list with joined date, order count and total spent, search by name or email, customer page with orders; editing, deleting and roles out of scope); an Architecture **Customers** entry (`customer-rules.ts`, `customer-admin-store.ts` raw query, spent = Paid and not refunded, `listAdminOrders` `userId`, routes, `requireAdmin`, no logs); a **Formatting** entry (`src/lib/locale-format.ts` with `INTL_FORMATS` wired through `request.ts`, emails and `next-intl.d.ts`; `{x, number, latn}` in messages, never `#`; the five date kinds; why: runtime ICU defaults differ; the three unit checks and the `ar-u-nu-arab` trick); Folders: `src/lib/locale-format.ts` replaces `src/lib/checkout/format.ts`, new admin components; remove mentions of `formatPlacedDate`/`formatCalendarDate` if any.
- [ ] T046 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; all must pass. Then stop any server left on port 3000 (a leftover server breaks later runs).
- [ ] T047 Run quickstart.md Scenarios 1–3 by hand in both languages, including with JavaScript disabled, and confirm SC-001 (find a customer and open their orders in under 20 seconds) and SC-003 (with 10,000 users and 50,000 orders inserted in a scratch database, the first list page renders in under 2 s for every sort and a search); record the timing in the PR description, then remove the scratch data.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none.
- **Foundational (Phase 2)**: after Setup; blocks every story. T003 after T002; T004 after T002; T006 after T005; T007 after T005.
- **US1 (Phase 3)**: after Phase 2.
- **US2 (Phase 4)**: after US1 (it extends the list page and table).
- **US3 (Phase 5)**: after Phase 2 and T013 (pagination path) from US1; the customer page is reachable by URL without US1's list, but the e2e test opens it from the list, so run it after US1.
- **US4 (Phase 6)**: after Phase 2 only; independent of US1–US3 except that T029 visits the customer pages (run T029 last).
- **Polish (Phase 7)**: after all stories.

### Within each story

- Write the tests first and see them fail, then the messages, then components, then pages.
- US4: T027–T030 first; T031–T035 (emails, messages) before T036–T041 (call sites); T042 after all call sites; T043–T044 last.
- Message files are shared: tasks that edit `messages/*.json` (T010, T018, T022, T033–T035) must not run at the same time as each other.

### Parallel opportunities

- Phase 2: T003, T005/T006 and T008 in parallel after T002.
- US1: T009, T010, T011 in parallel.
- US3: T021, T022, T023 in parallel.
- US4: T027–T030 in parallel; T036–T041 in parallel (different files) after T031–T035.
- US4 can run alongside US1–US3 with a second developer, apart from the message files.

---

## Parallel Example: User Story 4

```bash
# Tests first:
Task: "Write tests/unit/message-formatting.test.ts"
Task: "Write tests/unit/no-direct-formatting.test.ts"
Task: "Write tests/e2e/formatting.spec.ts"

# After the messages and email configuration (T031–T035), move call sites together:
Task: "Storefront counts and ratings (T036)"
Task: "Checkout dates (T038)"
Task: "Orders (T039)"
Task: "Admin orders and delivery (T040)"
Task: "Admin catalog, coupons and reviews (T041)"
```

---

## Implementation Strategy

### MVP first

1. Phase 1 and Phase 2.
2. US1: the customer list with figures, labels and sorts.
3. **Stop and validate**: run the US1 e2e tests in both languages.

### Incremental delivery

1. Setup + Foundational → formatting module and customer store ready.
2. US1 → list (MVP).
3. US2 → search.
4. US3 → customer page and the link from orders.
5. US4 → store-wide formatting review and its automated checks.
6. Polish → CLAUDE.md, full gate, timings.

---

## Notes

- [P] = different files, no dependency on an unfinished task.
- Commit after each phase with Conventional Commits (`feat:`, `refactor:`, `test:`, `docs:`).
- No migration: if a task seems to need a schema change, stop and revisit research.md.
