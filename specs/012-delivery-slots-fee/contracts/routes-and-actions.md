# Contract: Routes, Query Strings, Server Actions and Form Fields

**Feature**: `012-delivery-slots-fee` | Extends `specs/007-checkout/contracts/`,
`specs/008-admin-panel/contracts/routes.md` and `specs/011-product-inventory/contracts/`.

One new route (`/admin/delivery`). No route gets a `loading.tsx`; links into it show
`PendingLinkIndicator`.

## Customer routes

| Route | Change |
|---|---|
| `/{locale}/cart` | Summary shows Subtotal, Delivery fee ("Free delivery" at 0) and Total (FR-012). Reads `delivery_settings` on every request. Still never writes. |
| `/{locale}/checkout` | + slot field and availability map (research R8). + `?notice=` `slotFull` \| `slotOff` \| `slotTooLate` (set only by the place-order redirect, R5); anything else is ignored. When no date in the window has an available slot, shows the "Delivery isn't available right now" notice instead of the form. The same-day hint lists today's last booking time per slot (FR-003b). |
| `/{locale}/checkout/review` | **307 → `/{locale}/checkout`** when the draft has no slot. Summary adds the slot (name and times) under the date, and the fee and subtotal lines; the confirmation names the total with fee. When the date or slot is no longer available (checked with `slotStatus`), shows the existing "date unavailable" alert, worded for the reason, and hides Place order. |
| `/{locale}/orders/{orderNumber}`, `/{locale}/orders` | Slot name and stored times next to the delivery date when the order has a slot; subtotal, fee and total on the order page. |

## Checkout Server Actions (`src/app/[locale]/checkout/actions.ts`)

| Action | Change |
|---|---|
| `saveCheckoutDetailsAction` | + field `deliverySlot`. After the date range check it loads slots and the counts for that date and calls `slotStatus`; errors: `deliverySlot` = `required` \| `slotFull` \| `slotOff` \| `slotTooLate`, `deliveryDate` = `dateFull` (no slot available that day). Saves the slot on the draft. |
| `placeOrderAction` | `reviewedLines` JSON gains `delivery` (below). New `placeOrder` errors: `slotUnavailable` (+ `reason`) → `clearDraftSlot`, then redirect to `/checkout?notice=slot{Reason}`. `cartChanged` may now carry `feeChanged` / `slotTimesChanged`. A draft without a slot → `draftMissing` (existing redirect to `/checkout`). |

### Checkout details form fields

| Field | Type | Rule |
|---|---|---|
| `deliverySlot` | radio group, values `morning` \| `afternoon` \| `evening` | Required. Must be `available` for `deliveryDate` at the time of sending (data-model §6). |
| `deliveryDate` | unchanged | Extra error `dateFull` when no slot is available on that date. |

### `reviewedLines` (hidden, JSON)

```text
{
  lines: [{ slug, quantity, unitPriceMinor }],   // unchanged
  totalMinor,                                    // now subtotal + fee
  delivery: { feeMinor, slot, startMinute, endMinute }
}
```

Only compared, never charged (007 research R6). A missing or malformed `delivery` is treated
like a malformed snapshot: refresh with `cartChanged`.

### `placeOrder` order of checks (research R4)

1. Lock user row; return an existing order for the checkout key.
2. Draft exists and is fresh, and has a slot (else `draftMissing`).
3. Date inside `deliveryWindow` (else `deliveryDateUnavailable`).
4. Order limits (unchanged).
5. Lock `delivery_settings` (`FOR SHARE`) and the slot row (`FOR UPDATE`).
6. Count bookings for date and slot; `slotStatus` must be `available` (else `slotUnavailable`).
   Availability comes first, so a customer whose slot is gone goes straight back to the form.
7. Build the live cart with `live.totalMinor = orderTotals({ lines, deliveryFeeMinor }).totalMinor`
   (the locked fee), then run `diffReviewedCart(reviewed, live)` and `diffReviewedDelivery` against
   the locked fee and slot times. Any difference → `cartChanged` (line groups plus `feeChanged` /
   `slotTimesChanged`). Both totals include the fee, so they only differ when something really
   changed. Before US3 the fee is 0 everywhere, so this matches 007's comparison.
8. Take stock (unchanged, 011).
9. Create the order with `subtotalMinor`, `deliveryFeeMinor`, `totalMinor`, `deliverySlot`,
   `slotStartMinute`, `slotEndMinute`; empty the cart; delete the draft.

## Admin routes

| Route | Change |
|---|---|
| `/{locale}/admin/delivery` (**new**) | Slots form, fee, 7-day bookings table. Dynamic, `noindex, nofollow`. `requireAdmin(locale, "/admin/delivery")`. In `AdminNav` after Orders. |
| `/{locale}/admin/orders` | + query `date` (`YYYY-MM-DD`, invalid → ignored) and `slot` (`morning` \| `afternoon` \| `evening` \| `none`, invalid → ignored). Combined with `status`, `q` and `page`; the filter form and pagination keep them. + "Delivery" cell (date and slot). |
| `/{locale}/admin/orders/{orderNumber}` | Slot, subtotal, fee and total. Status review step warns when restoring into a full slot (FR-022). |

### `saveDeliverySettingsAction` (`src/app/[locale]/admin/delivery/actions.ts`)

Calls `authorizeAdminAction` first. Passed straight to `useActionState` (no `.bind()`), with a
hidden `locale`. Returns `AdminActionState` via `withAdminNonce`; success re-renders with a
"Saved" notice (no redirect needed; a redirect to the same page with `?saved=1` is also fine for
no-JS).

| Field | Type | Rule |
|---|---|---|
| `version` | hidden integer | Must equal the stored version, else form error `stale` with typed values kept. |
| `slots.{key}.start` | select, minutes (`0`–`1410`, step 30) | `start < end` (`timeOrder`). |
| `slots.{key}.end` | select, minutes | Not after the next slot's start (`overlap`). |
| `slots.{key}.capacity` | number | Integer 0–999, Arabic digits accepted (`capacityRange`, `capacityFormat`). |
| `slots.{key}.enabled` | checkbox | `on` or absent. |
| `fee` | text (`inputmode="decimal"`) | `parseMoneyInput` with zero allowed; ≤ 1,000.00 in the store currency (`feeFormat`, `feeTooManyDecimals`, `feeTooLarge`). |

`{key}` is `MORNING`, `AFTERNOON` or `EVENING`; unknown keys are ignored, missing keys are an
`unexpected` error. Logs: `delivery settings saved` with the admin id only (FR-024).

### Order status action (`src/app/[locale]/admin/orders/actions.ts`)

`intent=review` for Cancelled → Pending/Delivered additionally returns `slotOverCapacity:
{ booked, capacity }` when `slotOverflowOnRestore` is true; the confirm step shows it. `intent=confirm`
is unchanged (no capacity check).
