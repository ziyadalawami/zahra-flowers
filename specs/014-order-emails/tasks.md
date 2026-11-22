---

description: "Task list for Order Email Notifications"
---

# Tasks: Order Email Notifications

**Input**: Design documents from `specs/014-order-emails/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/emails.md](./contracts/emails.md), [contracts/admin-status-notify.md](./contracts/admin-status-notify.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Constitution IV requires tests for order logic, and research R14 defines the unit and e2e coverage.

**Organization**: Tasks are grouped by user story. US1 and US2 (P1) are the order emails; US3 (P2) adds the logo and branding polish to the shared layout; US4 (P2) moves the auth emails onto it.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US4)

## Conventions for every task

- All user-facing text goes in **both** `messages/en.json` and `messages/ar.json` (`messages-parity.test.ts`).
- No `left`/`right` anywhere, in Tailwind classes or in email inline styles: use `start`/`end`.
- Logs carry ids, order numbers, email types and statuses only, never addresses, names, phones or gift messages.
- Cite spec ids in comments (`014 FR-005`, `014 research R1`).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Schema, transport typing and shared helpers that every story touches.

- [X] T001 Add `locale String?` to `model Order` in `prisma/schema.prisma` (doc comment: "Language of the review page the order was placed from: `en` | `ar`. Written once by placeOrder, never updated (014 FR-008). NULL for orders before 014."), run `npx prisma migrate dev --create-only --name order_locale`, and add by hand to `prisma/migrations/<timestamp>_order_locale/migration.sql`: `ALTER TABLE "orders" ADD CONSTRAINT "orders_locale_valid" CHECK ("locale" IS NULL OR "locale" IN ('en', 'ar'));`. No backfill. Then run `npm run db:migrate`.
- [X] T002 [P] In `src/lib/email/render.ts` widen `EmailType` to `"verification" | "passwordReset" | "passwordChanged" | "orderConfirmation" | "orderStatus"`; in `src/lib/email/send-email.ts` add `meta?: { orderNumber?: string; status?: string }` to `OutgoingEmail`, write it into the JSON in `writeToOutbox` (omit it when undefined), and ignore it in `sendWithResend` and the `log` transport (research R15).
- [X] T003 [P] Move `formatStorePrice` from `src/components/catalog/price.tsx` to `src/lib/money.ts` as a pure function typed against next-intl's formatter `number` method (so both `getFormatter()` and `createFormatter()` results work); update `price.tsx` and every other importer (`grep -rn formatStorePrice src`) to import it from `@/lib/money` (research R9).
- [X] T004 [P] Extend `tests/e2e/helpers/outbox.ts`: `OutboxEmail.type` gains `"orderConfirmation" | "orderStatus"`, add optional `meta?: { orderNumber?: string; status?: string }`; add `waitForEmail(filter: { to: string; type: OutboxEmail["type"]; orderNumber?: string; status?: string; after?: number }, timeoutMs = 10_000)` polling `.outbox/` every 100 ms and throwing with a clear message on timeout; add `countEmails(filter)` returning the number of matching emails (contracts/emails.md "Testing contract").

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The shared layout (unbranded structure), the order email view and reader, the order language, and logging. Required by US1 and US2.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T005 Create `src/lib/email/email-theme.ts` (pure): `EMAIL_COLORS` picked **by name** from `COLOR_TOKENS` in `src/lib/design-tokens.ts` (`background`, `card`, `secondary`, `foreground`, `muted-foreground`, `primary`, `primary-foreground`, `leaf`, `border`, `accent`, `accent-foreground`), throwing at import if a name is missing, and no hex literals of its own; `EMAIL_FONTS` with the four stacks from research R5 (Latin heading/body, Arabic heading/body), chosen by locale; `emailLogoUrl(baseUrl)` → `{base}/email/logo-mark.png`.
- [X] T006 Add `renderEmailLayout` to `src/lib/email/render.ts`, **beside** the existing `renderEmail` (auth templates keep using `renderEmail` until US4). Input: `{ locale, subject, preheader, heading, blocks, button?, reason, baseUrl }`, where `blocks` is a union of `paragraph` | `details` (label/value rows) | `items` (`{ name, quantity, unitPrice, linePrice }` already formatted) | `totals` (rows, last one bold) | `note` (title + text). Output `RenderedEmail` (`subject`, `html`, `text`, `links` with the button URL first, then the footer links). HTML per contracts/emails.md "Common layout": doctype, `<html lang dir>`, hidden preheader, `role="presentation"` tables, `width:100%` and `max-width:600px`, inline styles from `email-theme.ts`, `text-align:start`/`end` only, `overflow-wrap:anywhere` on value cells, a bulletproof table button (min 44 px tall, 2 px radius) with the URL repeated after `emails.common.linkFallback` (`dir="ltr"`), the sign-off, and a footer with the store name, `emails.common.visitStore` → `{base}/{locale}`, `emails.common.contactUs` → `{base}/{locale}/contact`, and the `reason` line. The header shows the store name as text for now (US3 adds the logo). Escape every value with `escapeHtml`; wrap customer-typed values, order numbers, phones, prices and URLs in `<bdi>` (`dir="ltr"` for Western values) and use U+2068/U+2069 isolates in the plain text (research R8). Plain text is built from the same blocks (FR-015). Never set `letter-spacing` for `ar`.
- [X] T007 [P] Add `emails.common.visitStore` ("Visit Zahra Flowers" / "زوروا زهرة للزهور") and `emails.common.contactUs` ("Contact us" / "تواصلوا معنا") to `messages/en.json` and `messages/ar.json`.
- [X] T008 Write `tests/unit/email-layout.test.ts` for `renderEmailLayout` in both locales: `lang`/`dir` on `<html>`; the subject is the `<title>`; every block type renders in HTML and in text; `<script>` in a paragraph, a detail value, an item name and a note becomes `&lt;script&gt;`; the button URL is `links[0]` and appears in the text; the footer links are absolute and start with `/{locale}`; the HTML contains no `left` or `right` in `style` attributes (regex on `text-align:\s*(left|right)`, `margin-left`, `padding-right`, etc.); Arabic output has no `letter-spacing`.
- [X] T009 [P] Add `logOrderEmailEvent(event: "order email sent" | "order email failed" | "order email skipped", fields: { orderId: string; orderNumber: string; type: "orderConfirmation" | "orderStatus"; status?: string; reason?: string })` to `src/lib/checkout/log.ts`, same JSON line format as `logCheckoutEvent` (research R13).
- [X] T010 Create `src/lib/checkout/order-email-view.ts` (pure): `orderEmailLocale(orderLocale: string | null, userLocale: string | null): AppLocale` (order locale, then user locale, then `en`; data-model.md table); type `OrderEmailView` with exactly the fields in data-model.md "Order email view"; `buildOrderEmailView(row, { baseUrl })` choosing `nameEn`/`nameAr` from the **copied order item names** by the chosen locale, items in `position` order with `lineMinor = unitPriceMinor * quantity` (integers), `slot` null when `deliverySlot` is null, `orderUrl` = `{base}/{locale}/orders/{orderNumber}`; amounts are the stored `subtotalMinor`/`deliveryFeeMinor`/`totalMinor`, never recomputed (constitution VIII).
- [X] T011 Create `src/lib/checkout/order-email-store.ts` (`import "server-only"`): `readOrderForEmail(orderId)` doing one Prisma `findUnique` selecting the order fields listed in data-model.md, `items` ordered by `position` (`nameEn`, `nameAr`, `unitPriceMinor`, `quantity`, `position`), and `user { email, name, locale }`; returns the row type `buildOrderEmailView` takes, or `null` (research R10).
- [X] T012 [P] Write `tests/unit/order-email-view.test.ts`: `orderEmailLocale` for every row of the data-model.md table (including `NULL` + invalid user locale → `en`); `buildOrderEmailView` picks Arabic copied names for `ar`, keeps item order by `position`, computes line totals as integers, leaves `slot` null for a pre-012 order, and builds the order URL with the locale.
- [X] T013 In `placeOrder` (`src/lib/checkout/order-store.ts`), write `locale` (the action's `locale` input, already passed) into the new `orders` row; a repeated `checkoutKey` returns the existing order without touching it (014 FR-008, research R2).

**Checkpoint**: Layout, view, reader and order language ready. US1 and US2 can start in parallel.

---

## Phase 3: User Story 1 - Customers get an order confirmation (Priority: P1) 🎯 MVP

**Goal**: One confirmation email per new order, in the order's language, with the full summary and a link to the order page.

**Independent Test**: Place an order on `/en` and another on `/ar`; each produces exactly one `orderConfirmation` in `.outbox/` in the right language, with details matching the order page; a double "Place order" and a refused order send nothing extra.

### Tests for User Story 1

- [X] T014 [P] [US1] Add confirmation cases to `tests/unit/order-email-templates.test.ts` (create the file), using a fixed `OrderEmailView` and `timeZone: "Asia/Riyadh"`, in both locales: the subject contains the formatted order number (`XXXX-XXXX`); every price equals `formatStorePrice(createFormatter({ locale }), …, currency)`; a fee of 0 shows the `orders` free-delivery wording; no gift note when `giftMessage` is null and the escaped message when set; no slot line when `slot` is null; the payment note uses the buyer or recipient wording by `recipient.isBuyer`; `links[0]` is the order URL; `dir="rtl"` for `ar`.

### Implementation for User Story 1

- [X] T015 [P] [US1] Add `emails.orderConfirmation.*` to `messages/en.json` and `messages/ar.json`: `subject` ("Order {orderNumber} confirmed"), `preheader` (delivery date and total), `heading` ("Thank you for your order"), `intro` (order number and placed date), `deliveryTitle`, `recipientLabel`, `phoneLabel`, `addressLabel`, `dateLabel`, `slotLabel`, `itemsTitle`, `subtotalLabel`, `deliveryFeeLabel`, `totalLabel`, `paymentTitle`, `paymentBuyer` / `paymentRecipient` ("Pay {total} in cash on delivery" and the recipient form), `giftTitle`, `viewOrder`, `reason` ("You're receiving this because you placed order {orderNumber} at {storeName}."). Reuse existing `orders.*`/`delivery.*` keys for slot names, the time range and "Free delivery" instead of duplicating them where the order page has them (research R9). Respect constitution VII content rules.
- [X] T016 [US1] Create `src/lib/email/templates/order-confirmation.ts` (pure): `buildOrderConfirmationEmail(view: OrderEmailView, { timeZone, baseUrl })` → `RenderedEmail` via `renderEmailLayout`, with blocks in the order of contracts/emails.md `orderConfirmation`; format with `createFormatter({ locale: view.locale, timeZone })`, `formatStorePrice`, `formatCalendarDate`, `formatSlotRange`, `formatPlacedDate` from `src/lib/checkout/format.ts`; show the order number with the same `XXXX-XXXX` formatter the order page uses.
- [X] T017 [US1] Create `src/lib/checkout/order-email.ts` (`import "server-only"`) with `sendOrderConfirmationEmail(orderId: string): Promise<void>`: `readOrderForEmail` → `orderEmailLocale` → `buildOrderEmailView` → `buildOrderConfirmationEmail` (`env.STORE_TIME_ZONE`, `env.BETTER_AUTH_URL`) → `sendEmail({ ..., to: user.email, type: "orderConfirmation", locale, meta: { orderNumber } })`; logs `order email sent` or `order email failed` (error name and message only) and **never throws** (014 FR-020, research R1).
- [X] T018 [US1] In `placeOrderAction` (`src/app/[locale]/checkout/actions.ts`), when `result.ok && !result.repeated`, call `after(() => sendOrderConfirmationEmail(result.orderId))` (import `after` from `next/server`) before the existing redirect; nothing is scheduled for refusals or repeats (014 FR-001, FR-004).
- [ ] T019 [US1] Create `tests/e2e/order-emails.spec.ts` with US1 tests (fresh accounts and `X-Forwarded-For` per test, like the other checkout specs): placing an order on `/en` → `waitForEmail({ type: "orderConfirmation", orderNumber })` has an English subject with the order number, `links[0]` opens `/en/orders/{n}`, and the HTML contains the item name, total and gift message; the same on `/ar` gives `locale: "ar"` and `dir="rtl"`; submitting "Place order" twice (two tabs on the same review page) gives `countEmails(...) === 1` after a 2 s grace period; a customer at `@send-fail.test` (create the user verified through the existing `tests/e2e/helpers/users.ts` helper) still lands on the order page with `?placed=1` (SC-006); for that customer, measure the time from clicking "Place order" to the order page URL and assert it is under 3 s, like a normal customer's, proving the failing email isn't awaited (SC-004; the precise 0.5 s comparison is quickstart scenario 12).

**Checkpoint**: US1 complete. Confirmation emails work end to end (with the unbranded header).

---

## Phase 4: User Story 2 - Customers hear about every status change (Priority: P1)

**Goal**: One email per saved status change, worded per status and actor, in the order's language; staff can untick "Notify the customer by email".

**Independent Test**: As staff move an order to Preparing and Out for delivery (two emails), change it again with the box unticked (none); as the customer cancel a Pending order (one "you cancelled" email); cancel and restore as staff ("cancelled by the store", then "active again"); move an order from Preparing back to Pending (a neutral "status updated" email).

### Tests for User Story 2

- [X] T020 [P] [US2] In `tests/unit/order-status.test.ts`, add `statusEmailKind` tests over all 20 ordered `(from, to)` pairs of `ORDER_STATUSES` (from ≠ to) × both actors, asserting the data-model.md "Status email kind" table (checked in its order: cancelled-by-customer, cancelled-by-store, reopened (from Cancelled), backToPending (to Pending), preparing, outForDelivery, delivered); in particular Preparing → Pending, Out for delivery → Pending and Delivered → Pending are `backToPending`, and Cancelled → Pending is `reopened`.
- [X] T021 [P] [US2] Add status cases to `tests/unit/order-email-templates.test.ts`, both locales, each kind: the subject contains the order number; the body contains the new status name and the change time formatted by `formatStatusTime` in the given time zone; `cancelledByStore` contains the contact URL `{base}/{locale}/contact` and the words for "store", `cancelledByCustomer` does not contain the contact link; `reopened` names the new status; `backToPending` says the order is now Pending and contains none of the cancellation or "active again" wording; no staff name or email appears in any output; no item table in status emails.

### Implementation for User Story 2

- [X] T022 [P] [US2] Add `statusEmailKind({ from, to, actor }: { from: OrderStatusValue; to: OrderStatusValue; actor: "STAFF" | "CUSTOMER" }): StatusEmailKind` and the `StatusEmailKind` type (`"preparing" | "outForDelivery" | "delivered" | "cancelledByCustomer" | "cancelledByStore" | "reopened" | "backToPending"`) to `src/lib/checkout/order-status.ts` (pure; research R11).
- [X] T023 [P] [US2] Add `emails.orderStatus.*` to `messages/en.json` and `messages/ar.json`: for each kind `subject`, `preheader`, `heading`, `body` (wording from contracts/emails.md `orderStatus` table; `cancelledByCustomer` and `cancelledByStore` say nothing is owed; `cancelledByStore` has a contact sentence; `reopened` takes `{status}`; `backToPending` is a neutral "Update on your order {orderNumber}" saying it is now Pending, with no cancellation wording), plus shared `orderLabel`, `statusLabel`, `changedAtLabel`, `deliveryLabel`, `recipientLabel`, `viewOrder`, `reason` ("You're receiving this because of an update to your order {orderNumber} at {storeName}."). Status names come from the existing `orders.status.*` keys.
- [X] T024 [US2] Create `src/lib/email/templates/order-status.ts` (pure; every status email states its new status in the subject and its change time in the body, 014 FR-007): `buildOrderStatusEmail(view: OrderEmailView, change: { kind: StatusEmailKind; to: OrderStatusValue; changedAt: Date }, { timeZone, baseUrl })` → `RenderedEmail` via `renderEmailLayout`: greeting, the kind's body paragraph, a `details` block (order number, new status, change time with `formatStatusTime`, delivery date and slot when known, recipient for `outForDelivery`/`delivered`), the contact link paragraph for `cancelledByStore`, button `viewOrder` → `view.orderUrl`, reason line. No items block, never a staff name.
- [X] T025 [US2] Add `sendOrderStatusEmail({ orderId, from, to, actor, changedAt })` to `src/lib/checkout/order-email.ts`: same read/locale/view path as T017, `statusEmailKind`, `buildOrderStatusEmail`, `sendEmail({ type: "orderStatus", meta: { orderNumber, status: to } })`, logs sent/failed with `status`, never throws.
- [X] T026 [P] [US2] Add `notifyCustomer: z.literal("1").optional()` to `orderStatusInputSchema` in `src/lib/admin/order-status-rules.ts`; any other value fails validation (contracts/admin-status-notify.md).
- [X] T027 [US2] Add `admin.orders.notifyCustomer` ("Notify the customer by email"), `admin.orders.notifyCustomerHint` ("Untick to change the status without emailing the customer, for example when correcting a mistake."), `admin.orders.statusChangedEmailed` ("Status changed. The customer was emailed.") and `admin.orders.statusChangedNotEmailed` ("Status changed. No email was sent.") to `messages/en.json` and `messages/ar.json` (check the existing success key's location and replace its use).
- [X] T028 [US2] In `src/components/admin/order-status-form.tsx`, on the confirmation step only (after `review` returns `confirm`), add a native `<input type="checkbox" name="notifyCustomer" value="1" defaultChecked>` with a `Label` and the hint linked by `aria-describedby`, styled with theme tokens (`accent-primary`, `size-4`, logical spacing), inside the confirm form so it posts with `intent=confirm`; show `statusChangedEmailed` or `statusChangedNotEmailed` on success from the new `data.emailed` flag. Works without JavaScript and with the existing `key={state.nonce}` remount.
- [X] T029 [US2] In `changeOrderStatusAction` (`src/app/[locale]/admin/orders/actions.ts`): add `emailed?: boolean` to `OrderStatusActionData`; on a `confirm` that returns `success`, if `input.notifyCustomer === "1"` call `after(() => sendOrderStatusEmail({ orderId: input.orderId, from: input.expectedStatus, to: input.newStatus, actor: "STAFF", changedAt }))` with `changedAt = new Date()` captured right after the change, and return `emailed: true`; otherwise log `order email skipped` (orderId, orderNumber, status) and return `emailed: false`. Stale, stockShort, deleted, invalid and error results schedule nothing (014 FR-005, FR-005a).
- [X] T030 [US2] In `cancelOrderAction` (`src/app/[locale]/orders/[orderNumber]/actions.ts`), when `cancelOrderByCustomer` returns `cancelled`, call `after(() => sendOrderStatusEmail({ orderId, from: "PENDING", to: "CANCELLED", actor: "CUSTOMER", changedAt }))` before the redirect (use the order id from the result; extend `CustomerCancelResult` in `src/lib/checkout/order-status-store.ts` to return `orderId` if it doesn't already). `alreadyCancelled` and `notCancellable` schedule nothing.
- [ ] T031 [US2] Add US2 tests to `tests/e2e/order-emails.spec.ts` (admin via the existing admin helper): Pending → Preparing with the box ticked gives one `orderStatus` email with `meta.status === "PREPARING"` in the order's language; an Arabic order changed while the admin browses `/en` still gets an Arabic email (clarification Q3); a change confirmed with the box unticked gives no new email after 2 s and the "No email was sent" notice; the customer cancelling a Pending order gives one email whose text has the "you cancelled" wording; staff cancel then restore gives a store-cancel email (with the contact link) then a "reopened" email; Preparing → Pending gives a `backToPending` email (`meta.status === "PENDING"`) without "active again" wording; a stale confirm (status changed in another tab) sends nothing; a status change on a `@send-fail.test` customer's order still shows the success notice (SC-006).

**Checkpoint**: US1 and US2 complete: all order emails are sent correctly.

---

## Phase 5: User Story 3 - Every email looks like Zahra Flowers (Priority: P2)

**Goal**: The shared layout gets the Zahra logo, the blush header band and leaf rule, dark-mode and small-screen safety.

**Independent Test**: Open each email type in both languages in Gmail, Apple Mail and Outlook, on a phone and a desktop, with images on and off and in dark mode (quickstart "Email app check").

### Implementation for User Story 3

- [X] T032 [P] [US3] Create `scripts/render-email-logo.ts` and the npm script `"email:logo": "tsx scripts/render-email-logo.ts"` (use whatever runner `admin:grant` uses in `package.json`): render only the flower mark (`SprigMark` from `src/components/brand/botanical-marks.tsx`, no text) to HTML with `react-dom/server`, colored with the `primary` token on an opaque `secondary` background, and screenshot it with Playwright Chromium at `deviceScaleFactor: 2` to `public/email/logo-mark.png` (about 224 px wide, shown at 112 px) (research R6). If the `@/` alias doesn't resolve under `tsx`, import the component by relative path. Dev only: nothing in `src/` imports it.
- [X] T033 [US3] Run `npm run email:logo`, check the PNG by eye against the footer's stacked logo on `/en`, and commit it as `public/email/logo-mark.png`. Add it to `src/assets/images/CREDITS.md` as original store artwork.
- [X] T034 [US3] Brand the header in `renderEmailLayout` (`src/lib/email/render.ts`): a `secondary` band holding the site's stacked logo rebuilt for email (contracts/emails.md "Header"): `<img src="{emailLogoUrl}" width="112" height="{112 × png aspect}" alt="">` centred, and beneath it the wordmark as live text replacing T006's plain store name: `common.logoWord` (heading stack, about 28 px, `foreground`, `letter-spacing: 0.3em` for `en` only) over `common.logoSub` (body stack, small, `primary`, `letter-spacing: 0.55em` for `en` only), never letter-spaced for `ar`; a 1 px `leaf` rule under the band; `<meta name="color-scheme" content="light">`, `<meta name="supported-color-schemes" content="light">`, `color-scheme: light` on the root, background **and** text color set on every text cell, and one `<style>` block holding only `@media (max-width: 620px)` padding tweaks (the layout must still work if it's stripped) (research R5–R7). The logo URL is not added to `links`.
- [X] T035 [US3] Extend `tests/unit/email-layout.test.ts`: the logo `<img>` points to `{base}/email/logo-mark.png` with `alt=""` and explicit `width`/`height`; the header contains `common.logoWord` and `common.logoSub` as text in each locale (so the name shows with images blocked, FR-013), with `letter-spacing` only in `en`; both color-scheme metas are present; every `<td>` with text has `background-color` and `color`; the store name also appears in the footer; colors used in the HTML are all values of `EMAIL_COLORS`.
- [ ] T036 [P] [US3] Add a test to `tests/e2e/order-emails.spec.ts` that `GET /email/logo-mark.png` returns 200 with `content-type: image/png` (the proxy matcher skips dotted paths, research R6).

**Checkpoint**: Order emails are fully branded.

---

## Phase 6: User Story 4 - Account emails move to the new design (Priority: P2)

**Goal**: Verification, password reset and "password changed" use `renderEmailLayout`, with unchanged wording, links and timing.

**Independent Test**: Sign up, reset a password and change a password in both languages; the existing auth e2e specs pass and the emails show the branded design.

### Implementation for User Story 4

- [X] T037 [US4] Move `src/lib/email/templates/verification.ts`, `password-reset.ts` and `password-changed.ts` onto `renderEmailLayout` (contracts/emails.md "Auth emails"): heading = the existing `subject` key, blocks = greeting + existing intro paragraphs, button unchanged, the expiry/ignore notes as paragraphs after the button, `reason` = `emails.common.footer` (unchanged text), `baseUrl` passed in by the callers in `src/lib/auth/auth.ts` and `src/app/[locale]/account/actions.ts` (`env.BETTER_AUTH_URL`). No message key text changes. Keep `links[0]` the action link (e2e follow it).
- [X] T038 [US4] Delete the old `renderEmail` and anything only it used from `src/lib/email/render.ts` once no caller remains (`grep -rn "renderEmail(" src`).
- [X] T039 [US4] Update `tests/unit/email-templates.test.ts`: keep every existing assertion (dir, non-empty subject, escaped name, `/{locale}/` link path, expiry text), and add that each auth email has the logo image, the footer links and the unchanged `emails.common.footer` reason.
- [ ] T040 [US4] Run the auth e2e specs (`npx playwright test tests/e2e/sign-up.spec.ts tests/e2e/password-reset.spec.ts tests/e2e/resend-verification.spec.ts tests/e2e/auth-i18n.spec.ts tests/e2e/account-password.spec.ts tests/e2e/login.spec.ts`) and fix any failure caused by the layout change, without changing their expected wording or timing (014 FR-019, SC-007).

**Checkpoint**: All five email types share the branded layout.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T041 [P] Add a note at the top of `specs/002-user-auth/contracts/emails.md`: "The common layout is now defined by specs/014-order-emails/contracts/emails.md; the per-email table and delivery behaviour below still apply."
- [X] T042 [P] Update `CLAUDE.md`: add the **Order emails** feature (`specs/014-order-emails/`) to the Project Overview list, and an architecture bullet: `orders.locale` and `orderEmailLocale`; sending in `after()` from the three actions (one try, never throws, `order-email.ts`); `renderEmailLayout`, `email-theme.ts` (colors from `design-tokens.ts`), the logo PNGs and `npm run email:logo`; the "Notify the customer by email" box; `waitForEmail`/`countEmails` in the outbox helper. Remove "Emails" from the 013 out-of-scope sentence if it reads as still missing. Add `email:logo` to Commands.
- [ ] T043 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; all must pass. Afterwards stop any server left on port 3000.
- [ ] T044 Walk through the quickstart.md manual scenarios 1–12 (12 is the SC-004 timing comparison against `main`) and the "Email app check" (Gmail web/app, Apple Mail, Outlook web/Windows; images off; dark mode; 320 px; Arabic), and fix layout issues found in `src/lib/email/render.ts` (SC-005).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none. T001 must finish before T011/T013 (Prisma client has `locale`).
- **Foundational (Phase 2)**: depends on Setup. T005 → T006 → T008; T010 → T012; T011 needs T001 and T010's row type.
- **US1 (Phase 3)** and **US2 (Phase 4)**: both depend only on Foundational; they can run in parallel. Both edit `tests/unit/order-email-templates.test.ts`, `messages/*.json`, `src/lib/checkout/order-email.ts` and `tests/e2e/order-emails.spec.ts`, so coordinate those files (US2's T025 extends the file T017 creates; if US2 goes first, it creates it).
- **US3 (Phase 5)**: depends on Foundational (T006). Independent of US1/US2, but only visible through an email type, so do it after at least US1.
- **US4 (Phase 6)**: depends on Foundational (T006); best after US3 so auth emails get the finished branding in one move.
- **Polish (Phase 7)**: after the stories you ship.

### Within Each Story

- Tests are written first and fail; then messages and pure builders; then the server-only sender; then the action wiring; then e2e.

### Parallel Opportunities

- Setup: T002, T003, T004 together (after or alongside T001).
- Foundational: T007, T009 alongside T005/T006; T012 once T010 is done.
- US1: T014 and T015 together.
- US2: T020, T021, T022, T023, T026 together (T027 after T023: same message files).
- US3: T032 and T036 alongside T034.
- Polish: T041 and T042 together.

---

## Parallel Example: User Story 2

```bash
Task: "statusEmailKind tests in tests/unit/order-status.test.ts"            # T020
Task: "status template tests in tests/unit/order-email-templates.test.ts"   # T021
Task: "statusEmailKind in src/lib/checkout/order-status.ts"                # T022
Task: "emails.orderStatus.* in messages/en.json and messages/ar.json"      # T023
Task: "notifyCustomer in src/lib/admin/order-status-rules.ts"              # T026
Task: "admin.orders.notifyCustomer* in messages/en.json and messages/ar.json" # T027 (same files as T023: do one after the other)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup and Phase 2 Foundational.
2. Phase 3 (US1): confirmation emails with the unbranded header.
3. **Stop and validate**: quickstart scenarios 1–4 and 11.

### Incremental Delivery

1. Setup + Foundational.
2. US1: confirmations (MVP).
3. US2: status emails and the staff checkbox.
4. US3: logo and branding; every order email now looks like the site.
5. US4: auth emails restyled; old renderer removed.
6. Polish: docs, full test run, email app check.

---

## Notes

- [P] tasks touch different files and don't depend on unfinished tasks.
- Message files are shared by many tasks: never run two message-file tasks at the same time.
- Commit after each phase with Conventional Commits (`feat:`, `test:`, `docs:`).
