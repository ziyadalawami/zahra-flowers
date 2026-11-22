# Research: Order Email Notifications

**Feature**: [spec.md](./spec.md) | **Date**: 2026-11-22

Each section records a decision, why it was chosen, and what else was considered. Code comments cite these as `014 research Rn`.

## R1. When and where an order email is sent

**Decision**: Send from the three Server Actions that make the change, after the change is committed, inside `after()` from `next/server`:

- `placeOrderAction` (`src/app/[locale]/checkout/actions.ts`), only when `placeOrder` returns `ok: true` and `repeated` is not true. A repeated "Place order" (same `checkoutKey`) returns the existing order with `repeated: true`, so it sends nothing (FR-001).
- `changeOrderStatusAction` (`src/app/[locale]/admin/orders/actions.ts`), only for `intent=confirm` that returns `success`, and only when `notifyCustomer` is set (R12).
- `cancelOrderAction` (`src/app/[locale]/orders/[orderNumber]/actions.ts`), only when the result is `cancelled` (not `alreadyCancelled` or `notCancellable`).

The callback gets plain values captured at change time (`orderId`, the new status, the old status, the actor, the change time). It then reads the order, its items and the customer's email (R10), builds the email, and calls `sendEmail`. It catches every error and logs it (R13). It never rethrows.

**Rationale**:

- `after()` runs once the response has been sent, so placing an order or changing a status waits for no email at all (FR-021, SC-004). It still runs when the action ends in `redirect()`, which all three do or may do (Next 16 docs, `after.md`: "executed even if the response didn't complete successfully … when `redirect` is called"). On Vercel it is backed by `waitUntil`, and the Resend call already has a 10-second timeout (`send-email.ts`).
- Sending after the commit means a refused or rolled-back change can never send an email (FR-004, FR-005), and a failed send can never undo the change (FR-020).
- The three actions are the only places these changes happen (008/013: every status write goes through `applyStatusChange`, called only by the admin store and the customer cancel).

**Alternatives considered**:

- *Send inside the transaction*: holds row locks for the whole Resend call and could roll back an order when the email service is slow. Rejected.
- *Await the send before redirecting*: simplest, but adds the Resend round trip (often 200–800 ms, up to the 10 s timeout) to every order and status change, failing SC-004.
- *Outbox table plus a scheduled sender*: rejected by clarification Q1 (one try, no retry or queue).

## R2. Recording the order's language

**Decision**: Add `orders.locale` (`text`, nullable, CHECK `orders_locale_valid`: `locale IN ('en','ar')`). `placeOrder` already receives the action's `locale` (the hidden form field of the review page) and now writes it to the new order. It never changes afterwards (FR-008, clarification Q3). Existing orders keep `NULL`.

The email language is picked by a pure function `orderEmailLocale(orderLocale, userLocale)`: the order's locale, then the user's sign-up locale (`users.locale`), then `en` (FR-009).

**Rationale**: The review page's locale is exactly "the language of the page the order is placed from". A nullable column with a CHECK states "older orders have none" truthfully, instead of backfilling a guess. A text column with a CHECK matches `users.locale` (a plain string) and avoids a new Postgres enum for two values.

**Alternatives considered**: backfilling older orders from `users.locale` (hides the difference, and the fallback gives the same result anyway); a `Locale` enum (more migration ceremony for no gain); reading the `NEXT_LOCALE` cookie (that's the remembered choice, not the page's language, and is missing for many customers).

## R3. Order of status emails

**Decision**: Each change schedules its own `after()` callback, in its own request. Status changes on one order are serialized by the guarded `updateMany` (013 research R4), so their callbacks start in the order the changes were made. Each status email also states the time the change was made (store time zone), and its subject names the status, so a customer can always tell which is the latest even in the rare case where two emails sent seconds apart arrive in the wrong order.

**Rationale**: FR-007 requires one email per change without merging, scheduled in order, each stating its status and change time. Strict delivery order can't be guaranteed by any sender (mail providers deliver independently), and a queue was ruled out (clarification Q1).

**Alternatives considered**: a per-order send lock or sequence number (needs storage and a retry path to be meaningful; rejected with the queue).

## R4. One shared branded layout

**Decision**: Replace the body of `renderEmail` in `src/lib/email/render.ts` with a block-based layout, `renderEmailLayout`, used by all five email types. It takes:

