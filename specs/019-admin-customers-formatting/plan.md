# Implementation Plan: Admin Customer List and Language Formatting Review

**Branch**: `019-admin-customers-formatting` | **Date**: 2026-11-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/019-admin-customers-formatting/spec.md`

## Summary

Staff get a read-only **Customers** section in the admin panel: a list of every account with joined
date, order count and total spent (Paid, not refunded orders), sortable by newest, most orders or
highest spending, searchable by name or email; and a customer page with the details, the same
figures and all of the customer's orders. The whole store and every email are reviewed so that
prices, numbers, plurals, dates and times follow one set of rules in each language, with Western
digits in Arabic.

Language rules (confirmed by the user before implementation):
- **Arabic uses Western digits (0–9) everywhere**: storefront, admin panel and every email
  (account emails and order emails), for prices, counts, quantities, page numbers, ratings,
  order and phone numbers, dates and times (clarification Q2, FR-014).
- **Arabic dates use Arabic month names**: يناير، فبراير، مارس، أبريل، مايو، يونيو، يوليو،
  أغسطس، سبتمبر، أكتوبر، نوفمبر، ديسمبر, the month names of the `ar` locale. No numeric
  `dd/mm/yyyy` dates and no Levantine names (كانون الثاني…) (FR-017, research R8).

Approach:
- **Customer list**: one parameterized SQL query (users + an aggregate of orders) sorts by the
  derived figures, which Prisma's `orderBy` can't do for a filtered sum; the customer page reads
  its figures through the same query, so they always match (research R1, R2).
- **Search**: trimmed, case-insensitive `ILIKE` "contains" on name and email, wildcards escaped,
  100-character limit (R3).
- **Customer orders**: `listAdminOrders` gains a `userId` filter and the page reuses
  `AdminOrderTable` and `PaginationLinks`; the admin order page links to the customer (R4).
- **Formatting**: the root cause is that numbers inside messages (`#`, `{x, number}`) and a few
  `format.number` calls take the runtime's default digits. Node 24's ICU happens to default Arabic
  to Western digits, but older browsers don't. One module, `src/lib/locale-format.ts`, now holds
  next-intl global `formats` (a `latn` number format and five named date kinds) and the
  helpers. Messages use `{x, number, latn}`, and Arabic "medium" dates (which are numeric, with no
  month name) are replaced by the `date` kind (R7, R8).
- **Enforcement**: unit checks render every message with the locale `ar-u-nu-arab` so any
  unpinned number shows up, test each helper, and scan the source for direct formatter calls. An
  e2e walk checks Arabic pages and emails (R10). The review record is
  [contracts/formatting.md](./contracts/formatting.md) (R11).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6, next-intl ^4.15.1 (global `formats`, `createTranslator`,
`createFormatter`), Prisma 7.10 (`$queryRaw` tagged templates), Zod 4, shadcn/ui (existing
`Input`, `Button`, `Badge`, `Card`, `Alert`), lucide-react. **No new dependencies.**

**Storage**: PostgreSQL 17. **No schema change, no migration.** Reads `users` and `orders` with
existing indexes (`orders(user_id, status)`, `orders(user_id, placed_at desc)`)
([data-model.md](./data-model.md)).

**Testing**:
- **Vitest** (new): `customer-rules.test.ts` (`countsAsSpent`, `escapeLike`,
  `customerListQuerySchema`), `message-formatting.test.ts`, `locale-format.test.ts`,
  `no-direct-formatting.test.ts`. Changed: `order-email-templates.test.ts` and
  `email-templates.test.ts` (new date text), `lifespan.test.ts` if its output changes,
  `messages-parity` (existing).
- **Playwright** (new): `admin-customers.spec.ts` (list figures, labels, sorts, search, paging,
  access, customer page, link from the order page), `admin-customers-no-js.spec.ts`,
  `formatting.spec.ts` (Arabic walk and outbox emails). Existing specs that assert date or count
  text get the new wording.

**Target Platform**: Vercel (Node runtime), modern browsers, phones first.

**Project Type**: Web application (single Next.js project).

**Performance Goals**:
- Customer list first page under 2 s with 10,000 accounts and 50,000 orders (SC-003): two
  queries (rows and count), a grouped scan of `orders` by `user_id`.
- No change to static or cached storefront pages: the formatting changes alter rendered text
  only, and the new global `formats` are serialized once into the client provider.

**Constraints**:
- Read-only feature: no Server Actions, no writes, no logs (FR-003, FR-022).
- Raw SQL only as a parameterized `$queryRaw` tagged template; result rows narrowed by Zod, no
  `any` (constitution II, VI).
- Every page works without JavaScript (GET forms and links); no `loading.tsx`.
- Pages that read customers' orders call `sweepOverduePayments("render")` first (CLAUDE.md).
- No hand-built prices; no literal text in JSX; logical utilities only.
- Arabic output, pages and emails alike: Western digits only, and dates with the Arabic month
  names يناير … ديسمبر (see Language rules above); enforced by T003, T027 and T029.

**Scale/Scope**:
- 2 new admin pages, 4 new admin components, 1 new lib module pair (`customer-rules.ts`,
  `customer-admin-store.ts`), 1 new formatting module (replacing `src/lib/checkout/format.ts`).
