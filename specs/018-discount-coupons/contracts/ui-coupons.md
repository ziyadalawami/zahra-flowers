# Contract: Components, Messages and Accessibility

**Feature**: [../spec.md](../spec.md) | **Routes**: [routes.md](./routes.md)

Every string lives in `messages/en.json` and `messages/ar.json` (parity test). Amounts go through
`Price` / `formatStorePrice`; codes are shown in `<bdi dir="ltr">` (emails: `isolate()`). Layout
uses logical utilities only. Components are shadcn/ui (`Input`, `Button`, `Alert`, `Badge`,
`Card`, `Table`, `RadioGroup` or native radios where no-JavaScript posts need them).

## Customer components

| Component | File | Notes |
|---|---|---|
| `CouponForm` | `src/components/checkout/coupon-form.tsx` (client) | On the review page between the summary and `PlaceOrderForm`. Label "Coupon code", `Input` (`autoCapitalize="characters"`, `autoComplete="off"`, `spellCheck={false}`, `dir="ltr"`), "Apply" button with pending state (`aria-busy`, disabled while pending). With a coupon applied: the code, the discount and a "Remove" button (`intent=remove`, its own submit). Errors render under the input with `aria-describedby` and `aria-invalid`, inside a polite live region; the typed code stays. Notices from `?coupon=` render as a status line. |
| `CouponNotice` | `src/components/checkout/coupon-notice.tsx` | Alert when the draft's coupon no longer applies (reason wording shared with the errors), with "Remove". |
| `DeliveryCharges` (changed) | `src/components/checkout/delivery-charges.tsx` | Optional `discount: { code, amountMinor }` row between subtotal and delivery fee: "Discount (CODE)" and "−amount" in the success colour token. Rendered as `<dt>`/`<dd>` like the other rows. |
| `PlaceOrderForm` (changed) | `src/components/checkout/place-order-form.tsx` | New prop `cardAllowed: boolean` and `cardUnavailableNote`. When false, only cash on delivery is offered (still a radio, pre-selected) and the note explains why. At total 0 the confirmation and recipient texts use the "nothing due" wording. |
| Order page and list (changed) | `src/components/orders/order-confirmation.tsx`, `order-list.tsx` | Pass the discount to `DeliveryCharges`; list rows add "Coupon CODE · −amount" when set. |

## Admin components

| Component | File | Notes |
|---|---|---|
| `AdminCouponTable` | `src/components/admin/admin-coupon-table.tsx` | Columns from routes.md; status as `Badge` (`Active` default, `Disabled` muted, `Expired` warning, `Used up` destructive-outline); uses link with `PendingLinkIndicator`. Cards on phones, table from `md`. |
| `CouponListFilters` | `src/components/admin/coupon-list-filters.tsx` | GET form: status select and code search. |
| `CouponForm` (admin) | `src/components/admin/coupon-form.tsx` (client) | Fields from routes.md. Type as native radios; the percentage and maximum-discount fields show for "Percentage", the amount field for "Fixed amount" (with JavaScript the other kind's fields hide; without it both show and the server ignores the other kind's values). Amounts take the store currency's decimals and show its symbol through the formatter. Locked code and type are read-only with a note when used. Field errors with `aria-describedby`; pending submit. |
| `CouponEnabledForm` | `src/components/admin/coupon-enabled-form.tsx` | One button: "Disable coupon" or "Enable coupon", with `version`. |
| `OrderListFilters` (changed) | `src/components/admin/order-list-filters.tsx` | "Coupon code" input and chip. |
| `AdminOrderDetail` / `AdminOrderTable` (changed) | | Discount row / line. |
| `OrderStatusForm` (changed) | | The confirm step shows the `couponRestore` warning in an `Alert`. |
| `AdminNav` (changed) | `src/components/admin/admin-nav.tsx` | `{ href: "/admin/coupons", key: "coupons" }` after delivery. |

## Message keys (both languages)