- `locale`, `subject`, `preheader` (the hidden preview line),
- `heading` (the large title under the logo),
- `blocks`: an ordered list of `paragraph`, `details` (label/value rows), `items` (order lines), `totals` and `note` (a tinted box, used for the gift message and cash-on-delivery),
- an optional `button` (label and absolute URL; the URL is also written out underneath, as today),
- `reason`: the footer's "why you received this" line.

It returns `{ subject, html, text, links }` as today. The HTML is table-based (`role="presentation"`), one column, at most 600 px wide and fluid below that, with inline styles only, `lang` and `dir` on `<html>` and on the outer tables, and `text-align: start`/`end` instead of left/right. The plain text is built from the same blocks (FR-015).

The existing auth builders (`verification.ts`, `password-reset.ts`, `password-changed.ts`) keep their message keys and text, and move onto the new layout: the greeting and intro become paragraphs, the expiry and "ignore" lines stay after the button, and the sign-off stays. Their footer `reason` is the existing `emails.common.footer` text (FR-019).

**Rationale**: One layout guarantees every email looks alike (FR-012), and the blocks cover everything the order emails need without a template engine. Tables and inline styles are the only layout that Outlook for Windows and Gmail both render reliably.

**Alternatives considered**: React Email / MJML (new runtime dependencies for five templates, and the constitution asks to justify each one; the current string renderer is already tested and escaped); rendering React Server Components to static markup (pulls `next-intl/server` request context into a background callback).

## R5. Colors, type and the botanical touch

**Decision**:

- **Colors** come from `COLOR_TOKENS` in `src/lib/design-tokens.ts`, picked by name in `src/lib/email/email-theme.ts` (`background` for the page, `card` for the content panel, `secondary` for the header band, `foreground`/`muted-foreground` for text, `primary` for the button and links, `leaf` for the thin divider under the header, `border` for rules, `accent` for the note box). No hex value is typed into email code, so a theme change reaches the emails and `theme-contrast.test.ts` already covers the pairs used.
- **Type**: no web fonts. Latin headings use a serif stack close to Cormorant (`'Cormorant Garamond', Georgia, 'Times New Roman', serif`), Latin body a sans stack close to Mulish (`Mulish, 'Segoe UI', Helvetica, Arial, sans-serif`), Arabic text `Tajawal, Tahoma, 'Geeza Pro', 'Noto Sans Arabic', Arial, sans-serif` and Arabic headings `Amiri, 'Times New Roman', serif`. The named fonts are used when installed; Gmail and Outlook ignore web fonts anyway. Arabic never gets `letter-spacing`.
- **Botanical touch**: the header is the site's stacked logo rebuilt for email (R6): the sprig mark image over the live-text wordmark, on the blush `secondary` band with a fine `leaf`-colored rule beneath. No other images.
- **Button**: rectangular (2 px radius, like `rounded-sm`), `primary` background, white text; a bulletproof table-cell button so Outlook shows it, at least 44 px tall.

**Rationale**: Matches the site's palette and logo while staying readable in every client (spec Assumptions: "matching the site means the logo, colors, layout and feel, not identical type in every app"). Loading Google Fonts from an email would send each reader's IP to a third party for little visual gain.

**Alternatives considered**: botanical corner illustrations as extra images (more images to block, more weight; the logo already carries the sprig); CSS background images (unsupported in Outlook).

## R6. The logo: mark image plus live-text wordmark

**Decision**: Rebuild the site's stacked `SiteLogo` in the email header from two parts, like the site does:

1. **The mark as an image**: one committed PNG, `public/email/logo-mark.png`, the `SprigMark` from `src/components/brand/botanical-marks.tsx` in the `primary` color, drawn at 2x (about 224 px wide, shown at 112 px) on an opaque background in the header band's `secondary` color. It has no text, so one file serves both languages. It is produced by a dev script, `scripts/render-email-logo.ts` (`npm run email:logo`), which renders the SVG mark with `react-dom/server` and screenshots it with Playwright's Chromium (already a dev dependency). Re-run it only when the mark changes. The `<img>` has `width`/`height` and `alt=""` (decorative), because the store name is right below it as text.
2. **The wordmark as text**: `common.logoWord` over `common.logoSub` from the message files ("ZAHRA / FLOWERS", "زهرة / للزهور"), centred, in the heading stack (R5) with the site's tracked capitals for Latin (`letter-spacing` on `en` only, never on `ar`), `foreground` and `primary` colors as on the site.

Emails reference `{BASE_URL}/email/logo-mark.png` (the site origin, as for links, where `BASE_URL` is `BETTER_AUTH_URL`). The proxy matcher skips paths with a dot, so the file is served as a plain static asset.

