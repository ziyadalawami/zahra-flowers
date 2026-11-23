# Contract: Customer Pages UI

**Feature**: [../spec.md](../spec.md)

Built from `src/components/ui/` (`Input`, `Button`, `Badge`, `Card`, `Alert`) and the existing
admin pieces (`AdminPageHeader`, `PaginationLinks`, `AdminOrderTable`), phone first, logical
utilities only, theme tokens only.

## Components (new, `src/components/admin/`)

| Component | Kind | Purpose |
|-----------|------|---------|
| `CustomerListFilters` | Server | GET form: search `Input` (label "Search by name or email", `type="search"`, `maxLength` not set so the server message shows), submit `Button`, "Clear search" link when `q` is set, the `queryTooLong` error with `aria-describedby`; below it the sort links ("Newest", "Most orders", "Highest spending") with `aria-current="true"` on the current one |
| `AdminCustomerTable` | Server | Phone: one `Card` per customer (name, email, labels, joined, orders, spent). `sm` and up: a table with columns Name (+ labels), Email, Joined, Orders, Total spent. The name links to the customer page. Empty state: "No customers yet", or with `q` "No customers match "{q}"" plus "Clear search" |
| `CustomerLabels` | Server | `Badge variant="muted"` Staff, `Badge variant="warning"` Not verified |
| `AdminCustomerDetail` | Server | `<dl>` of details (name, email, phone or "Not given", joined, language, labels) and the two figures; then the heading "Orders", the order count, `AdminOrderTable` (no filters, so its empty text is "No orders yet") and `PaginationLinks` |

Text direction: names in `<bdi>`; emails and phones in `<bdi dir="ltr">`; counts and amounts with
`tabular-nums`; numeric columns aligned `text-end`. Long names and emails wrap (`break-words`).

## Message keys (both files)

```text
admin.nav.customers
admin.customers.title, .description
admin.customers.search.label, .placeholder, .submit, .clear
admin.customers.sort.label, .joined, .orders, .spent
admin.customers.count              {count, plural, …}  — "N customers", Arabic six forms, {count, number, latn}
admin.customers.columns.name, .email, .joined, .orders, .spent
admin.customers.labels.staff, .unverified
admin.customers.empty, .noMatch ({query})
admin.customers.errors.queryTooLong ({max, number, latn})
admin.customers.detail.back, .details, .name, .email, .phone, .phoneNotGiven, .joined,
  .language, .orders, .ordersCount ({count, plural, …}), .spent, .noOrders
admin.customers.languages.en, .ar
admin.orders.detail.viewCustomer   (accessible name of the customer link, "View customer {name}")
```

## Accessibility

- The search field has a visible label; the error is announced through `aria-describedby` and
  `aria-invalid`.
- The sort links are a `<nav aria-label="Sort customers">` list; the current one carries
  `aria-current="true"`.
- The table has a `<caption class="sr-only">` and `scope="col"` headers.
- Every link and button is at least 44 px tall.

## Formatting on these pages

Joined date: `date` kind. Counts: `formatCount`. Total spent: `Price` (`formatStorePrice`). See
[formatting.md](./formatting.md).
