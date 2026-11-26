# Contract: Routes

## `GET /{locale}/admin` (the dashboard)

The existing admin home page, now the dashboard. No new routes, Server Actions or API endpoints.

| Aspect | Rule |
|--------|------|
| Access | `requireAdmin(locale, "/admin")` first (already listed in `admin-entries.test.ts`); non-admins are refused like on every admin page; admin logins older than 12 hours must log in again |
| Before reading | `sweepOverduePayments("render")` (already there) |
| Rendering | `force-dynamic`, no `unstable_cache`, `noIndex: true`; no `loading.tsx` |
| Writes | none |

### Search params

| Param | Values | Missing or invalid |
|-------|--------|--------------------|
| `range` | `today`, `7d`, `30d`, `custom` | default `7d` (silently) |
| `from` | `YYYY-MM-DD`, a real date | with `range=custom`: error `customMissing` |
| `to` | `YYYY-MM-DD`, a real date | with `range=custom`: error `customMissing` |

Custom range errors (shown in a translated alert; the figures show the default period; the typed dates
stay in the fields):

| Key | When |
|-----|------|
| `customMissing` | `from` or `to` missing or not a real date |
| `customOrder` | `from` after `to` |
| `customFuture` | `to` after today (store time) |
| `customTooLong` | more than 366 days, both ends included |

`from`/`to` are ignored for the presets. Other params are ignored. Each value is at most 32 characters
(longer → treated as invalid).

### Example addresses

- `/en/admin` → last 7 days
- `/ar/admin?range=today`
- `/en/admin?range=custom&from=2026-11-01&to=2026-11-15`

## Links out of the dashboard

| From | To |
|------|----|
| A status count | `/{locale}/admin/orders?status={STATUS}` (existing filter) |
| A top product that still exists | `/{locale}/admin/products/{id}` |
| A stock alert | `/{locale}/admin/products/{id}` |
| "Out of stock" / "Low stock" totals | `/{locale}/admin/products?stock=out` / `?stock=low` (existing filters) |
| Notices | unchanged from today's admin home |
| Section links | the section tabs at the top of every admin page; Dashboard is the first tab (`/{locale}/admin`) |

Every link into a dynamic admin page shows `PendingLinkIndicator`.