**Rationale**: Gmail, Outlook and most webmail don't show SVG, so the mark has to be a raster image. Keeping the name as live text means it always shows, even when images are blocked, without relying on each app showing alt text (Outlook for Windows often shows an empty placeholder instead) (FR-013). It is also translated text rather than words baked into an image (constitution I), and it means only one image is needed. The wordmark's font falls back where Cinzel isn't available (spec Assumptions). An opaque background keeps the mark visible when a dark-mode app inverts the page.

**Alternatives considered**: the whole logo, wordmark included, as one PNG per language (the name disappears when images are blocked, and alt-text display varies by app); the name as both image and text (shows it twice); CID-embedded attachments (the `file` and `log` transports would need attachment handling, and some apps list them as attachments); `data:` URIs (blocked by Gmail); generating the PNG at runtime with `sharp` (it would run on every send for an image that never changes).

## R7. Dark mode and small screens

**Decision**: `<meta name="color-scheme" content="light">` and `<meta name="supported-color-schemes" content="light">`, plus `color-scheme: light` on the root. Every table cell that holds text sets both its background and its text color, and the text/background pairs used are the theme's AA pairs. The logo sits on its own opaque background (R6). A `<style>` block holds only a `@media (max-width: 620px)` rule that removes the outer padding; everything else works without it (Gmail apps drop some `<style>` rules), because the container is `width: 100%` with `max-width: 600px`. Long words, URLs, names and addresses use `word-break: break-word` / `overflow-wrap: anywhere` (spec Edge Cases).

**Rationale**: Clients that respect `color-scheme: light` keep the design. Clients that force inversion (the Gmail and Outlook apps) invert the backgrounds and text together, so explicitly paired colors stay readable (FR-014, SC-005).

**Alternatives considered**: a full dark palette under `prefers-color-scheme: dark` (only Apple Mail honors it fully, and it doubles the visual testing).

## R8. Mixed directions inside text

**Decision**: Values whose direction differs from the surrounding text are wrapped: in HTML, `<bdi>` plus `dir="ltr"` on the order number, phone numbers, prices and URLs; in plain text and subjects, Unicode isolates (U+2068 … U+2069) around the order number and the customer's name. Customer-typed text (names, address, gift message) is escaped by `escapeHtml` and wrapped in `<bdi>` so its own script decides its direction.

**Rationale**: Covers the spec's mixed-scripts edge case. Without isolation, a Western-digit order number at the end of an Arabic sentence can move to the wrong side.

## R9. Formatting money, dates and slots

**Decision**: The email builders get a formatter from `createFormatter({ locale, timeZone })`, with the store time zone passed in by the caller, (next-intl, as `password-changed.ts` already does) and reuse the site's helpers:

- `formatStorePrice` moves from `src/components/catalog/price.tsx` to `src/lib/money.ts` (pure; `Price` imports it from there). It formats with the order's own `currency` (007 research R9).
- `formatCalendarDate`, `formatSlotRange`, `formatPlacedDate` and `formatStatusTime` from `src/lib/checkout/format.ts`, with the store time zone passed in.
- Slot names and the time range use the existing `delivery.*` and `orders.*` message keys where the order page has them, so the email reads exactly like the order page (FR-003).

**Rationale**: One formatter path means the email and the order page can't disagree. Moving `formatStorePrice` out of a component file keeps the email builders pure (unit-testable without `env`).

## R10. Reading the order for an email

**Decision**: `src/lib/checkout/order-email-store.ts` (server-only) has `readOrderForEmail(orderId)`: one Prisma read of the order (number, locale, currency, amounts, recipient, address, date, slot and slot times, gift message, placed time), its items by `position`, and the user's `email`, `name` and `locale`. A pure `buildOrderEmailView(row, locale)` in `src/lib/checkout/order-email-view.ts` turns it into the view the templates take, choosing `nameEn`/`nameAr` from the copied order item names (never the catalog; spec edge case), and leaving the slot out for orders without one.

The email goes to the account's `email` (FR-022). It is read at send time, which is also the only email the account has (email changes are out of scope).

**Rationale**: Keeps the actions short, keeps the templates pure, and reads only copied order data. A deleted product leaves the order item's copied names (`productId` null), so the email still shows them.

## R11. Status email wording

**Decision**: A pure `statusEmailKind({ from, to, actor })` in `src/lib/checkout/order-status.ts` returns one of `preparing`, `outForDelivery`, `delivered`, `cancelledByCustomer`, `cancelledByStore`, `reopened`, `backToPending`:

