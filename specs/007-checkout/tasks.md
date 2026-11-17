---

description: "Task list for checkout with cash on delivery"
---

# Tasks: Checkout with Cash on Delivery

**Input**: Design documents from `specs/007-checkout/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/routes.md,
contracts/ui-checkout.md, quickstart.md

**Tests**: Included. The spec requires automated tests for order creation, totals, the cart-match
check, delivery date validation, the cash-on-delivery confirmation, the order limits and input
validation (FR-031, constitution IV), and the plan lists the unit and e2e files.

**Organization**: Tasks are grouped by user story so each story can be built and checked on its
own. Story labels: US1 place an order, US2 logged-out shoppers log in first, US3 a valid delivery
date, US4 gift message card, US5 see my orders.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on unfinished tasks)
- **[Story]**: Which user story the task belongs to
- Paths are from the repository root (single Next.js app)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The new dependency, the new environment variable, and checks on the APIs the plan
relies on

- [X] T001 Install `react-day-picker@10.0.2` with an exact version (`npm install --save-exact react-day-picker@10.0.2`) and confirm `date-fns` and `@date-fns/tz` are installed as its dependencies in `package.json`/`package-lock.json`. Then read `node_modules/react-day-picker/README.md` and its type definitions, and note in research.md R3 the v10 names for these props: `locale`, `dir`, `disabled` with `{ before, after }`, `startMonth`/`endMonth`, `numerals`, the class-name keys and the navigation labels. The shadcn Calendar template targets v9, so record any differences before T043
- [X] T002 [P] Add `STORE_TIME_ZONE` to `src/lib/env.ts`: required, no default, validated with a refine that returns true only if `new Intl.DateTimeFormat("en", { timeZone: value })` does not throw, with the message "must be an IANA time zone name, e.g. Asia/Riyadh". Add it with a comment to `.env.example` (example `STORE_TIME_ZONE=Asia/Riyadh`), and to `playwright.config.ts`: `process.env.STORE_TIME_ZONE ??= "Asia/Riyadh"` next to the other defaults, and `STORE_TIME_ZONE: process.env.STORE_TIME_ZONE` in `webServer.env` (research R2, contracts/routes.md "Environment")
- [X] T003 [P] Confirm `Popover` is exported by the installed `radix-ui` package (`node_modules/radix-ui/package.json` and its types), and that `redirect` from `@/i18n/navigation` and `refresh` from `next/cache` can be called inside a Server Action used with `useActionState` (read `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md` "Redirect after a mutation"). Note any difference in research.md R1/R7 before continuing

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, pure rules with their tests, storage, access and shared types used by every
story

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Schema

- [X] T004 Add to `prisma/schema.prisma` exactly as in data-model.md "Prisma schema additions", keeping its doc comments:
  - enum `OrderStatus { PENDING DELIVERED CANCELLED }` mapped to `order_status` (only `PENDING` is set by code; staff set the others in the database);
  - enum `PaymentMethod { CASH_ON_DELIVERY }` mapped to `payment_method`;
  - model `CheckoutDraft`:
    - `userId String @unique` → `user_id`;
    - `checkoutKey String @unique` → `checkout_key`;
    - `recipientName`, `recipientPhone`, `recipientIsBuyer Boolean`;
    - `addressStreet`, `addressArea`, `addressCity`, `addressNotes String?`;
    - `deliveryDate DateTime @db.Date`;
    - `giftMessage String?`;
    - `createdAt`, `updatedAt @updatedAt`;
    - user relation `onDelete: Cascade`;
    - `@@index([updatedAt])`;
    - `@@map("checkout_drafts")`;
  - model `Order`:
    - `orderNumber String @unique` → `order_number`;
    - `checkoutKey String @unique` → `checkout_key`;
    - `userId` → `user_id`;
    - `status OrderStatus @default(PENDING)`;
    - `paymentMethod PaymentMethod @default(CASH_ON_DELIVERY)` → `payment_method`;
    - `currency String`;
    - `totalMinor Int` → `total_minor`;
    - the recipient and address fields as in the draft;
    - `deliveryDate @db.Date`;
    - `giftMessage String?`;
    - `placedAt @default(now())` → `placed_at`;
    - `placedOnStoreDate DateTime @db.Date` → `placed_on_store_date`;
    - `updatedAt`;
    - user relation `onDelete: Restrict`;
    - `@@index([userId, placedAt(sort: Desc)])`, `@@index([userId, status])`, `@@index([userId, placedOnStoreDate])`;
    - `@@map("orders")`;
  - model `OrderItem`:
    - `orderId` → `order_id`;
    - `productId String?` → `product_id`;
    - `nameEn` → `name_en`, `nameAr` → `name_ar` (no slug and no order locale: nothing reads them, research R9);
    - `unitPriceMinor Int` → `unit_price_minor`;
    - `quantity Int`, `position Int`;
    - order relation `onDelete: Cascade`, product relation `onDelete: SetNull`;
    - `@@unique([orderId, position])`, `@@index([productId])`;
    - `@@map("order_items")`;
  - back-relations `User.checkoutDraft CheckoutDraft?`, `User.orders Order[]` and `Product.orderItems OrderItem[]`.
- [X] T005 Generate the migration with `npx prisma migrate dev --create-only --name checkout`, then append to its `migration.sql` the CHECK constraints from data-model.md, verbatim:
  - `orders_total_positive CHECK ("total_minor" > 0)`;
  - `orders_number_format CHECK ("order_number" ~ '^[0-9A-HJKMNP-TV-Z]{8}$')`;
  - `orders_currency_format CHECK ("currency" ~ '^[A-Z]{3}$')`;
  - `order_items_quantity_range CHECK ("quantity" BETWEEN 1 AND 10)`;
  - `order_items_price_positive CHECK ("unit_price_minor" > 0)`.

  Apply it with `npm run db:migrate` (depends on T004).

### Pure rules (constitution IV): tests first

- [X] T006 [P] Write `tests/unit/delivery-date.test.ts` for `deliveryWindow(now, timeZone)` and `isDeliveryDateAllowed(date, window)`:
  - In `Asia/Riyadh` (UTC+3, no DST):
    - at 13:59 store time, `earliest = today` and `sameDayOpen = true`;
    - at 14:00 and 23:59, `earliest = tomorrow` and `sameDayOpen = false`;
    - at 00:00, the new day is `today`;
    - `latest = today + 60 days`, inclusive.
  - Edge dates:
    - a UTC instant that is already the next day in the store zone uses the store's date;
    - month and year ends (2026-12-31 → 2027-01-01);
    - leap day (2028-02-28 → 2028-02-29).
  - In `America/New_York`, the days around both DST changes (2027-03-14 and 2027-11-07) never skip or repeat a date.
  - `isDeliveryDateAllowed` rejects yesterday, `earliest - 1`, `latest + 1`, `"2026-02-30"` and `"2026-1-5"`, and accepts `earliest` and `latest` (research R2).
- [X] T007 [P] Write `tests/unit/checkout-schema.test.ts` for `checkoutDetailsSchema`, `normalizePhone` and `countCodePoints`. Required fields fail with `required` when empty or only spaces.

  | Field or function | Must accept | Must reject (error key) |
  |-------------------|-------------|-------------------------|
  | `recipientName` | 100 code points | 101 (`tooLong`); a line break (`singleLine`) |
  | `addressStreet` | 200 | 201 (`tooLong`) |
  | `addressArea`, `addressCity` | 100 | 101 (`tooLong`) |
  | `addressNotes` | 300, with line breaks | 301 (`tooLong`) |
  | `giftMessage` | 250 code points, counting an emoji or an Arabic letter as one | 251 (`tooLong`) |
  | `normalizePhone` | `"+966 50-123 4567"` → `"+966501234567"`; `"٠٥٠١٢٣٤٥٦٧"` → `"0501234567"`; directional marks (U+200E, U+200F, U+061C) removed | 6 digits, 16 digits, letters, `"++1234567"` (`invalidPhone`) |
  | `deliveryDate` | a real `YYYY-MM-DD` date | other formats and impossible dates (`invalidDate`) |

  Also check:
  - every value is trimmed, and CRLF in `giftMessage` and `addressNotes` becomes LF;
  - empty or blank `addressNotes` and `giftMessage` become `null`;
  - `recipientIsBuyer` is true only for `"on"`.

  (research R8, data-model "Validation rules")
- [X] T008 [P] Write `tests/unit/order-rules.test.ts`:
  - **Order numbers**:
    - `generateOrderNumber(randomInt)` with an injected random source returns 8 characters matching `ORDER_NUMBER_PATTERN` (`/^[0-9A-HJKMNP-TV-Z]{8}$/`) and never contains I, L, O or U;
    - `formatOrderNumber("K7MQ4T9D")` → `"K7MQ-4T9D"`.
  - **`diffReviewedCart(reviewed, live)`**:
    - returns `null` for identical lines and total;
    - otherwise lists slugs under `removed`, `added`, `quantityChanged` and `priceChanged` (a product can't be in both added and removed);
    - a changed total with matching lines is still a change.
  - **`orderLimitError`**:
    - `{ pendingCount: 4, todayCount: 9 }` → `null`;
    - `{ pendingCount: 5, todayCount: 0 }` → `"pendingLimit"`;
    - `{ pendingCount: 0, todayCount: 10 }` → `"dailyLimit"`;
    - when both are reached, `"pendingLimit"` wins;
    - `MAX_PENDING_ORDERS = 5` and `MAX_ORDERS_PER_DAY = 10`.

  (research R4, R6; FR-020a)
- [X] T009 [P] Implement `src/lib/checkout/delivery-date.ts` so T006 passes:
  - constants `SAME_DAY_CUTOFF_HOUR = 14` and `MAX_DELIVERY_DAYS_AHEAD = 60`;
  - `type IsoDate = string` (`YYYY-MM-DD`);
  - `storeDateTime(now, timeZone)` → `{ date: IsoDate, hour: number }` via `Intl.DateTimeFormat("en-CA", { timeZone, year, month, day, hour: "2-digit", hourCycle: "h23" }).formatToParts`;
  - `addDays(date, n)` using `Date.UTC` only;
  - `deliveryWindow(now, timeZone)` → `{ today, earliest, latest, sameDayOpen }`;
  - `isRealIsoDate(text)`;
  - `isDeliveryDateAllowed(date, window)`.

  No Next or Prisma imports (research R2) (depends on T006).
- [X] T010 [P] Implement `src/lib/checkout/checkout-schema.ts` so T007 passes. It is pure Zod, reuses `toLatinDigits` from `src/lib/catalog/price-input.ts`, and has no Next or Prisma imports (research R8):
  - constants `RECIPIENT_NAME_MAX = 100`, `ADDRESS_STREET_MAX = 200`, `ADDRESS_AREA_MAX = 100`, `ADDRESS_CITY_MAX = 100`, `ADDRESS_NOTES_MAX = 300`, `GIFT_MESSAGE_MAX = 250`;
  - `type CheckoutField` (`recipientName | recipientPhone | recipientIsBuyer | addressStreet | addressArea | addressCity | addressNotes | deliveryDate | giftMessage`);
  - `type CheckoutErrorKey = "required" | "tooLong" | "singleLine" | "invalidPhone" | "invalidDate" | "dateOutOfRange"`;
  - `countCodePoints`, `normalizePhone`, `checkoutDetailsSchema`, `toCheckoutFieldErrors(error)`.

  (depends on T007)
- [X] T011 [P] Implement `src/lib/checkout/order-rules.ts` so T008 passes:
  - `ORDER_NUMBER_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"`, `ORDER_NUMBER_PATTERN`;
  - `generateOrderNumber(randomInt: (max: number) => number)`, `formatOrderNumber`;
  - `type ReviewedCart = { lines: { slug: string; quantity: number; unitPriceMinor: number }[]; totalMinor: number }`;
  - `reviewedCartSchema` (Zod, at most 50 lines, integers > 0, quantity 1–10);
  - `diffReviewedCart`, `MAX_PENDING_ORDERS`, `MAX_ORDERS_PER_DAY`, `orderLimitError`.

  No Next or Prisma imports (depends on T008).

