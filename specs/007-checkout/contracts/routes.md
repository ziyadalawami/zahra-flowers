# Contract: Routes, Actions and Access

## Pages

All pages call `resolveLocale(params)`, build metadata with `buildPageMetadata({ …, noIndex: true })`
(FR-025), and are dynamic because they read the session. None has a `loading.tsx` (research R11).

| Route | Access | Renders | Notes |
|-------|--------|---------|-------|
| `/{locale}/checkout` | Customer; otherwise redirect to `/{locale}/login?next=/{locale}/checkout&reason=checkout` | `CheckoutDetailsForm` pre-filled from the draft, plus a compact cart list with the total | Empty cart → `CheckoutEmpty` (FR-004). At a limit → `OrderLimitNotice` instead of the form (spec edge case) |
| `/{locale}/checkout/review` | Same as above | `OrderSummary` + `PlaceOrderForm` | No live draft → redirect to `/checkout`. Empty cart → `CheckoutEmpty`. Draft date now outside the window → summary with a date error and only "Edit details" |
| `/{locale}/orders` | Customer; otherwise redirect to login with `next=/{locale}/orders&reason=orders` | `OrderList` or `OrdersEmpty` | FR-024a |
| `/{locale}/orders/{orderNumber}` | Owner only; anyone else (including logged out) → `notFound()` | `OrderConfirmation` + `CartCountReset` | `orderNumber` must match `ORDER_NUMBER_PATTERN` (uppercased first), otherwise `notFound()` (FR-024) |
| `/{locale}/login` | Changed | Shows `auth.login.reasons.{checkout,orders}` above the form when `reason` is one of those values | `reason` is allowlisted; anything else is ignored |
| `/{locale}/cart` | Changed | `CartSummary` gains the "Checkout" link to `/checkout` when the cart has lines | FR-003 |

`/checkout` and `/orders` are not in `NAV_ITEMS`. "My orders" appears in the account menu and the
phone menu's account section.

## Server Actions (`src/app/[locale]/checkout/actions.ts`)

Both are passed straight to `useActionState`. They read `locale` from a hidden field (no
`.bind()`), re-check the session (none → `redirect` to the login URL above), and never accept a
user id, price, total or order number from the form.

### `saveCheckoutDetailsAction(previous, formData)`

| Field | Rule |
|-------|------|
| `locale` | `en` \| `ar` |
| `recipientName`, `recipientPhone`, `recipientIsBuyer` (`"on"` or absent) | research R8 |
| `addressStreet`, `addressArea`, `addressCity`, `addressNotes` | research R8 |
| `deliveryDate` | `YYYY-MM-DD`, inside `deliveryWindow(now, STORE_TIME_ZONE)` |
| `giftMessage` | research R8 |

- **Success**: `saveDraft`, then `redirect({ href: "/checkout/review", locale })`.
- **Invalid**: returns `{ status: "error", fieldErrors: Partial<Record<CheckoutField, CheckoutErrorKey>>, values }`.
  `values` echoes every field so nothing typed is lost (FR-009).
- **Empty cart**: `{ status: "error", formError: "cartEmpty" }`.
- **Unexpected**: `{ status: "error", formError: "unexpected", values }`, logged per research R12.

### `placeOrderAction(previous, formData)`

| Field | Rule |
|-------|------|
| `locale` | `en` \| `ar` |
| `checkoutKey` | UUID |
| `reviewedLines` | JSON `{ lines: { slug, quantity, unitPriceMinor }[] (≤ 50), totalMinor }` |
| `codConfirmed` | Must be `"on"` |

| Outcome | Result |
|---------|--------|
| Placed, or the `checkoutKey` already has an order | `redirect({ href: "/orders/{orderNumber}", locale })` |
| Box not ticked | `{ status: "error", formError: "confirmationRequired" }`; nothing is read or written |
| Cart changed | `{ status: "error", formError: "cartChanged", changes: { removed, added, quantityChanged, priceChanged: string[] } }` (localized names), plus `refresh()` |
| Cart empty | `formError: "cartEmpty"` |
| Date no longer allowed | `formError: "deliveryDateUnavailable"` (with a link to edit) |
| Limits | `formError: "pendingLimit"` or `"dailyLimit"` |
| Draft missing or expired | `redirect({ href: "/checkout", locale })` |
| Unexpected | `formError: "unexpected"` |

```ts
type CheckoutActionState =
  | { status: "idle" }
  | {
      status: "error";
      nonce: string;
      formError?: CheckoutFormError;
      fieldErrors?: Partial<Record<CheckoutField, CheckoutErrorKey>>;
      values?: Partial<Record<CheckoutField, string>>;
      changes?: { removed: string[]; added: string[]; quantityChanged: string[]; priceChanged: string[] };
    };
```

Success never returns a state: it redirects. An error never changes the cart or creates an order.

## Login reason note

`returnPathSchema` already accepts `/{locale}/checkout` and `/{locale}/orders`. The login page
adds `reason: z.enum(["checkout", "orders"]).optional().catch(undefined)`. After login, the existing
flow merges the guest cart and goes to `next` (FR-002).

## Environment

| Variable | Rule |
|----------|------|
| `STORE_TIME_ZONE` | **Required.** IANA zone name accepted by `Intl.DateTimeFormat` (for example `Asia/Riyadh`). Added to `.env.example`, `src/lib/env.ts`, Playwright's `webServer.env` and the deployment settings (research R2) |

## Logging

One JSON line per event, scope `checkout`: `order placed` (`userId`, `orderId`, `orderNumber`),
`order refused` (`userId`, reason key), `unexpected error` (`reason` from `describeError`). Never
names, phones, addresses or gift messages (FR-032).
