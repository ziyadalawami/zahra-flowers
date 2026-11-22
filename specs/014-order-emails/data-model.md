# Data Model: Order Email Notifications

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md) | **Date**: 2026-11-22

This feature adds one column. Emails are not stored (spec Assumptions: no email history beyond the logs).

## Order (changed)

Table `orders`, Prisma model `Order`.

| Field | Column | Type | Rules |
|-------|--------|------|-------|
| `locale` | `locale` | `String?` (`text`, nullable) | **New.** The language of the review page the order was placed from: `en` or `ar` (CHECK `orders_locale_valid`: `locale IS NULL OR locale IN ('en','ar')`). Written once by `placeOrder` and never updated (FR-008, clarification Q3). `NULL` for orders placed before this feature. |

Migration: `prisma/migrations/<timestamp>_order_locale/migration.sql` adds the nullable column and the CHECK constraint (added by hand to the generated SQL, like earlier CHECKs). No backfill.

### Email language for an order

`orderEmailLocale(order.locale, user.locale)` (pure, research R2):

| `orders.locale` | `users.locale` | Email language |
|-----------------|----------------|----------------|
| `en` / `ar` | any | `orders.locale` |
| `NULL` | `en` / `ar` | `users.locale` |
| `NULL` | anything else | `en` |

## Status change (unchanged)

`order_status_changes` already records `fromStatus`, `toStatus`, `actor` and `createdAt` (013). The status email takes those values from the change that was just saved. Whether staff unticked "Notify the customer by email" is not stored; it is logged as `order email skipped` (research R13).

## Email type (code only, not stored)

`EmailType` in `src/lib/email/render.ts`:

| Type | Sent when | Language source |
|------|-----------|-----------------|
| `verification` | unchanged (002) | unchanged (002 research R5) |
| `passwordReset` | unchanged (002) | unchanged |
| `passwordChanged` | unchanged (002, 009) | unchanged |
| `orderConfirmation` | a new order is placed (not a repeated `checkoutKey`) | `orderEmailLocale` |
| `orderStatus` | a status change is saved and the customer is to be notified | `orderEmailLocale` |

### Status email kind

`statusEmailKind({ from, to, actor })` in `src/lib/checkout/order-status.ts` (research R11):

| Condition (checked in this order) | Kind |
|-----------------------------------|------|
| `to = CANCELLED`, `actor = CUSTOMER` | `cancelledByCustomer` |
| `to = CANCELLED`, `actor = STAFF` | `cancelledByStore` |
| `from = CANCELLED` | `reopened` |
| `to = PENDING` | `backToPending` |
| `to = PREPARING` | `preparing` |
| `to = OUT_FOR_DELIVERY` | `outForDelivery` |
| `to = DELIVERED` | `delivered` |

## Order email view (code only)

The pure view the order templates take (`OrderEmailView`, `src/lib/checkout/order-email-view.ts`), built from one read (`readOrderForEmail`, research R10):

- `locale`, `to` (account email), `customerName`
- `orderNumber` (shown as `XXXX-XXXX`), `orderUrl` (`{BASE}/{locale}/orders/{orderNumber}`)
- `placedAt`, `currency`, `subtotalMinor`, `deliveryFeeMinor`, `totalMinor`
- `items`: `{ name, quantity, unitPriceMinor, lineMinor }[]` in `position` order, names from the copied `nameEn`/`nameAr`
- `recipient`: `{ name, phone, isBuyer }`; `address`: `{ street, area, city, notes }`
- `deliveryDate` (ISO date); `slot`: `{ key, startMinute, endMinute } | null` (null for orders before 012)
- `giftMessage | null`

Line prices are `unitPriceMinor × quantity` in integer minor units; the subtotal, fee and total are the stored values, never recomputed for display (constitution VIII).