- About 40 messages per language rewritten (`#` / `{x, number}` → `{x, number, latn}`, missing
  plural branches added) and about 35 new keys per language for the customer pages.
- About 30 call sites moved to the formatting helpers (the review record lists them).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | This feature's main subject: every number, date and currency goes through locale-aware formatters with one shared configuration; plural rules per language; new strings in both files; names in `<bdi>`, emails/phones in `<bdi dir="ltr">`, logical utilities only. | Pass |
| II. Type safety, server validation | `customerListQuerySchema` and the `userId` param validated with Zod; raw rows parsed by Zod (`bigint` → safe `number`); next-intl `Formats` typed from `INTL_FORMATS`, so a wrong format name fails `tsc`. Figures are computed on the server from database values. | Pass |
| III. Mobile-first, clear UX | Cards on phones, a table from `sm`; empty and no-match states with "Clear search"; translated error for an over-long search; `PendingLinkIndicator` on links; works without JavaScript. | Pass |
| IV. Tested commerce logic | `countsAsSpent` (money figures), `escapeLike`, the query schema, and every formatting helper including `formatStorePrice` have unit tests; e2e checks the figures against real orders (SC-002). | Pass |
| V. Built only when needed | Read-only pages; no customer editing, roles, exports or notes (out of scope). No stored aggregates or unused tables. | Pass |
| VI. Secure by default | `requireAdmin` on both pages; no actions; only the listed fields are selected (no addresses, sessions or payment details); parameterized raw SQL with escaped `LIKE` wildcards. | Pass |
| VII. Garden design, content rules | shadcn components with theme tokens (`Badge` muted/warning); no imagery or occasions added. | Pass |
| VIII. Single currency, integers | Spent is an integer sum of `total_minor` in `STORE_CURRENCY`, shown only through `Price`/`formatStorePrice`; the review confirms no other price formatting exists. | Pass |

**Post-design re-check (after Phase 1)**: Pass. One point to note, not a violation: the customer
list uses a raw (parameterized) SQL query because Prisma can't sort by a filtered aggregate;
constitution VI allows parameterized raw SQL, and the existing row locks already use it. No
Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/019-admin-customers-formatting/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R11
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes.md        # customer pages, nav, order page link
│   ├── ui-customers.md  # components, message keys, accessibility
│   └── formatting.md    # rules, helpers, review record, automated checks
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root)

```text
src/lib/locale-format.ts                  # new: INTL_FORMATS + formatCount, formatDecimal,
│                                         #   formatDeliveryDate, formatCalendarDay, formatDate,
│                                         #   formatDateTime, formatTime, formatSlotTime/Range, formatYear
src/lib/checkout/format.ts                # removed (moved into locale-format.ts; imports updated)
src/i18n/request.ts                       # + formats: INTL_FORMATS
src/types/next-intl.d.ts                  # + Formats: typeof INTL_FORMATS
src/lib/email/render.ts                   # translators get formats
src/lib/email/templates/order-shared.ts, order-confirmation.ts, order-status.ts, password-changed.ts
src/lib/catalog/lifespan.ts               # numbers via formatCount (if not already)

src/lib/admin/customer-rules.ts           # new (pure): CUSTOMERS_PER_PAGE, countsAsSpent, escapeLike,
│                                         #   customerListQuerySchema, CustomerSort
src/lib/admin/customer-admin-store.ts     # new (server-only): listAdminCustomers, readAdminCustomer
src/lib/admin/order-admin-store.ts        # listAdminOrders + userId; readAdminOrder + user.id

src/app/[locale]/admin/customers/page.tsx
src/app/[locale]/admin/customers/[userId]/page.tsx
src/app/[locale]/admin/orders/[orderNumber]/page.tsx   # passes user id

src/components/admin/
├── customer-list-filters.tsx, admin-customer-table.tsx, customer-labels.tsx,
│   admin-customer-detail.tsx             # new
├── admin-nav.tsx                         # + Customers
├── admin-order-detail.tsx                # customer name links to the customer page; helpers
└── (formatting call sites per contracts/formatting.md)

src/components/… (storefront call sites per contracts/formatting.md: header-cart-link, order-list,
  order-payment, review-card, star-rating, rating-summary, delivery-date-field, site-footer, …)

messages/en.json, messages/ar.json        # admin.customers.*, admin.nav.customers; `#` and
                                          #   `{x, number}` → `{x, number, latn}`; plural branches

tests/unit/customer-rules.test.ts, message-formatting.test.ts, locale-format.test.ts,
  no-direct-formatting.test.ts            # new
tests/e2e/admin-customers.spec.ts, admin-customers-no-js.spec.ts, formatting.spec.ts   # new
```

**Structure Decision**: The store is one Next.js project. Customer reads are admin-only, so they
live in `src/lib/admin/` next to the order store they extend, with the UI in
`src/components/admin/`. The formatting module sits at `src/lib/locale-format.ts` beside
`money.ts`, because storefront, admin and emails all use it; the checkout-specific `format.ts`
it replaces was already used far beyond checkout. CLAUDE.md gets a **Customers** entry in Project
Overview and Architecture, a **Formatting** paragraph (one module, `latn` in messages, date kinds,
the three checks), and the `locale-format.ts` path in Folders when the feature is implemented.

## Complexity Tracking

No constitution violations to justify.
