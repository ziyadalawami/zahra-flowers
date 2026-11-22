# Contract: Store Emails

**Feature**: [../spec.md](../spec.md) | **Date**: 2026-11-22

This contract replaces the "Common structure" section of [002 contracts/emails.md](../../002-user-auth/contracts/emails.md). That file's per-email table (auth links, expiry, sending rules) and "Delivery behaviour" still apply to the three auth emails unchanged.

## Common layout (all five types)

Built by `renderEmailLayout` (`src/lib/email/render.ts`, research R4). All text comes from `emails.*` in `messages/{en,ar}.json`.

- **Envelope:** `From` is `EMAIL_FROM`, `To` is the account email, `Subject` is translated.
- **Bodies:** HTML and plain text with the same information and links (FR-015).
- **HTML shell:** `<html lang="{locale}" dir="{ltr|rtl}">`, `color-scheme: light` metas, a hidden preheader, table layout (`role="presentation"`), max 600 px wide and fluid below, inline styles, `text-align: start`/`end` only (never `left`/`right`).
- **Header:** blush band (`secondary`) with the site's stacked logo rebuilt for email (research R6): the flower mark image `{BASE}/email/logo-mark.png` (explicit `width`/`height`, `alt=""` because it's decorative), and beneath it the wordmark as **live text**, `common.logoWord` over `common.logoSub` (tracked capitals for `en`, never letter-spaced for `ar`), so the store name shows even with images blocked (FR-013); then a thin `leaf` rule (research R5).
- **Heading:** one large title per email.
- **Content panel** (`card` background): the blocks below, in order.
- **Button** (optional): bulletproof table button, `primary` background, at least 44 px tall; the URL is repeated underneath after `emails.common.linkFallback`, with `dir="ltr"`.
- **Sign-off:** `emails.common.signOff`.
- **Footer:** the store name, links to `{BASE}/{locale}` (`emails.common.visitStore`) and `{BASE}/{locale}/contact` (`emails.common.contactUs`), and the type's reason line.
- **Escaping and direction:** every interpolated value is escaped; customer-typed text, the order number, phones, prices and URLs are isolated (`<bdi>`, `dir="ltr"` where Western; Unicode isolates in subjects and plain text) (research R8).
- **Links:** absolute, built from `BETTER_AUTH_URL`, with the email's locale as the first path segment (FR-016).
- **No marketing:** no promotions, product suggestions or unsubscribe link (FR-024).

### Blocks

| Block | Content | Plain text |
|-------|---------|------------|
| `paragraph` | one paragraph | the paragraph |
| `details` | label/value rows, the label small above its value (one column at every width) | `Label: value` lines |
| `items` | per line: name, `× quantity`, unit price, line price | `name × qty — line price` lines |
| `totals` | subtotal, delivery fee or "Free delivery", total (bold) | `Label: value` lines |
| `note` | tinted (`accent`) box with a title and text | title, then text |

## Auth emails (restyled only)

| Type | Heading | Blocks | Button | Reason line |
|------|---------|--------|--------|-------------|
| `verification` | `verification.subject` | greeting, `verification.intro` | `verification.button` → verify link | `common.footer` (unchanged text) |
| `passwordReset` | `passwordReset.subject` | greeting, `passwordReset.intro` | `passwordReset.button` → reset link | `common.footer` |
| `passwordChanged` | `passwordChanged.subject` | greeting, `intro`, `when`, `notYou` | `passwordChanged.button` → forgot-password | `common.footer` |

The expiry and "ignore" lines stay after the button. Existing keys and wording are not changed (FR-019); only the footer gains the two links shared by every email.

## `orderConfirmation`

Sent once per new order (research R1). Keys under `emails.orderConfirmation.*`.

| Part | Content |
|------|---------|
| Subject | `subject`: "Order {orderNumber} confirmed" / Arabic equivalent |
| Preheader | `preheader`: delivery date and total |
| Heading | `heading`: "Thank you for your order" |
| Paragraphs | greeting; `intro` with the order number and placed date |
| `details` "Delivery" | recipient name and phone, address (street, area, city, notes if any), delivery date (`formatCalendarDate`), slot name and time range (left out for orders without a slot) |
| `items` | every order line in `position` order, copied names in the email's language |
| `totals` | subtotal, delivery fee (`orders.freeDelivery` wording when 0), total |
| `note` "Payment" | cash on delivery, with the total to have ready; worded for the buyer or the recipient as on the order page (`recipientIsBuyer`) |
| `note` "Gift message" | the gift message, only when there is one |
| Button | `viewOrder` → `{BASE}/{locale}/orders/{orderNumber}` |
| Reason | `reason`: "You're receiving this because you placed order {orderNumber} at {storeName}." |

## `orderStatus`

Sent once per saved status change when the customer is notified (research R1, R12). Kind from `statusEmailKind` (data-model.md). Keys under `emails.orderStatus.*`.

| Kind | Subject (`{kind}.subject`) | Body (`{kind}.body`) adds |
|------|---------------------------|---------------------------|
| `preparing` | "Your order {orderNumber} is being prepared" | delivery date and slot |
| `outForDelivery` | "Your order {orderNumber} is on its way" | recipient name and slot |
| `delivered` | "Your order {orderNumber} was delivered" | recipient name |
| `cancelledByCustomer` | "You cancelled order {orderNumber}" | nothing is owed |
| `cancelledByStore` | "Order {orderNumber} was cancelled" | cancelled by the store, nothing is owed, contact link (`common.contactUs`) |
| `reopened` (from Cancelled) | "Order {orderNumber} is active again" | the new status name (`orders.status.*`) |
| `backToPending` (to Pending from Preparing, Out for delivery or Delivered) | "Update on your order {orderNumber}" | the order is now Pending; no mention of a cancellation |

Every status email also has (FR-007): greeting; a `details` block with the order number, the new status, the change time (`formatStatusTime`, store time zone) and the delivery date and slot (when known); the button `viewOrder` → the order page; reason `reason` ("…about your order {orderNumber} at {storeName}."). It never names a staff member. It has no item table.

## Sending rules

| Event | Sends | Doesn't send |
|-------|-------|--------------|
| `placeOrder` returns a new order | one `orderConfirmation` | a repeated `checkoutKey` (`repeated: true`); every refusal |
| Staff confirm a status change with `notifyCustomer=1` | one `orderStatus` | stale, `stockShort`, `deleted` and invalid results |
| Staff confirm with the box unticked | nothing; logs `order email skipped` | |
| Customer cancel returns `cancelled` | one `orderStatus` (`cancelledByCustomer`) | `alreadyCancelled`, `notCancellable` |

- Sending happens in `after()`, once the response is sent; it is attempted exactly once (clarification Q1).
- A failure is logged (`order email failed`, ids, order number and type only) and changes nothing else (FR-020).

## Testing contract

- **File transport:** writes `{ to, subject, html, text, type, locale, links, meta }` where `meta` is `{ orderNumber, status }` for order emails and absent for auth emails. `links` holds only the button URL (footer links are not listed), as for the auth emails.
- **Send failures:** the `send-fail.test` domain also makes order emails fail; the order or status change must still succeed.
- **Timing:** order emails appear after the response; e2e tests wait with `waitForEmail(to, type, { after, orderNumber, status })` (polls every 100 ms, up to 10 s) and assert absence with `expectNoEmail` / `countEmails` after a 2-second grace period.