```text
checkout.coupon.label                 "Coupon code"
checkout.coupon.apply                 "Apply"
checkout.coupon.applying              "Checking…"
checkout.coupon.remove                "Remove"
checkout.coupon.applied               "{code} applied: you save {amount}"
checkout.coupon.notice.applied        "Your code was applied."
checkout.coupon.notice.replaced       "Your new code replaced the previous one."
checkout.coupon.notice.removed        "The code was removed."
checkout.coupon.errors.format         "Enter a code of 3 to 32 letters, numbers or hyphens."
checkout.coupon.errors.invalid        "This code isn't valid."
checkout.coupon.errors.expired        "This code has expired."
checkout.coupon.errors.usedUp         "This code has been used up."
checkout.coupon.errors.alreadyUsed    "You've already used this code."
checkout.coupon.errors.belowMinimum   "This code needs an order of at least {minimum}. Add {shortfall} more to use it."
checkout.coupon.errors.tooManyAttempts "Too many codes tried. Please try again in a few minutes."
checkout.coupon.keepShopping          "Continue shopping"
checkout.coupon.noLongerApplies       "{code} no longer applies: {reason}"
cart.summary.discount                 "Discount ({code})"   (DeliveryCharges reads cart.summary)
cart.summary.discountAmount           "−{amount}"
checkout.errors.couponChanged.*       one per reason + "changed": "Your coupon changed before the order was placed: …"
checkout.payment.cardUnavailableFree  "There's nothing to pay, so card payment isn't needed."
checkout.payment.cardUnavailableSmall "Card payment needs a total of at least {minimum}. You can pay on delivery."
checkout.payment.nothingDue           "Nothing to pay on delivery."
checkout.confirm.nothingDue           "I understand nothing is due on delivery."
checkout.errors.cardNotAllowed        "Card payment isn't available for this total."
orders.couponLine                     "Coupon {code} · −{amount}"
email.order.discount                  "Discount ({code})"

admin.nav.coupons                     "Coupons"
admin.coupons.title / description / new / empty / emptyFiltered
admin.coupons.columns.{code,value,maxDiscount,minOrder,expiresOn,uses,perCustomer,status}
admin.coupons.value.{percentage,fixed}   "{percent}% off" / "{amount} off"
admin.coupons.none                     "None"
admin.coupons.usesOf                   "{uses} of {limit}"
admin.coupons.status.{active,disabled,expired,usedUp}
admin.coupons.filters.{status,all,search,apply,clear}
admin.coupons.form.{code,codeHint,kind,percentage,fixedAmount,percent,amount,maxDiscount,maxDiscountHint,
  minOrder,minOrderHint,expiresOn,expiresOnHint,usageLimit,perCustomerLimit,save,create,lockedWhenUsed}
admin.coupons.errors.{codeFormat,codeTaken,lockedWhenUsed,percentRange,amountRequired,amountFormat,
  maxDiscountPositive,minOrderFormat,expiryPast,usageLimitRange,perCustomerRange,perCustomerAboveTotal,stale}
admin.coupons.enable / disable
admin.coupons.notice.{created,saved,enabled,disabled}
admin.orders.filters.coupon            "Coupon code"
admin.orders.couponRestore.{overTotal,overCustomer,expired,disabled}
```

Arabic: no letter-spacing on Arabic text; the minus sign and the amount stay together through the
message pattern; numbers use Western digits like every price in the store.

## Accessibility

- The coupon input has a visible label, `aria-invalid` and `aria-describedby` on error; the
  error and notices are in a polite live region, so applying without JavaScript or with it is
  announced.
- Apply and Remove are separate buttons with their own names; Enter in the input applies.
- The discount row reads as "Discount (SPRING15), minus 18.00" (the minus is text, not only
  colour).
- Admin status badges carry text, not only colour.
- axe checks run on the review page with a coupon applied and on the admin coupon pages in both
  languages.
