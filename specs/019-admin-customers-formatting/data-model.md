# Data Model: Admin Customer List and Language Formatting Review

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

**No schema changes and no migration.** The feature reads existing tables and adds formatting
configuration in code.

## Read: `users` (existing)

| Column | Used for |
|--------|----------|
| `id` | customer page URL `/admin/customers/{id}` |
| `name` | list, page, search (`ILIKE`, R3) |
| `email` | list, page, search (stored lower case) |
| `email_verified` | "Not verified" label when false (FR-007) |
| `is_admin` | "Staff" label when true (FR-007); never changed here (FR-003) |
| `phone` | customer page, or "Not given" |
| `locale` | customer page "Language" (`en` → "English", `ar` → "العربية") |
| `created_at` | joined date (`date` kind, store time zone) and the default sort |

Never selected: `image`, `email_verification_sent_at`, sessions, accounts, saved addresses,
carts, drafts (FR-022, clarification Q4).

## Read: `orders` (existing)

| Column | Used for |
|--------|----------|
| `user_id` | grouping per customer; index `orders(user_id, status)` and `orders(user_id, placed_at desc)` exist |
| `total_minor` | summed for total spent (after discount, with fee) |
| `payment_status`, `refund_state` | the spent rule (R2) |
| everything `listAdminOrders` already selects | the customer page order table (R4) |

## Derived: customer summary (never stored)

| Field | Definition |
|-------|------------|
| `orderCount` | `COUNT(*)` of the user's orders, every status (FR-005) |
| `spentMinor` | `SUM(total_minor)` of orders where `payment_status = 'PAID' AND refund_state <> 'REFUNDED'`, 0 when none (FR-006, clarification Q1) |

Pure rule (`src/lib/admin/customer-rules.ts`):

```text
countsAsSpent({ paymentStatus, refundState }) = paymentStatus === "PAID" && refundState !== "REFUNDED"
```

| Order | Counted in `orderCount` | Counted in `spentMinor` |
|-------|:-:|:-:|
| Cash, Pending / Preparing / Out for delivery (Unpaid) | yes | no |
| Cash, Delivered (Paid) | yes | yes |
| Card, Unpaid (within window or overdue) | yes | no |
| Card, Paid, any open status or Delivered | yes | yes |
| Card, Paid, Cancelled, refund Needed | yes | yes (until marked refunded) |
| Card, Paid, Cancelled, Refunded | yes | no |
| Any Cancelled unpaid order | yes | no |

## Customer list row (`AdminCustomerRow`)

```text
{ id, name, email, emailVerified, isAdmin, createdAt: Date, orderCount: number, spentMinor: number }
```

Currency: `STORE_CURRENCY` (every order is in it, constitution VIII). Rows are parsed from the
raw query by a Zod schema (`bigint` → `number` with a safe-integer check).

## Customer list query (`CustomerListQuery`, Zod `customerListQuerySchema`)

| Param | Values | Default / invalid |
|-------|--------|-------------------|
| `q` | trimmed text, 1–100 characters | empty → no search; > 100 → `error: "queryTooLong"`, no search |
| `sort` | `joined` · `orders` · `spent` | `joined` |
| `page` | integer ≥ 1 | 1; past the end → last page |

Sort orders (all end with `created_at DESC, id DESC`):

| `sort` | `ORDER BY` |
|--------|------------|
| `joined` | `created_at DESC, id DESC` |
| `orders` | `order_count DESC, created_at DESC, id DESC` |
| `spent` | `spent_minor DESC, created_at DESC, id DESC` |

Constants: `CUSTOMERS_PER_PAGE = 25`, `MAX_CUSTOMER_QUERY_LENGTH = 100`.

## Formatting configuration (code, `src/lib/locale-format.ts`)

`INTL_FORMATS` (next-intl global `formats`, research R7, R8):

```text
number:   { latn: { numberingSystem: "latn" } }
dateTime: {
  deliveryDate: { weekday: "long", day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" },
  date:         { day: "numeric", month: "short", year: "numeric", numberingSystem: "latn" },
  dateTime:     { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", numberingSystem: "latn" },
  time:         { hour: "numeric", minute: "2-digit", numberingSystem: "latn" },
  year:         { year: "numeric", numberingSystem: "latn" },
}
```

The helpers that use it are listed in [contracts/formatting.md](./contracts/formatting.md).
