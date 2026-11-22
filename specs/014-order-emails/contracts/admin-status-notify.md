# Contract: "Notify the customer by email" on staff status changes

**Feature**: [../spec.md](../spec.md) | **Date**: 2026-11-22

Extends the status form of [008](../../008-admin-panel/contracts/) as changed by [013](../../013-order-tracking-cancel/contracts/routes-and-actions.md). Route, access checks and the two-step flow are unchanged.

## Form (`src/components/admin/order-status-form.tsx`)

Step 1 (choose a status, `intent=review`) is unchanged.

Step 2 (the confirmation, rendered after `review` returns `confirm`) adds, above the Confirm button:

```text
[x] Notify the customer by email                 (admin.orders.notifyCustomer)
    Untick to change the status without emailing  (admin.orders.notifyCustomerHint)
    the customer, for example when correcting a
    mistake.
```

- A native `<input type="checkbox" name="notifyCustomer" value="1">`, checked by default every time step 2 is shown, with a `<label>` and the hint linked by `aria-describedby`.
- Works without JavaScript (a plain form post), in both languages, keyboard accessible.
- "Cancel" (keep the current status) ignores the box.

## Action (`changeOrderStatusAction`, `src/app/[locale]/admin/orders/actions.ts`)

`orderStatusInputSchema` gains `notifyCustomer: z.literal("1").optional()`.

| Intent | `notifyCustomer` | Result | Email |
|--------|------------------|--------|-------|
| `review` | ignored | `confirm` (unchanged) | none |
| `confirm` | `"1"` | `success` | one `orderStatus` email, sent after the response |
| `confirm` | absent | `success` | none; log `order email skipped` |
| `confirm` | any | `stale`, `stockShort`, `deleted`, `invalid`, `error` | none |

Any other value of `notifyCustomer` fails validation (`invalid`) and changes nothing.

The `success` notice tells staff the outcome: `admin.orders.statusChangedEmailed` ("Status changed. The customer was emailed.") or `admin.orders.statusChangedNotEmailed` ("Status changed. No email was sent."). The notice reflects the decision, not the delivery: the email is sent after the response, so a later send failure only appears in the logs (FR-020).

## Customer cancel (`cancelOrderAction`)

No new field. A `cancelled` result always sends one `orderStatus` email of kind `cancelledByCustomer` (FR-005a). The redirect and notices are unchanged.