- `to = CANCELLED`: `cancelledByCustomer` when `actor = CUSTOMER`, otherwise `cancelledByStore`.
- `from = CANCELLED` (any other `to`): `reopened`. The email says the order is active again and gives the new status's name.
- `to = PENDING` (from Preparing, Out for delivery or Delivered): `backToPending`. A neutral "your order's status was updated: it is now Pending" that never suggests a cancellation.
- otherwise, the kind named by `to`.

Each kind has its own subject, heading and paragraph under `emails.orderStatus.*`, plus shared parts: the order number, the new status, the change time, a short delivery summary (date, slot, recipient), and the "View your order" button. Cancellation emails say nothing is owed (cash on delivery); `cancelledByStore` adds a contact page link and never names staff (FR-006). There is no item table in status emails; the button leads to the full order.

**Rationale**: Every possible move between the five statuses maps to exactly one wording, and the mapping is unit-testable over all 20 ordered pairs × 2 actors.

## R12. "Notify the customer by email"

**Decision**: The admin status form's confirmation step (`order-status-form.tsx`, shown after `intent=review`) adds a native checkbox `notifyCustomer` (`value="1"`, `defaultChecked`), labelled in both languages, with a short hint ("Untick to change the status without emailing the customer, for example when correcting a mistake."). `orderStatusInputSchema` gains `notifyCustomer: z.literal("1").optional()`, read only for `intent=confirm`: present means notify, absent means don't. The success notice says whether the customer was emailed. Customer cancellations have no such field and always notify (FR-005a).

**Rationale**: A native checkbox works without JavaScript, and an unticked box is simply absent from the post, so the server needs no hidden companion field. The confirmation step is rendered by the server after `review`, so the box always starts ticked for each change and never carries over to the next one.

**Alternatives considered**: putting the box on the first step (staff would set it before seeing the confirmation, and it would have to survive the review round trip).

## R13. Logging

**Decision**: `logOrderEmailEvent(event, fields)` in `src/lib/checkout/log.ts`, with events `order email sent`, `order email failed` and `order email skipped` (the staff unticked the box), and fields limited to `orderId`, `orderNumber`, `type` (`orderConfirmation` | `orderStatus`), `status` and `reason` (the error class and message, never the address). The `log` transport already prints whole emails in development only (`env.ts` forbids it in production).

**Rationale**: FR-020 and FR-023, and the same rule as every existing log module (ids only).

## R14. Testing

**Decision**:

- **Unit** (`tests/unit/`):
  - `email-layout.test.ts`: both locales; `lang`/`dir`; no `left`/`right` in styles; escaping of every customer field; the logo mark image (`{base}/email/logo-mark.png`, `alt=""`) and the store name as header text; the button URL also in text; plain text contains every block.
  - `order-email-templates.test.ts`: confirmation and each status kind in both locales: the subject has the order number; prices equal `formatStorePrice` output; "Free delivery" for a 0 fee; no gift section without a message; no slot line for older orders; store-cancel has the contact link and no staff name.
  - `order-status.test.ts` (extended): `statusEmailKind` over all pairs and actors.
  - `order-email-locale.test.ts`: the fallback chain.
  - `email-templates.test.ts` (existing): unchanged text assertions still pass; new layout checks added.
- **E2E** (`tests/e2e/order-emails.spec.ts`): place an order in English and in Arabic and read the confirmation from `.outbox/`; press "Place order" twice and find one email; staff move an order to Preparing and Out for delivery (two emails), then untick the box for a change (none); the customer cancels (one email, "you cancelled"). It changes no shared settings, so it runs in the normal parallel project.
- **Outbox helper**: `OutboxEmail.type` gains the two new types and an optional `meta` (`{ orderNumber, status }`, written by the `file` transport only). Because sending now happens after the response, the helper gains `waitForEmail({ to, type, … }, timeout)`, which polls `.outbox/` (100 ms steps, 10 s), and a `countEmails` used to assert "none sent" after a short grace period.

**Rationale**: Covers FR-001 to FR-025 and SC-001 to SC-003, SC-006 and SC-007. Rendering in real email apps (SC-005) is a manual check listed in `quickstart.md`.

## R15. What the outbox records

**Decision**: `OutgoingEmail` gains `meta?: { orderNumber?: string; status?: string }`. The `file` transport writes it into the JSON; `resend` ignores it. `EmailType` becomes `"verification" | "passwordReset" | "passwordChanged" | "orderConfirmation" | "orderStatus"` (FR-025).

**Rationale**: Lets e2e tests match an email to an order and status without parsing HTML, while keeping the production payload unchanged.