### Storage, access and shared types

- [X] T012 [P] Create `src/lib/checkout/action-state.ts`:
  - `type CheckoutFormError = "cartEmpty" | "confirmationRequired" | "cartChanged" | "deliveryDateUnavailable" | "pendingLimit" | "dailyLimit" | "unexpected"`;
  - `CheckoutActionState`, exactly as in contracts/routes.md (`idle`, or `error` with `nonce`, `formError?`, `fieldErrors?`, `values?`, `changes?`);
  - `INITIAL_CHECKOUT_ACTION_STATE`.
- [X] T013 [P] Create `src/lib/checkout/log.ts`: `logCheckoutEvent(event: "order placed" | "order refused" | "unexpected error", data: { userId?, orderId?, orderNumber?, reason? })`. It writes one `console.info`/`console.warn` JSON line with `scope: "checkout"` and never accepts names, phones, addresses or gift messages, enforced by the parameter type (research R12, FR-032).
- [X] T014 Implement `src/lib/checkout/order-store.ts` (`import "server-only"`, Prisma only) per data-model.md "Store functions" and research R5:
  - **`readDraft(userId)`**: ignores drafts with `updatedAt` older than 24 h; reads never write.
  - **`saveDraft(userId, details)`**: upsert by `userId`; creates `checkoutKey` with `crypto.randomUUID()` only on insert; then deletes at most 100 drafts older than 24 h.
  - **`readOrderLimits(userId, today)`**.
  - **`placeOrder({ userId, locale, checkoutKey, reviewed, now })`**, one `prisma.$transaction`:
    1. `` await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE` ``.
    2. If an order with `checkoutKey` exists for this user, return `{ ok: true, orderNumber, repeated: true }`.
    3. Load the live draft; if it is missing, return `{ ok: false, error: "draftMissing" }`.
    4. Check the date with `deliveryWindow(now, env.STORE_TIME_ZONE)`; if it fails, return `deliveryDateUnavailable`.
    5. Run `orderLimitError` on the counts of `PENDING` orders and of orders with `placedOnStoreDate = today`.
    6. Read the user's cart lines with a product, in `addedAt` order, with slug, names and `priceMinor`. If there are none, return `cartEmpty`.
    7. Run `diffReviewedCart(reviewed, live)`. If they differ, return `{ ok: false, error: "cartChanged", changes }` with the localized names.
    8. Create the `Order` with `generateOrderNumber(crypto.randomInt)` (retry up to 3 times on a unique violation of `order_number`), `currency: env.STORE_CURRENCY`, `totalMinor: cartTotalMinor(...)`, `placedOnStoreDate: today`, and the draft fields. Create the `OrderItem`s with `position` 1..n, copying `nameEn`, `nameAr` and `unitPriceMinor`.
    9. Delete the cart's `cart_items`, delete the draft, and return `{ ok: true, orderNumber }`.
  - **`readOrderForOwner(userId, orderNumber)`**: returns `null` unless `order.userId === userId`; includes items ordered by `position` with the product's main image when the product still exists.
  - **`listOrders(userId)`**: newest first.

  (depends on T005, T009, T011)
- [X] T015 [P] Implement `src/lib/checkout/localize-order.ts`. It is the only order code reading `nameEn`/`nameAr` and image alt fields, with no fallback to the other language:
  - `localizeOrder(row, locale)` → `OrderView`: `number` (formatted), `status`, `currency`, `totalMinor`, `placedAt`, `deliveryDate` (`IsoDate`), recipient, address, `giftMessage`, `recipientIsBuyer`, and `lines` with `name`, `quantity`, `unitPriceMinor`, `lineTotalMinor` (via `lineTotalMinor` from `src/lib/cart/cart-rules.ts`), and `mainImage | null`;
  - `localizeOrderListItem(row)` → `OrderListItem`.

  (data-model "Read models") (depends on T011)
- [X] T016 [P] Implement `src/lib/checkout/access.ts` (`import "server-only"`):
  - `loginUrl(locale, returnPath, reason: "checkout" | "orders")` → `{ pathname: "/login", query: { next: "/{locale}{returnPath}", reason } }` for next-intl's `redirect`;
  - `requireCustomer(locale, returnPath, reason)`: returns the session from `getSession()` (`src/lib/auth/session.ts`), or `redirect`s to that login URL.

  (research R7)
- [X] T017 [P] Add an optional `currency?: string` prop to `Price` in `src/components/catalog/price.tsx`, defaulting to `env.STORE_CURRENCY`, so stored orders format with their own currency (research R9). Existing callers are unchanged.

**Checkpoint**: `npm run typecheck` and `npm run test` pass; the migration is applied.

---

## Phase 3: User Story 1 - Place an order for delivery (Priority: P1) 🎯 MVP

**Goal**: A logged-in customer with a cart enters delivery details, reviews the summary, confirms
that the recipient pays cash on delivery, and places one `PENDING` order. The cart is emptied, and
the customer lands on the order page.

**Independent Test**: Logged in, in English and Arabic, add two products, check out with a
recipient other than yourself and a valid date, and place the order. Then confirm the order
exists as `PENDING` with matching totals, the cart is empty, and the header shows no count.

### Tests for User Story 1

- [X] T018 [P] [US1] Create `tests/e2e/helpers/checkout.ts`:
  - `fillCheckoutDetails(page, overrides?)`: fills recipient name, phone, street, area, city and notes; sets `deliveryDate` through the native input when JavaScript is off, or through the picker button when it is on; and the gift message.
  - `expectedEarliestDate()`: imports `deliveryWindow` from `src/lib/checkout/delivery-date.ts` with `process.env.STORE_TIME_ZONE`.
  - `createOrdersFor(email, { pending, placedToday })`: inserts orders through `sql` from `tests/e2e/helpers/users.ts`, with valid order numbers.
  - `findOrders(email)`.
- [X] T019 [P] [US1] Write `tests/e2e/checkout.spec.ts`:
  - **Happy path in `/en`**: sign up, verify and log in with `signUpAndVerify` from `helpers/users.ts`; add two products; press Checkout; fill the details; continue. The summary shows names, quantities, line totals, the total (`expectedTotalMinor` from `helpers/cart.ts`), recipient, address, date, "No gift message" and "Cash on delivery".
  - **Missing confirmation**: press Place order without ticking the box. The `confirmationRequired` error appears and no order exists.
  - **Placement**: tick the box and place the order. The URL becomes `/en/orders/{number}`, the number matches `XXXX-XXXX`, the status shows Pending, the header badge is gone, `/en/cart` is empty, and the database order has status `PENDING`, `payment_method` `CASH_ON_DELIVERY` and the expected total.
  - **Edit details**: values are kept, and changing the city updates the summary.
  - **Arabic**: the same flow in `/ar`, with `dir="rtl"`, Arabic product names, and the phone shown with Western digits after typing Arabic-Indic digits.
  - **Accessibility**: `/checkout` (with field errors showing), `/checkout/review` and `/orders/{number}` pass axe through `tests/e2e/helpers/axe.ts` in both locales (SC-006).
- [X] T020 [P] [US1] Write `tests/e2e/checkout-guards.spec.ts`:
  - **Empty cart**: `/checkout` shows the empty state with a shop link, and the cart page has no Checkout button.
  - **Cart changed**: open the review in page A, change a quantity on `/cart` in page B, then tick and place in page A. No order is created, the `cartChanged` notice names the product, the summary shows the new quantity, and the box is unticked.
  - **Double submit**: press Place order twice quickly (two `click()` calls without awaiting navigation). Exactly one order exists.
  - **Parallel placement**: two pages with the same draft place at the same moment, and exactly one order is created.
  - **Field errors**: submitting invalid fields marks each one, keeps the typed values and focuses the first invalid field.
- [X] T021 [P] [US1] Write `tests/e2e/checkout-limits.spec.ts`:
  - **Pending limit**: with `createOrdersFor(email, { pending: 5 })`, `/checkout` shows the pending-limit notice with links to `/orders` and `/contact` instead of the form.
  - **Daily limit**: with 10 orders placed today, of which 6 are then set to `DELIVERED` through `sql` (so only 4 are pending), the daily-limit notice shows.
  - **Same moment**: with 4 pending orders, open the review page for the same draft in two pages and press Place order in both at the same moment. Exactly 5 pending orders result, and both pages end on the same order page (one customer has one draft, so both use the same `checkoutKey`; SC-005a).
- [X] T022 [P] [US1] Write `tests/e2e/checkout-no-js.spec.ts` with `test.use({ javaScriptEnabled: false })`. Run the whole flow: details form → review → tick → Place order → order page. The native date input is used, and a past date typed into it returns the translated range error with the other fields kept (FR-030).

### Implementation for User Story 1

- [X] T023 [US1] Add the US1 message keys from contracts/ui-checkout.md to both `messages/en.json` and `messages/ar.json`. The Arabic text must be written in Arabic, not transliterated, with no letter-spacing assumptions:
  - `checkout.{title, description, reviewTitle, reviewDescription}`;
  - `checkout.steps.*`, `checkout.recipient.*`, `checkout.address.*`;
  - `checkout.date.{label, choose}`;
  - `checkout.submit`, `checkout.submitting`;
  - `checkout.summary.*`, `checkout.payment.*`, `checkout.confirm.*`;
  - `checkout.placeOrder`, `checkout.placing`;
  - `checkout.empty.*`, `checkout.limits.*`;
  - `checkout.errors.*`, `checkout.changed.*`;
  - `orders.confirmation.*`, `orders.status.{pending, delivered, cancelled}`, `orders.line.*`;
  - `cart.summary.checkout`.

  `npx vitest run tests/unit/messages-parity.test.ts` must pass.
- [X] T024 [US1] Implement `src/app/[locale]/checkout/actions.ts` (`"use server"`), following contracts/routes.md "Server Actions". Both actions take `(previous, formData)`, read `locale` with `parseActionLocale` from `src/lib/auth/action-helpers.ts`, use no `.bind()`, and stamp every error with a `randomUUID()` nonce. Unexpected errors go through `logCheckoutEvent` and return `formError: "unexpected"`.
  - **`saveCheckoutDetailsAction`**:
    - session from `getSession()`; none → `redirect(loginUrl(locale, "/checkout", "checkout"))`;
    - parse with `checkoutDetailsSchema`; if `recipientIsBuyer` is ticked and the name is empty, use `session.user.name`;
    - check `deliveryDate` with `isDeliveryDateAllowed(date, deliveryWindow(new Date(), env.STORE_TIME_ZONE))`, giving the `dateOutOfRange` field error;
    - an empty cart gives `formError: "cartEmpty"`;
    - on errors return `fieldErrors` and `values` echoing every field;
    - on success `saveDraft`, then `redirect({ href: "/checkout/review", locale })`.
  - **`placeOrderAction`**:
    - re-check the session;
    - `codConfirmed !== "on"` → `confirmationRequired`, without touching the database;
    - parse `checkoutKey` (UUID) and `reviewedLines` (JSON) with `reviewedCartSchema`; invalid input → `cartChanged` with empty change lists;
    - call `placeOrder`;
    - map the results: `draftMissing` → `redirect("/checkout")`; `cartChanged` → `refresh()` and return the changes; success or repeat → `logCheckoutEvent("order placed", …)` and `redirect({ href: "/orders/{number}?placed=1", locale })`;
    - log `order refused` with the reason key.

  (depends on T014, T016, T012, T013)
- [X] T025 [P] [US1] Create `src/components/checkout/checkout-steps.tsx` (server): an ordered list "Details" → "Review" with `aria-current="step"` on the current step, using logical spacing (contracts/ui-checkout.md).
- [X] T026 [P] [US1] Create `src/components/checkout/checkout-cart-list.tsx` (server). Props: the cart view from `localizeCart` (`src/lib/cart/localize-cart.ts`). It renders compact lines (photo 64 px via `next/image`, name, `quantity × Price`, line `Price`) and the total `Price`.
- [X] T027 [P] [US1] Create `src/components/checkout/checkout-empty.tsx` and `src/components/checkout/order-limit-notice.tsx` (server). `CheckoutEmpty` shows `checkout.empty.*` with a `Button asChild` link to `/shop`. `OrderLimitNotice` takes `kind: "pendingLimit" | "dailyLimit"` and renders an `Alert` with `checkout.limits.pending`/`.daily` (`{max}` from `MAX_PENDING_ORDERS`/`MAX_ORDERS_PER_DAY`) and links to `/orders` and `/contact`.
- [X] T028 [US1] Create `src/components/checkout/checkout-details-form.tsx` (`"use client"`):
  - Use `useActionState(saveCheckoutDetailsAction, INITIAL_CHECKOUT_ACTION_STATE)`, a hidden `locale`, and `defaultValue`s from the draft or the returned `values`.
  - The "I'm the recipient" checkbox fills the name input from the `accountName` prop when ticked and the field is empty; the field stays editable.
  - Fields, in the order of contracts/ui-checkout.md, use `Input`/`Label` from `src/components/ui/`:
    - the phone is `type="tel" inputMode="tel" autoComplete="tel" dir="ltr"`;
    - the notes and gift message are `<textarea>` styled like `Input`, `dir="auto"`;
    - the date is a plain `<input type="date" name="deliveryDate" min max>` for now (`DeliveryDateField` replaces it in US3).
  - Each error is shown under its field with `aria-invalid` and `aria-describedby`. A `useEffect` keyed on the state nonce focuses the first invalid field. `formError` shows in an `Alert`.
  - The submit `Button` uses `useFormStatus` for "Continue to summary" / "Saving…" and is disabled while pending.

  (depends on T024)
- [X] T029 [US1] Create `src/app/[locale]/checkout/page.tsx` (dynamic; `buildPageMetadata({ title, description, href: "/checkout", noIndex: true })`):
  - `resolveLocale`, then `requireCustomer(locale, "/checkout", "checkout")`;
  - read the cart with `readCartRows({ kind: "user", userId })` and `localizeCart`; empty → `CheckoutEmpty`;
  - `readOrderLimits(userId, window.today)` → `orderLimitError` → `OrderLimitNotice`;
  - otherwise `CheckoutSteps`, `CheckoutDetailsForm` (draft, `accountName`, `min = window.earliest`, `max = window.latest`) and `CheckoutCartList`, in one column on phones and form + sticky list from `lg`.

  No `loading.tsx` (research R11) (depends on T025–T028).
- [X] T030 [P] [US1] Create `src/components/checkout/order-summary.tsx` (server), with sections and `h2` headings per contracts/ui-checkout.md:
  - Products (`CheckoutCartList`);
  - Deliver to (name, phone in `dir="ltr"`, street, area, city, notes with `whitespace-pre-line dir="auto"`);
  - Delivery date (`format.dateTime(new Date(`${date}T00:00:00Z`), { dateStyle: "full", timeZone: "UTC" })`);
  - Gift message (`dir="auto" whitespace-pre-line`, or `checkout.summary.noGiftMessage`);
  - Payment (`checkout.summary.cashOnDelivery` + `checkout.payment.recipientPays`/`buyerPays` with the formatted total);
  - an "Edit details" `Link` to `/checkout` with `PendingLinkIndicator` (research R11).
- [X] T031 [US1] Create `src/components/checkout/place-order-form.tsx` (`"use client"`):
  - `useActionState(placeOrderAction, INITIAL_CHECKOUT_ACTION_STATE)`;
  - hidden `locale`, `checkoutKey`, and `reviewedLines` (JSON of `{ lines: [{ slug, quantity, unitPriceMinor }], totalMinor }` built on the server and passed as a prop);
  - a required, unticked checkbox `codConfirmed` labelled `checkout.confirm.recipientPays` or `.buyerPays` with the total formatted on the server and passed in as text;
  - errors in an `Alert role="alert"` above the button; `cartChanged` lists `checkout.changed.*` groups with names joined by `useFormatter().list`; `deliveryDateUnavailable` links to `/checkout`; the limit errors link to `/orders` and `/contact`;
  - a "Place order" `Button` with a `useFormStatus` pending state, disabled while pending;
  - `key` the form on the reviewed total so a refreshed summary resets the box (FR-015a).

  (depends on T024)
- [X] T032 [US1] Create `src/app/[locale]/checkout/review/page.tsx` (dynamic, noindex):
  - `requireCustomer`, then `readDraft` (none → `redirect({ href: "/checkout", locale })`);
  - read and localize the cart (empty → `CheckoutEmpty`);
  - if `!isDeliveryDateAllowed(draft.deliveryDate, deliveryWindow(now))`, show `OrderSummary` with an `Alert` (`checkout.errors.deliveryDateUnavailable`) and only the "Edit details" link;
  - otherwise show `CheckoutSteps`, `OrderSummary` and `PlaceOrderForm`.

  (depends on T030, T031)
- [X] T033 [P] [US1] Create `src/components/orders/order-status-badge.tsx` (server: icon + `orders.status.{pending,delivered,cancelled}`, never color alone) and `src/components/orders/cart-count-reset.tsx` (`"use client"`: `useEffect(() => { if (placed) setTotalQuantity(0) }, [placed])` with `useCart()` from `src/components/cart/cart-provider.tsx`) (research R10).
- [X] T034 [US1] Create `src/components/orders/order-confirmation.tsx` (server), with props `order: OrderView` and `placed: boolean`:
  - heading `orders.confirmation.placedTitle` when `placed`, otherwise `orders.confirmation.title` with the number;
  - the order number in `dir="ltr"`, `OrderStatusBadge`, and the delivery date formatted as in T030;
  - recipient, address and gift message;
  - product lines (snapshot names, with a photo only when `mainImage` is set; a deleted product shows its name only);
  - the total via `Price` with `currency={order.currency}`, and the cash-on-delivery explanation by `recipientIsBuyer`;
  - links to `/shop` and `/orders`, the `/orders` link with `PendingLinkIndicator` (research R11).

  (depends on T033)
- [X] T035 [US1] Create `src/app/[locale]/orders/[orderNumber]/page.tsx` (dynamic, noindex):
  - `resolveLocale`; uppercase `orderNumber`; if it fails `ORDER_NUMBER_PATTERN`, or there is no session (`getSession()`), or `readOrderForOwner` returns null → `notFound()` (FR-024);
  - otherwise render `OrderConfirmation` with `placed = searchParams.placed === "1"` and `CartCountReset`.

  (depends on T034)
- [X] T036 [US1] Add the Checkout link to `src/components/cart/cart-summary.tsx`: a full-width `Button asChild` wrapping `Link href="/checkout"` labelled `cart.summary.checkout`, with `PendingLinkIndicator` from `src/components/layout/pending-link-indicator.tsx`. Update its doc comment (it now replaces 006's "no checkout" note, 007 FR-003). Update any 006 e2e test that asserted no checkout button exists (search `tests/e2e/cart*.spec.ts` for "checkout").

**Checkpoint**: T019–T022 pass; US1 works on its own (guests are redirected to plain login).

---

## Phase 4: User Story 2 - Logged-out shoppers are sent to log in first (Priority: P1)

**Goal**: Guests who press Checkout see why they must log in, and come back to checkout with their
merged cart.

**Independent Test**: As a guest, add a product, press Checkout, log in, and arrive on `/checkout`
with the product listed, in the same language.

### Tests for User Story 2

- [X] T037 [P] [US2] Write `tests/e2e/checkout-access.spec.ts`:
  - **Guest redirect**: a guest with a cart presses Checkout and lands on `/en/login?next=/en/checkout&reason=checkout`, with the checkout note and a sign-up link. They log in with an account that has another cart item and arrive on `/en/checkout` with both products (merge from 006).
  - **Arabic**: the same flow in `/ar`.
  - **Direct addresses**: opening `/en/checkout/review` directly as a guest redirects to login.
  - **Session expires before saving**: on `/checkout`, delete the user's sessions with `sql` from `helpers/users.ts`, then submit. You're redirected to login, and afterwards return to `/checkout`.
  - **Session expires before placing**: the same on the review page. No order is created.
  - **Sign-up path**: a guest who signs up, verifies and logs in reaches checkout with their guest products.

### Implementation for User Story 2

- [X] T038 [US2] Add `auth.login.reasons.checkout` and `auth.login.reasons.orders` to both `messages/en.json` and `messages/ar.json`.
- [X] T039 [US2] In `src/app/[locale]/(auth)/login/page.tsx`, parse `reason` with `z.enum(["checkout", "orders"]).optional().catch(undefined)` and pass it to `LoginForm`. In `src/components/auth/login-form.tsx`, render an `Alert` (informational variant) with `auth.login.reasons.{reason}` above the form when it is set, and keep the existing sign-up link. Confirm `returnPathSchema` accepts `/en/checkout`, `/ar/checkout` and `/en/orders` (add cases to `tests/unit/safe-return-path.test.ts`).

**Checkpoint**: T037 passes, and US1's tests still pass.

---

## Phase 5: User Story 3 - A valid delivery date (Priority: P1)

**Goal**: A localized, keyboard-accessible calendar that only offers allowed days, with the
same-day cut-off hint. The store re-checks the date when the order is placed.

**Independent Test**: In both languages, past days and days beyond 60 days are unavailable in the
picker, the hint matches the store's time, and a past date sent without the picker is rejected.

### Tests for User Story 3

- [X] T040 [P] [US3] Add to `tests/e2e/checkout.spec.ts` (or a new `tests/e2e/checkout-date.spec.ts`):
  - the picker opens from the date button; days before `expectedEarliestDate()` and after `latest` have `aria-disabled="true"`; arrow keys move between days, Enter chooses one, and Escape closes the picker and returns focus to the button;
  - in `/ar`, month and weekday names are Arabic, the grid reads right to left, and digits are Western;
  - the hint text is `hintOpen` or `hintClosed` matching `deliveryWindow(new Date(), STORE_TIME_ZONE).sameDayOpen` at test time;
  - a draft whose `delivery_date` is set to yesterday through `sql` makes the review page show `deliveryDateUnavailable` with only "Edit details", and posting Place order is refused.

### Implementation for User Story 3

- [X] T041 [US3] Add `checkout.date.{hintOpen, hintClosed, calendarLabel, previousMonth, nextMonth, unavailable}` to both message files.
- [X] T042 [P] [US3] Create `src/components/ui/popover.tsx`, a shadcn-style wrapper over `Popover` from `radix-ui` (`Popover`, `PopoverTrigger`, `PopoverContent` with theme tokens, `rounded-md border bg-popover shadow-soft`, logical alignment), and add a sample to the style guide.
- [X] T043 [US3] Create `src/components/ui/calendar.tsx` (`"use client"`), a shadcn-style wrapper over react-day-picker 10.0.2 using the prop names recorded in T001:
  - props: `locale` (`enUS` or `ar` from `date-fns/locale`), `dir`, `disabled: { before, after }`, `startMonth`/`endMonth`, Western digits, and labels passed in as props (literal text is a lint error);
  - selected and today styles from theme tokens;
  - Lucide chevrons at `strokeWidth={1.25}` with `rtl:-scale-x-100`.

  (depends on T001)
- [X] T044 [US3] Create `src/components/checkout/delivery-date-field.tsx` (`"use client"`):
  - Before hydration, detected with a `useSyncExternalStore` "hydrated" flag, render the native `<input type="date" name="deliveryDate" min max defaultValue>`.
  - After hydration, render a `Button` showing the chosen date (`useFormatter().dateTime` with `dateStyle: "full", timeZone: "UTC"`) or `checkout.date.choose`, opening a `Popover` with `Calendar`, plus a hidden `deliveryDate` input. Choosing a day closes the popover and returns focus to the button.
  - Below it, show `checkout.date.hintOpen`/`hintClosed` with the cut-off time formatted as `{ hour: "numeric", minute: "2-digit" }`, linked with `aria-describedby`.
  - Show the field error as before.
  - Replace the plain date input in `checkout-details-form.tsx`, passing `earliest`, `latest`, `sameDayOpen`, the locale and the direction from `getDirection`.

  (FR-010, FR-011a) (depends on T042, T043, T028)

**Checkpoint**: T040 passes, and the no-JS test (T022) still uses the native input.

---

## Phase 6: User Story 4 - Gift message card (Priority: P2)

**Goal**: An optional gift message with a live counter, shown exactly as written on the summary and
order page.

**Independent Test**: Place one order with an Arabic gift message containing a line break and one
without. The summary, order page and database show the message exactly, or "No gift message".

### Tests for User Story 4

- [X] T045 [P] [US4] Add to `tests/e2e/checkout.spec.ts`:
  - **Message with a line break**: a gift message with an Arabic line, a line break and an emoji appears on the review and order pages with the line break kept and `dir="auto"`, and is stored exactly in `orders.gift_message`.
  - **Too long**: a 251-character message is rejected with `tooLong` and the text is kept.
  - **Blank**: a message of only spaces and line breaks results in "No gift message" and a `NULL` `gift_message`.
  - **Counter**: it always shows the remaining characters (250 when empty, 240 after 10 characters), and its `aria-live="polite"` region updates only once within 20 of 250.

### Implementation for User Story 4

- [X] T046 [US4] Add `checkout.gift.{label, hint, remaining}` (ICU plural on `count`) to both message files.
- [X] T047 [US4] Create `src/components/checkout/gift-message-field.tsx` (`"use client"`):
  - a textarea `name="giftMessage" dir="auto"`, `defaultValue`, and the hint;
  - the counter computes `GIFT_MESSAGE_MAX - countCodePoints(value)` (from `src/lib/checkout/checkout-schema.ts`) and is announced with `aria-live="polite"` only when within 20 of the limit;
  - the field error;
  - no `maxLength` attribute, since it counts UTF-16 units (research R8).

  Use it in `checkout-details-form.tsx` in place of the plain textarea (depends on T028).

**Checkpoint**: T045 passes.

---

## Phase 7: User Story 5 - See my orders (Priority: P3)

**Goal**: A read-only "My orders" page reachable from the account menus, showing only the
customer's own orders.

**Independent Test**: Place two orders, open My orders from the account menu in both languages, and
see both newest first, each linking to its page. Another customer and a logged-out visitor get not
found on those order pages.

### Tests for User Story 5

- [X] T048 [P] [US5] Write `tests/e2e/orders.spec.ts`:
  - **List**: a customer with two orders (placed through the UI or `createOrdersFor`) opens My orders from the desktop account menu and from the phone menu (viewport 390 px). Both orders are listed newest first with number, dates, total and Pending, and each card links to `/orders/{number}`.
  - **Empty**: a new customer sees the empty state with a shop link.
  - **Logged out**: a logged-out visit to `/en/orders` redirects to login with `reason=orders` and returns to `/en/orders` after login.
  - **Not the owner**: customer B opening customer A's order URL gets the 404 page (status 404), and so does a logged-out visitor.
  - **Read-only**: there are no cancel, edit or reorder controls.
  - **Accessibility**: axe passes on `/orders` in both locales.

### Implementation for User Story 5

- [X] T049 [US5] Add `orders.{title, description, placedOn, deliveryOn, total}`, `orders.empty.*` and `accountMenu.orders` to both message files.
- [X] T050 [P] [US5] Create `src/components/orders/order-list.tsx` and `src/components/orders/orders-empty.tsx` (server):
  - `OrderList` renders a `<ul>` of `Card`s, each one a single `Link` to `/orders/{number}` with `PendingLinkIndicator` (research R11), showing the number (`dir="ltr"`), `orders.placedOn` (`dateStyle: "medium"`), `orders.deliveryOn` (calendar date as in T030), `Price` with the order's currency, and `OrderStatusBadge`;
  - `OrdersEmpty` shows `orders.empty.*` with a shop link.
- [X] T051 [US5] Create `src/app/[locale]/orders/page.tsx` (dynamic, noindex, `href: "/orders"`): `requireCustomer(locale, "/orders", "orders")`, `listOrders(userId)`, then `localizeOrderListItem`, then `OrderList` or `OrdersEmpty` (depends on T050).
- [X] T052 [US5] Add a "My orders" link before "Log out":
  - in `src/components/layout/account-menu.tsx`: a `Link href="/orders"` with `role="menuitem"` and the same classes as the log-out item; arrow-key and focus behaviour must still work, so focus the first item on open;
  - in the phone menu account section in `src/components/layout/header-account.tsx`: a plain `Link`;
  - both show `PendingLinkIndicator`.

  Update `tests/e2e/layout.spec.ts` or `logout.spec.ts` if they assert the menu's item count or order.

**Checkpoint**: T048 passes; all stories work together.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, style guide, and a full check across stories

- [X] T053 [P] Add style-guide samples for the new pieces in `src/components/style-guide/` and `src/app/[locale]/style-guide/page.tsx`: `CheckoutSteps`, the `Calendar` inside `Popover`, `GiftMessageField`, `OrderStatusBadge`, an `OrderLimitNotice`, and a static `OrderSummary` example with sample props. Check `/en/style-guide` and `/ar/style-guide`.
- [X] T054 [P] Update `CLAUDE.md`:
  - **Project Overview**: add a seventh feature "Checkout and orders (`specs/007-checkout/`)", and change "There is no checkout or payment yet…" to "There is no online payment yet, and no coupons, delivery fees, time slots, stock limits, sorting, pagination, order cancellation or admin screens".
  - **Architecture**: add a "Checkout and orders" entry covering:
    - the routes;
    - the draft table and its 24 h expiry;
    - `deliveryWindow` with `STORE_TIME_ZONE` and the 14:00 cut-off;
    - the placement transaction (user-row lock, `checkoutKey`, `reviewedLines` compared only);
    - the limits;
    - owner-only order pages that 404;
    - "staff change order status in the database until order management exists";
    - no `loading.tsx`.
  - **Environment**: add `STORE_TIME_ZONE` (required).
  - **Folders**: add the new folders.
  - **Tech Stack**: add react-day-picker 10.0.2 (pinned).
- [X] T055 [P] Review all new pages at 360 px and desktop in both locales against constitution VII (spacing, alignment, image crops, no letter-spacing in Arabic), and run `npx vitest run tests/unit/no-physical-direction-classes.test.ts`.
- [X] T056 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; fix any failure. Then walk through quickstart.md scenarios 1–10 and its data checks, including changing a product's price and deleting a product after an order (FR-027).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none. T002 and T003 run in parallel with T001.
- **Foundational (Phase 2)**: depends on Setup, and blocks every story.
  - T004 → T005 → T014.
  - T006–T008 run in parallel, then T009–T011 run in parallel.
  - T012, T013, T015, T016 and T017 can run in parallel with them.
- **US1 (Phase 3)**: depends on Foundational.
- **US2 (Phase 4)**: depends on Foundational. Its e2e test needs US1's checkout page to exist (it asserts landing on `/checkout`).
- **US3 (Phase 5)**: depends on T028 (the details form) from US1.
- **US4 (Phase 6)**: depends on T028 from US1.
- **US5 (Phase 7)**: depends on Foundational, plus T033 (`OrderStatusBadge`) and T035 (the order page, for its links) from US1.
- **Polish (Phase 8)**: depends on all stories.

### User Story Dependencies

- **US1 (P1)**: the base flow; no dependency on other stories.
- **US2 (P1)**: independent logic (the login note). Its test exercises the US1 pages.
- **US3 (P1)**: the server-side date rules are foundational. The picker builds on the US1 form.
- **US4 (P2)**: the schema is foundational. The field builds on the US1 form.
- **US5 (P3)**: reuses the US1 order page and badge.

### Within Each User Story

- Write the tests first, and confirm they fail.
- Messages before components (lint rejects literal text).
- Actions before the forms that use them, and forms before pages.

---

## Parallel Example: Foundational

```bash
# Tests first, together:
Task: "Write tests/unit/delivery-date.test.ts"        # T006
Task: "Write tests/unit/checkout-schema.test.ts"      # T007
Task: "Write tests/unit/order-rules.test.ts"          # T008
# Then the three pure modules, together:
Task: "Implement src/lib/checkout/delivery-date.ts"   # T009
Task: "Implement src/lib/checkout/checkout-schema.ts" # T010
Task: "Implement src/lib/checkout/order-rules.ts"     # T011
```

## Parallel Example: User Story 1

```bash
# e2e specs, together:
Task: "tests/e2e/checkout.spec.ts"          # T019
Task: "tests/e2e/checkout-guards.spec.ts"   # T020
Task: "tests/e2e/checkout-limits.spec.ts"   # T021
Task: "tests/e2e/checkout-no-js.spec.ts"    # T022
# Server components, together:
Task: "checkout-steps.tsx"                  # T025
Task: "checkout-cart-list.tsx"              # T026
Task: "checkout-empty.tsx + order-limit-notice.tsx"  # T027
Task: "order-summary.tsx"                   # T030
Task: "order-status-badge.tsx + cart-count-reset.tsx" # T033
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup, then Phase 2 Foundational. Unit tests are green and the migration is applied.
2. Phase 3 (US1). At that point customers can place cash-on-delivery orders using a native date
   input; guests are sent to plain login.
3. **Stop and validate** with quickstart scenarios 2, 3, 5, 6, 7 and 9.

### Incremental Delivery

1. US1, the MVP: orders can be placed.
2. US2: the login note and the return path.
3. US3: the localized calendar and the cut-off hint.
4. US4: the gift message counter and its display.
5. US5: My orders.
6. Polish: CLAUDE.md, the style guide, and the full test run.

---

## Notes

- Don't bind Server Actions with `.bind()` in client components; send `locale` as a hidden field
  (CLAUDE.md "Cart").
- No `loading.tsx` on `/checkout`, `/checkout/review`, `/orders` or `/orders/[orderNumber]`
  (research R11).
- Never log recipient names, phones, addresses or gift messages (FR-032).
- Commit after each phase with Conventional Commits (`feat:`, `test:`, `docs:`).
