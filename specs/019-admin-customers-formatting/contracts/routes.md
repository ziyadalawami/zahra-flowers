# Contract: Routes

**Feature**: [../spec.md](../spec.md)

Both pages are dynamic (`force-dynamic`), `noindex, nofollow`, have no `loading.tsx` (links into
them show `PendingLinkIndicator`) and work without JavaScript. Both call `requireAdmin(locale,
returnPath)` before reading anything: logged-out visitors go to `/login?reason=admin&next=…`,
customers go home, and a staff login older than 12 hours goes to `/login?reason=adminReauth`
(FR-001, 008 contracts).

## `GET /{locale}/admin/customers`

| Query | Meaning |
|-------|---------|
| `q` | search text (name or email contains, case-insensitive) |
| `sort` | `orders` or `spent`; absent means newest joined |
| `page` | page number, 25 rows per page |

- Parsed by `customerListQuerySchema`; invalid `sort` or `page` fall back to the default. `q`
  over 100 characters shows the error under the search field and the full list.
- The search form is a plain `GET` form (`q`, keeping `sort`); submitting it drops `page`.
- Sort links keep `q` and drop `page`. Page links keep `q` and `sort` (`PaginationLinks`).
- Calls `sweepOverduePayments("render")` before reading, like `/admin/orders`.
- A page past the end shows the last page (like `/admin/orders`).
- Return path for login: `/admin/customers` plus the kept query.

## `GET /{locale}/admin/customers/{userId}`

| Query | Meaning |
|-------|---------|
| `page` | page of the customer's orders, 25 per page |

- `userId` checked with `z.string().min(1).max(100)`; invalid or unknown → `notFound()` (the
  translated 404, as for unknown admin order numbers).
- Calls `sweepOverduePayments("render")` before reading orders.
- Back link "All customers" to `/admin/customers`.
- Each order links to `/admin/orders/{orderNumber}` (existing).

## Changed: `GET /{locale}/admin/orders/{orderNumber}`

- The "Customer" section links the account name to `/admin/customers/{userId}` (FR-013).

## Changed: admin navigation

- `ITEMS` in `admin-nav.tsx` gains `{ href: "/admin/customers", key: "customers" }` after
  Orders; it is current on `/admin/customers` and every page under it.

## No new actions or API routes

The feature is read-only (FR-003): no Server Actions, no route handlers, no writes.
