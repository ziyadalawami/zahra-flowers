---

description: "Task list for the discount coupons feature"
---

# Tasks: Discount Coupons

**Input**: Design documents from `specs/018-discount-coupons/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes.md](./contracts/routes.md),
[contracts/ui-coupons.md](./contracts/ui-coupons.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Spec FR-027 and constitution Principle IV require automated tests for the
discount maths, the validity rules, totals and use counting; plan.md lists the unit and e2e
files.

**Organization**: Tasks are grouped by user story, in spec order: US1 apply a code (P1), US2 clear
failure messages (P1), US3 staff manage coupons (P1), US4 limits stay correct (P2). The
foundational phase adds an e2e helper that inserts coupons directly, so US1, US2 and US4 can be
tested without US3's admin pages.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US4 (from spec.md)

## Rules that apply to every task

These come from CLAUDE.md and the constitution:
- **Text**: no literal text or literal `aria-label`/`alt`/`title`/`placeholder` in `.tsx`. Every
  key goes in both `messages/en.json` and `messages/ar.json` (`messages-parity.test.ts`).
- **Layout**: logical utilities only (`ms-`, `end-`, `text-start`).
- **Imports**: `Link`, `redirect`, `useRouter`, `usePathname` from `@/i18n/navigation`; only
  `notFound` comes from `next/navigation`.
- **Server Actions**: pass them straight to `useActionState`, never `.bind()`; send `locale` as a
  hidden field; never take the user id from a form.
- **Types**: no `any`. **Database**: Prisma only; raw SQL only with parameters.
- **Money**: integer minor units of `STORE_CURRENCY` everywhere; show amounts only through
  `Price` / `formatStorePrice`; codes inside text in `<bdi dir="ltr">` (emails: `isolate()`).
- **Pages**: follow the page pattern (`resolveLocale`, `getTranslations`, `buildPageMetadata`).
  New dynamic pages get no `loading.tsx`; links into them show `PendingLinkIndicator`.
- **Logs**: ids and coupon codes only, never names, addresses or payment details (FR-026).
- **Comments**: cite spec IDs (for example `specs/018-discount-coupons FR-013, research R3`).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The schema and the migration.

- [X] T001 Add the coupon schema to `prisma/schema.prisma`, exactly as in data-model.md:
  - **Enum** `CouponKind` (`PERCENTAGE`, `FIXED_AMOUNT`) with `@@map("coupon_kind")`.
  - **`Coupon`** (`coupons`): `id String @id @default(cuid())`; `code String @unique` (doc:
    "stored normalized, upper case; fixed once any order has the coupon, FR-021"); `kind
    CouponKind`; `percent Int?` ("1–100; set only for PERCENTAGE"); `amountMinor Int?
    @map("amount_minor")` ("> 0; set only for FIXED_AMOUNT"); `maxDiscountMinor Int?
    @map("max_discount_minor")` ("> 0; optional, PERCENTAGE only"); `minOrderMinor Int?
    @map("min_order_minor")` ("> 0 or null"); `expiresOn DateTime @map("expires_on") @db.Date`
    ("last valid store-calendar day"); `usageLimit Int @map("usage_limit")` ("1–1,000,000");
    `perCustomerLimit Int @map("per_customer_limit")` ("1 … usage_limit"); `enabled Boolean
    @default(true)`; `version Int @default(1)`; `createdAt DateTime @default(now())
    @map("created_at")`; `updatedAt DateTime @updatedAt @map("updated_at")`; relations
    `orders Order[]`, `drafts CheckoutDraft[]`, `@@index([createdAt(sort: Desc)])`.
  - **`CouponAttemptFailure`** (`coupon_attempt_failures`): `id`, `userId` → `User`
    `onDelete: Cascade`, `createdAt`; `@@index([userId, createdAt])`. Back-relation on `User`.
  - **`CheckoutDraft`**: `couponId String? @map("coupon_id")` → `Coupon` `onDelete: SetNull`
    (doc: "set by applyCouponAction, cleared by Remove; saveDraft never touches it, research R5"),
    `@@index([couponId])`.
  - **`Order`**: `couponId String? @map("coupon_id")` → `Coupon` `onDelete: Restrict`;
    `couponCode String? @map("coupon_code")`; `couponKind CouponKind? @map("coupon_kind")`;
    `couponPercent Int? @map("coupon_percent")`; `couponAmountMinor Int?
    @map("coupon_amount_minor")`; `couponMaxDiscountMinor Int? @map("coupon_max_discount_minor")`;
    `discountMinor Int @default(0) @map("discount_minor")` ("0 … subtotal_minor");
    `@@index([couponId, status])`, `@@index([couponCode, placedAt(sort: Desc)])`. Change the
    `totalMinor` doc comment to "Subtotal − discount + delivery fee, minor units. CHECK >= 0 and
    CHECK orders_total_parts (specs/018-discount-coupons research R4)."
- [X] T002 Generate the migration with `npx prisma migrate dev --create-only --name discount_coupons`,
  append the hand-written SQL from data-model.md to
  `prisma/migrations/<ts>_discount_coupons/migration.sql`, and apply it with `npm run db:migrate`:
  - `coupons_code_format`: `"code" ~ '^[A-Z0-9-]{3,32}$'`
  - `coupons_kind_value`: `("kind" = 'PERCENTAGE' AND "percent" BETWEEN 1 AND 100 AND "amount_minor" IS NULL) OR ("kind" = 'FIXED_AMOUNT' AND "amount_minor" > 0 AND "percent" IS NULL AND "max_discount_minor" IS NULL)`
  - `coupons_max_discount_positive`: `"max_discount_minor" IS NULL OR "max_discount_minor" > 0`
  - `coupons_min_order_positive`: `"min_order_minor" IS NULL OR "min_order_minor" > 0`
  - `coupons_limits`: `"usage_limit" BETWEEN 1 AND 1000000 AND "per_customer_limit" BETWEEN 1 AND "usage_limit"`
  - drop `orders_total_positive`, add `orders_total_nonnegative`: `"total_minor" >= 0`
  - drop and re-add `orders_total_parts`: `"total_minor" = "subtotal_minor" - "discount_minor" + "delivery_fee_minor"`
  - `orders_discount_range`: `"discount_minor" BETWEEN 0 AND "subtotal_minor"`
  - `orders_coupon_complete`: `("coupon_id" IS NULL AND "coupon_code" IS NULL AND "coupon_kind" IS NULL AND "discount_minor" = 0) OR ("coupon_id" IS NOT NULL AND "coupon_code" IS NOT NULL AND "coupon_kind" IS NOT NULL)`
  Confirm the client in `generated/` was regenerated and that existing orders still satisfy every
  CHECK (they get `discount_minor = 0`).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The pure rules and their tests, the discount in `orderTotals`, the card minimum, the
shared coupon store, the discount row and the e2e helper.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] Create `src/lib/coupons/coupon-rules.ts` (pure, no Next or Prisma imports;
  research R1, R4, R9, R14; data-model.md "Pure rules"):
  - `COUPON_CODE_PATTERN = /^[A-Z0-9-]{3,32}$/` (kept in step with `coupons_code_format`),
    `COUPON_CODE_INPUT_MAX = 64`.
  - `normalizeCouponCode(raw: unknown): string | null`: string only, trim, `toLatinDigits` from
    `src/lib/catalog/price-input.ts` (Arabic-Indic and Eastern Arabic-Indic digits), upper case,
    then the pattern; otherwise null.
  - Type `CouponTerms = { kind: "PERCENTAGE" | "FIXED_AMOUNT"; percent: number | null;
    amountMinor: number | null; maxDiscountMinor: number | null }`.
  - `couponDiscountMinor({ coupon, subtotalMinor })`: percentage →
    `Math.floor((subtotalMinor * percent) / 100)` then `Math.min(…, maxDiscountMinor)` when set;
    fixed → `Math.min(amountMinor, subtotalMinor)`. Never negative, never above the subtotal; the
    delivery fee is never an input.
  - `evaluateCoupon({ coupon, subtotalMinor, today, totalUses, customerUses })` where `coupon` is
    `null` or the terms plus `enabled`, `expiresOn` (`IsoDate`), `usageLimit`, `perCustomerLimit`,
    `minOrderMinor`, and `today` is the store's `IsoDate`. Returns `{ ok: true, discountMinor }`
    or `{ ok: false, reason, minimumMinor?, shortfallMinor? }`, checking in this order:
    `invalid` (null or `enabled === false`), `expired` (`expiresOn < today`), `usedUp`
    (`totalUses >= usageLimit`), `alreadyUsed` (`customerUses >= perCustomerLimit`),
    `belowMinimum` (`subtotalMinor < minOrderMinor`, with `minimumMinor` and
    `shortfallMinor = minOrderMinor − subtotalMinor`).
  - `couponStatus({ enabled, expiresOn, usageLimit, uses, today })` → `"disabled" | "expired" |
    "usedUp" | "active"`, first match wins in that order.
  - `countsAsCouponUse({ status, paymentMethod, paymentStatus, paymentDeadline }, now)`: false
    when `status === "CANCELLED"`, false for an unpaid card order past its deadline
    (`paymentMethod === "CARD" && paymentStatus !== "PAID" && paymentDeadline !== null &&
    paymentDeadline < now`), true otherwise (research R2, FR-006).
  - `MAX_COUPON_FAILURES = 10`, `COUPON_FAILURE_WINDOW_MINUTES = 15`,
    `COUPON_FAILURE_RETENTION_HOURS = 24`, `decideCouponAttempt(recentFailures)` →
    `{ ok: true }` or `{ ok: false, error: "tooManyAttempts" }` (refuses at `>= 10`).
- [X] T004 [P] Create `tests/unit/coupon-rules.test.ts`: normalization (`" spring15 "` →
  `"SPRING15"`, Arabic letters `"عيد"` → null, `"ABC٣"` → `"ABC3"`, too short, too long, spaces
  inside → null); discount maths (15% of 12000 → 1800; 15% of 1005 → 150; 50% of 30000 with max
  10000 → 10000; 100% with no max → subtotal; fixed 2000 on 1500 → 1500); `evaluateCoupon`
  reasons and their order (a disabled and expired coupon is `invalid`; expired on the day after
  `expiresOn`, valid on the day itself; used up beats already used; minimum with shortfall);
  `couponStatus`; `countsAsCouponUse` (cancelled, overdue unpaid card, unpaid card within its
  deadline, paid card past the deadline, cash); `decideCouponAttempt` at 9 and 10.
- [X] T005 [P] Extend `orderTotals` in `src/lib/checkout/order-pricing.ts` (research R4): optional
  `discountMinor` (default 0) and a `discountMinor` field on `OrderTotals`;
  `totalMinor = subtotalMinor − discountMinor + deliveryFeeMinor`; throw `RangeError` when the
  discount isn't a safe integer in `0 … subtotalMinor`. Update the doc comment ("total: subtotal −
  discount + fee"). Keep every existing caller compiling (they pass no discount).
- [X] T006 [P] Extend `tests/unit/order-pricing.test.ts`: totals with a discount, a discount equal
  to the subtotal with a fee (total = fee), a zero total, and refusals for a negative discount and
  one above the subtotal.
- [X] T007 [P] Add to `src/lib/payments/payment-rules.ts` (research R10):
  `CARD_MINIMUM_MINOR: Readonly<Record<string, number>>` with the provider's published minimum
  charges. Check every value against Stripe's current minimum-charge-amount table before
  writing it (expected for example `USD: 50`, `EUR: 50`, `GBP: 30`, `AED: 200`), link that page in
  a code comment with the date checked, and leave out any currency the table doesn't list (the
  fallback below covers it). Then add `cardPaymentAllowed(totalMinor, currency)`: false at `totalMinor <= 0`, false below the
  table's value when the currency is listed, true otherwise.
- [X] T008 [P] Extend `tests/unit/payment-rules.test.ts` for `cardPaymentAllowed` (0, 49 and 50
  in USD; an unlisted currency at 1).
- [X] T009 [P] Create `src/lib/coupons/log.ts` (`logCouponEvent(event, fields)` with ids, codes
  and reasons only, the same shape as `src/lib/checkout/log.ts`) and
  `src/lib/coupons/action-state.ts` with `CouponFieldError = "format" | "invalid" | "expired" |
  "usedUp" | "alreadyUsed" | "belowMinimum"`, `CouponFormError = "tooManyAttempts" |
  "unexpected"`, `CouponActionState` exactly as in contracts/routes.md, `INITIAL_COUPON_STATE`
  and a `withCouponNonce` helper like `withNonce`.
- [X] T010 Create `src/lib/coupons/coupon-store.ts` (`import "server-only"`; research R2, R5):
  - `storeToday(now)`: `storeDateTime(now, env.STORE_TIME_ZONE).date` as `IsoDate`.
  - `findCouponByCode(code)` and `findCouponById(id, tx?)` selecting the evaluation fields.
  - `countCouponUses({ couponId, userId, now, tx? })` → `{ totalUses, customerUses }`: orders with
    this `couponId` matching the Prisma form of `countsAsCouponUse` — `status: { not: "CANCELLED" }`
    and `NOT: { paymentMethod: "CARD", paymentStatus: { not: "PAID" }, paymentDeadline: { lt: now } }`
    — and the same with `userId`. Every use count in the feature goes through this function.
  - `evaluateCouponById({ couponId, userId, subtotalMinor, now, tx? })` → the coupon (code and
    terms) plus the `evaluateCoupon` result, so the review page, the apply action and `placeOrder`
    share one path.
  - `setDraftCoupon({ userId, checkoutKey, couponId | null })` → `"ok" | "draftMissing"`
    (`updateMany` on `userId` and `checkoutKey`).
- [X] T011 [P] Add the discount row to `src/components/checkout/delivery-charges.tsx` (research
  R13): optional prop `discount?: { code: string; amountMinor: number } | null`; when set, a
  `<dt>`/`<dd>` pair between subtotal and delivery fee with `data-slot="charges-discount"`,
  label `cart.summary.discount` (`{code}` rendered in `<bdi dir="ltr">`), value
  `cart.summary.discountAmount` ("−{amount}", the amount through `Price`) in `text-success`.
  Add both keys to `messages/en.json` and `messages/ar.json`. With no discount the output is
  unchanged (SC-006).
- [X] T012 [P] Create `tests/e2e/helpers/coupons.ts`: `createCoupon(overrides)` inserting a coupon
  with Prisma (unique code per call such as `T` + random base36, default 10% off, expiry 30 days
  ahead, usage 1000, per customer 1, enabled) and returning its row; `updateCoupon(id, data)` for
  tests that expire, disable or exhaust a coupon directly; `couponOrders(code)` reading orders
  with that `coupon_code`.

**Checkpoint**: Rules tested, totals take a discount, helpers ready.

---

## Phase 3: User Story 1 - Apply a coupon code at checkout (Priority: P1) 🎯 MVP

**Goal**: A logged-in customer applies, replaces or removes one code on the order summary, sees the
discount, and places an order that keeps it; card payments charge the discounted total.

**Independent Test**: With a coupon inserted by `createCoupon`, apply it in lower case in `/en`
and `/ar`, replace it, remove it, apply it again and place the order by cash and by card; the
order page, the confirmation email and the payment page show the same discounted total.

### Tests for User Story 1

- [X] T013 [P] [US1] Create `tests/e2e/coupons-checkout.spec.ts` (fresh accounts, own codes, delivery
  fee 0 as reset by global setup): apply `" code "` in lower case → discount row and total;
  percentage maths on a known cart; fixed amount capped at the subtotal; replace (one row and the
  `replaced` notice); remove; the code survives a trip back to `/checkout`; place by cash → order
  page and "My orders" show the discount, the `.outbox/` confirmation email has the discount row
  (`waitForEmail`); place by card on the fake gateway → the amount on the test gateway page is the
  discounted total; a 100% coupon leaves a total of 0, card isn't offered, and the order is placed
  by cash with the "nothing to pay" wording; repeat the apply step on `/ar`; an axe check
  (`tests/e2e/helpers/axe.ts`) on the review page with a coupon applied.
- [X] T014 [P] [US1] Create `tests/e2e/coupons-fee.spec.ts` (sets a delivery fee with the
  existing delivery helper and restores it afterwards): the fee is never discounted, a fixed
  coupon above the subtotal leaves exactly the fee to pay, and a total below the card minimum
  hides card with the `cardUnavailableSmall` note. Add `coupons-fee` to `CATALOG_MUTATING` in
  `playwright.config.ts`.
- [X] T015 [P] [US1] Extend `tests/unit/order-rules.test.ts` for the reviewed-cart `coupon` field
  and `diffReviewedCoupon` (T016): same coupon and amount → null; different amount, removed,
  newly applying → change; and a coupon-only difference is not also reported as a line or price
  change.

### Implementation for User Story 1

- [X] T016 [US1] In `src/lib/checkout/order-rules.ts` (research R6): add
  `coupon: z.object({ couponId: z.string().min(1).max(64), discountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER) }).nullable()`
  to `reviewedCartSchema` (its `totalMinor` is now the discounted total), and the pure
  `diffReviewedCoupon(reviewed, live)` returning null when both are null or have the same id and
  amount, otherwise `"changed"` (or the live refusal reason when the live side is a refusal). A
  staff edit that leaves the id and amount the same is not a change (FR-012). Comparison order
  for `placeOrder` (research R6): run `diffReviewedCoupon` first; when it reports a change, return
  `couponChanged` and skip the total-only check of `diffReviewedCart` (call it with
  `totalMinor` omitted from the comparison, or compare only lines); otherwise call
  `diffReviewedCart` as before. Cover both paths in T015.
- [X] T017 [US1] In `src/lib/checkout/order-store.ts`: `readDraft` returns `couponId`; confirm
  `saveDraft` never writes `couponId` (research R5); add the coupon fields and `discountMinor` to
  `ORDER_SELECT` and `listOrders`.
- [X] T018 [US1] Create `src/lib/coupons/coupon-schemas.ts` with `applyCouponSchema`
  (`intent: z.enum(["apply", "remove"])`, `checkoutKey: z.uuid()`, `code: z.string().max(64)`
  optional for `remove`).
- [X] T019 [US1] Add `applyCouponAction` to `src/app/[locale]/checkout/actions.ts`, following
  contracts/routes.md "Server Action applyCouponAction" steps 1–4 and 6–8 (the attempt limit,
  step 5, and failure recording come in US2): session via `requireSessionFor`,
  `sweepOverduePayments("action", { userId })`, `applyCouponSchema`, `normalizeCouponCode` (null →
  `fieldError: "format"`), `findCouponByCode`, the live cart subtotal from `readCartRows` +
  `localizeCart` (a cart that needs attention redirects to `/cart`), `evaluateCouponById`; a
  refusal returns `{ status: "error", code, fieldError: reason, minimumMinor, shortfallMinor }`;
  success calls `setDraftCoupon` (`draftMissing` → redirect to `/checkout`), logs
  `coupon applied`, and redirects to `/checkout/review?coupon=applied` or `replaced` (when the
  draft had a different coupon). `remove` clears it and redirects with `coupon=removed`. Wrap
  unexpected errors like `placeOrderAction` (let redirects through).
- [X] T020 [US1] Create `src/components/checkout/coupon-form.tsx` (client; contracts/ui-coupons.md):
  `useActionState(applyCouponAction, INITIAL_COUPON_STATE)` with no `.bind()`; hidden `locale`,
  `checkoutKey`; labelled `Input` (`name="code"`, `dir="ltr"`, `autoCapitalize="characters"`,
  `autoComplete="off"`, `spellCheck={false}`, `maxLength={64}`, default value from the state's
  `code` so the typed code stays); "Apply" (`name="intent" value="apply"`) with pending state
  (`aria-busy`, disabled while pending); when a coupon is applied, the code and saving
  (`checkout.coupon.applied`) and a "Remove" button (`name="intent" value="remove"`, its own
  submit). Remount on `key={state.nonce}`. Render the `?coupon=` notice as a status line. Error
  rendering for every reason is completed in US2 (T031); here show the translated
  `checkout.coupon.errors.<fieldError>` under the input.
- [X] T021 [US1] Update `src/app/[locale]/checkout/review/page.tsx` (contracts/routes.md "checkout
  review page"): first call `sweepOverduePayments("render", { userId })`; read the `coupon` search param (`applied|replaced|removed`, else ignored); when
  the draft has `couponId`, `evaluateCouponById` with the live subtotal (read only, never write);
  a coupon below its minimum stays on the draft and simply gives no discount (spec US4 scenario 5);
  on success pass `discountMinor` to `orderTotals` and `discount` to `OrderSummary` →
  `DeliveryCharges`; put `coupon: { couponId, discountMinor }` (or null) into `reviewed`;
  compute `cardAllowed = cardPaymentAllowed(totals.totalMinor, env.STORE_CURRENCY)`; render
  `CouponForm` between `OrderSummary` and `PlaceOrderForm`. Thread `discount` through
  `src/components/checkout/order-summary.tsx`.
- [X] T022 [US1] Extend `placeOrder` in `src/lib/checkout/order-store.ts` (research R3, R6, R7;
  update the numbered doc comment and the lock order to "user → settings → slot → coupon →
  products"):
  - **Step 6a**, after the slot check: when `draft.couponId` is set, lock it with parameterized
    raw SQL `SELECT "id" FROM "coupons" WHERE "id" = ${draft.couponId} FOR UPDATE`, then
    `evaluateCouponById({ …, tx })` with the live subtotal.
  - Totals: `orderTotals` with the live discount (0 when the coupon doesn't apply).
  - **Step 7**: compare with `diffReviewedCoupon(reviewed.coupon, live)`; a difference returns
    `{ ok: false, error: "cartChanged", changes: { …, couponChanged } }`. A coupon that didn't
    apply at review and still doesn't places the order without a discount.
  - Refuse `paymentMethod === "CARD"` when `!cardPaymentAllowed(totals.totalMinor, currency)` with
    `{ ok: false, error: "cardNotAllowed" }`, before taking stock.
  - Create the order with `couponId`, `couponCode`, `couponKind`, `couponPercent`,
    `couponAmountMinor`, `couponMaxDiscountMinor` and `discountMinor` when the coupon applied.
  - Add `"cardNotAllowed"` and `couponChanged?: CouponFieldError | "changed"` to the result types.
- [X] T023 [US1] Update `placeOrderAction` in `src/app/[locale]/checkout/actions.ts`: log
  `coupon changed at placement` (user id, coupon id, reason) when `couponChanged` is set, then
  `refresh()` as for other `cartChanged` results; map `cardNotAllowed` to a form error. In
  `src/lib/checkout/action-state.ts` add `"cardNotAllowed"` to `CheckoutFormError` and
  `couponChanged` to the changes type.
- [X] T024 [US1] Update `src/components/checkout/place-order-form.tsx`: props `cardAllowed` and
  `cardUnavailableNote`; when card isn't allowed, show only the cash radio (checked) with the note;
  when the total is 0, use `checkout.payment.nothingDue` and `checkout.confirm.nothingDue`
  instead of the "pays {total}" texts (the review page passes them); show
  `checkout.errors.couponChanged.<reason>` for a `couponChanged` change and
  `checkout.errors.cardNotAllowed`.
- [X] T025 [P] [US1] Show the discount on order pages (FR-016): `src/lib/checkout/localize-order.ts`
  adds `discountMinor` and `couponCode` to the order and list views;
  `src/components/orders/order-confirmation.tsx` passes `discount` to `DeliveryCharges` (null
  when `couponCode` is null); `src/components/orders/order-list.tsx` adds the
  `orders.couponLine` line ("Coupon {code} · −{amount}") under the total when set.
- [X] T026 [P] [US1] Show the discount in the confirmation email: `src/lib/checkout/order-email-view.ts`
  reads `discountMinor` and `couponCode` (copied fields only);
  `src/lib/email/templates/order-confirmation.ts` adds an `email.order.discount` row
  ("Discount ({code})", code through `isolate()`, amount as "−" + formatted amount) between the
  subtotal and fee rows when the discount is above 0. Extend the existing order-email view unit
  test if there is one.
- [X] T027 [US1] Add the US1 message keys from contracts/ui-coupons.md to both message files:
  `checkout.coupon.{label,apply,applying,remove,applied,notice.applied,notice.replaced,notice.removed}`,
  `checkout.errors.couponChanged.{changed,invalid,expired,usedUp,alreadyUsed,belowMinimum}`,
  `checkout.errors.cardNotAllowed`, `checkout.payment.{cardUnavailableFree,cardUnavailableSmall,nothingDue}`,
  `checkout.confirm.nothingDue`, `orders.couponLine`, `email.order.discount`. Arabic wording is
  natural Arabic, not a word-for-word translation.

**Checkpoint**: Codes can be applied and orders keep the discount. Failures show a basic message.

---

## Phase 4: User Story 2 - Understand why a code does not work (Priority: P1)

**Goal**: Every failure has its own clear message, a coupon that stops applying is explained on
the summary, and code guessing is limited.

**Independent Test**: With expired, used-up, already-used, below-minimum and disabled coupons
inserted by the helper, applying each in `/en` and `/ar` gives its own message, keeps the typed
code and keeps an applied coupon; the 11th failure within 15 minutes says to try again later.

### Tests for User Story 2

- [X] T028 [P] [US2] Create `tests/e2e/coupons-failures.spec.ts`: unknown and disabled codes show
  the same "isn't valid" message; expired (`expiresOn` yesterday via `updateCoupon`); used up
  (usage limit 1 and an order by another account); already used (per customer 1 and an earlier
  order); below the minimum shows the minimum, the shortfall and "Continue shopping"; an empty or
  `"AB"` code shows the format error; an applied coupon stays applied after a failure; the typed
  code stays in the field; the error is linked by `aria-describedby`; 10 failed tries then an 11th
  with a valid code → `tooManyAttempts`; a coupon applied and then exhausted shows the
  `noLongerApplies` notice with no discount; a cart lowered below the minimum shows the notice and
  no discount, and raising it again brings the discount back without retyping; both languages.

### Implementation for User Story 2

- [X] T029 [US2] Add to `src/lib/coupons/coupon-store.ts` (research R9):
  `countRecentCouponFailures(userId, now)` (rows in the last `COUPON_FAILURE_WINDOW_MINUTES`) and
  `recordCouponFailure(userId, now)` (insert, then delete this user's rows older than
  `COUPON_FAILURE_RETENTION_HOURS`).
- [X] T030 [US2] In `applyCouponAction` (`src/app/[locale]/checkout/actions.ts`) add step 5
  (`decideCouponAttempt(await countRecentCouponFailures(…))` → `formError: "tooManyAttempts"`,
  code kept) and record a failure for every refusal from step 7 (not for `format`, not for
  `tooManyAttempts`); log `coupon refused` with the reason.
- [X] T031 [US2] Complete the errors in `src/components/checkout/coupon-form.tsx`: one message per
  `fieldError`; `belowMinimum` with `{minimum}` and `{shortfall}` through `formatStorePrice` and a
  "Continue shopping" `Link` to `/shop`; `formError` messages above the field; errors in a polite
  live region, the input with `aria-invalid` and `aria-describedby`; an applied coupon stays shown.
- [X] T032 [US2] Create `src/components/checkout/coupon-notice.tsx` and render it from the review
  page when the draft's coupon doesn't apply: an `Alert` with `checkout.coupon.noLongerApplies`
  (`{code}` in `<bdi dir="ltr">`, `{reason}` from the same reason wording, `belowMinimum` with the
  amounts) and the "Remove" control from `CouponForm`.
- [X] T033 [US2] Add the US2 keys to both message files:
  `checkout.coupon.errors.{format,invalid,expired,usedUp,alreadyUsed,belowMinimum,tooManyAttempts}`,
  `checkout.coupon.keepShopping`, `checkout.coupon.noLongerApplies`.

**Checkpoint**: US1 and US2 together give customers the full checkout experience.

---

## Phase 5: User Story 3 - Staff create, edit and disable coupons (Priority: P1)

**Goal**: Staff manage coupons in the admin panel and find the orders that used each one.

**Independent Test**: As staff in `/en` and `/ar`, create a percentage coupon with a maximum
discount and a fixed coupon with a minimum, get each validation error, edit one, disable and
enable it, try to change a used coupon's code, save a stale edit, and follow a use count to the
filtered order list; a customer is refused.

### Tests for User Story 3

- [X] T034 [P] [US3] Create `tests/e2e/coupons-admin.spec.ts` (`tests/e2e/helpers/admin.ts` for a
  staff account): create both kinds and see them in the list with the right status; the
  validation errors from contracts/routes.md "saveCouponAction" each keep the typed values;
  duplicate code in another case → `codeTaken`; edit the expiry date and limit; disable → a
  customer gets "isn't valid"; enable → works again; a coupon with an order refuses a code change
  (`lockedWhenUsed`); two tabs → the second save is `stale`; the use count link opens
  `/admin/orders?coupon=CODE` with that order, including a cancelled one; status filter and code
  search; a customer is sent home and a guest to log in from `/admin/coupons`; axe checks on the
  list and form.
- [X] T035 [P] [US3] Create `tests/unit/coupon-schemas.test.ts` for `couponInputSchema` (T036).

### Implementation for User Story 3

- [X] T036 [US3] Add `couponInputSchema` to `src/lib/coupons/coupon-schemas.ts` (contracts/routes.md
  table; research R11): `code` through `normalizeCouponCode` (`codeFormat`); `kind`
  `PERCENTAGE|FIXED_AMOUNT`; `percent` whole 1–100 for percentages (`percentRange`); `amount`
  through `parseMoneyInput(raw, currencyFractionDigits(env.STORE_CURRENCY))` > 0 for fixed
  (`amountRequired`, `amountFormat`); `maxDiscount` optional, percentage only, > 0
  (`maxDiscountPositive`), ignored for fixed; `minOrder` optional ≥ 0, blank or 0 → null
  (`minOrderFormat`); `expiresOn` a real `YYYY-MM-DD` (`isRealIsoDate`) not before today's store
  date (`expiryPast`) unless it equals the stored date on edit; `usageLimit` whole 1–1,000,000
  (`usageLimitRange`); `perCustomerLimit` whole 1 … `usageLimit` (`perCustomerRange`,
  `perCustomerAboveTotal`); `id` and `version` on edit. Also `couponListQuerySchema` (`status`,
  `q`, `page`; invalid values dropped).
- [X] T037 [US3] Create `src/lib/coupons/coupon-admin-store.ts` (`server-only`):
  `listCoupons({ status, q, page })` (25 a page, newest first, `q` as a code prefix, each row
  with its use count (the same rule as `countCouponUses`: not cancelled and not an overdue unpaid
  card order, grouped by `couponId`), and the derived status;
  filter by status in memory after counting, since coupons are few); `readCoupon(id)` with uses
  and `hasOrders` (any order, cancelled included); `createCoupon(input)` (unique violation →
  `codeTaken`); `updateCoupon(input)` as a guarded `updateMany` on `id` and `version` with
  `version: { increment: 1 }` (0 rows → `stale`; code or kind change when `hasOrders` →
  `lockedWhenUsed`); `setCouponEnabled({ id, version, enabled })` with the same guard.
- [X] T038 [US3] Create `src/app/[locale]/admin/coupons/actions.ts`: `saveCouponAction` and
  `setCouponEnabledAction`, each calling `authorizeAdminAction` first, validating with the schemas,
  returning `AdminActionState` via `withAdminNonce` with the typed values on errors and `stale`,
  logging with `src/lib/admin/log.ts` (admin id, coupon id), and redirecting to
  `/admin/coupons/{id}?notice=created|saved|enabled|disabled` on success.
- [X] T039 [P] [US3] Create `src/components/admin/admin-coupon-table.tsx` and
  `src/components/admin/coupon-list-filters.tsx` (contracts/ui-coupons.md): columns code, value
  (`admin.coupons.value.percentage|fixed`), maximum discount, minimum order (`admin.coupons.none`
  when null), expiry date (formatted with next-intl), uses (`admin.coupons.usesOf`, linked to
  `/admin/orders?coupon=CODE` with `PendingLinkIndicator`), per-customer limit, status `Badge`
  (active default, disabled `muted`, expired `warning`, usedUp `destructive-outline`); cards on
  phones, table from `md`; a GET filter form with status and code search; empty states.
- [X] T040 [P] [US3] Create `src/components/admin/coupon-form.tsx` (client) and
  `src/components/admin/coupon-enabled-form.tsx`: the fields from contracts/routes.md with native
  kind radios; with JavaScript the other kind's fields hide, without it both show; amount inputs
  use the currency's decimals; code and kind read-only with `admin.coupons.form.lockedWhenUsed`
  when the coupon has orders; hidden `id`, `version`, `locale`; field errors with
  `aria-describedby`; `SubmitButton` with pending state; remount on `key={state.nonce}`. The
  enabled form is one button (`intent=disable|enable`) with `id` and `version`.
- [X] T041 [US3] Create the pages `src/app/[locale]/admin/coupons/page.tsx`,
  `src/app/[locale]/admin/coupons/new/page.tsx` and `src/app/[locale]/admin/coupons/[id]/page.tsx`:
  dynamic, `requireAdmin(locale, returnPath)` first, then `sweepOverduePayments("render")` before
  any use count (like the admin orders list), `buildPageMetadata` with
  `noIndex: true` (and nofollow like the other admin pages), `AdminPageHeader`, notices through
  `AdminNotice`; an unknown id → `notFound()`. Add `{ href: "/admin/coupons", key: "coupons" }`
  after delivery in `src/components/admin/admin-nav.tsx`.
- [X] T042 [US3] Add the coupon filter to the admin order list (FR-019a, research R11):
  `orderListQuerySchema` in `src/lib/admin/order-status-rules.ts` takes `coupon` (through
  `normalizeCouponCode`, invalid → dropped); `listAdminOrders` in
  `src/lib/admin/order-admin-store.ts` filters `couponCode` and selects `couponCode` and
  `discountMinor`; `src/components/admin/order-list-filters.tsx` gets a "Coupon code" input and a
  removable chip; pagination links keep the filter.
- [X] T043 [P] [US3] Show the discount in `src/components/admin/admin-order-detail.tsx`
  (`DeliveryCharges` discount row) and `src/components/admin/admin-order-table.tsx` (the
  `orders.couponLine` line under the total).
- [X] T044 [US3] Add the US3 keys to both message files: `admin.nav.coupons`,
  `admin.coupons.*` (title, description, new, empty, emptyFiltered, columns, value, none, usesOf,
  status, filters, form, errors, enable, disable, notice) and `admin.orders.filters.coupon`, as
  listed in contracts/ui-coupons.md.

**Checkpoint**: All three P1 stories work; the store can run coupons end to end.

---

## Phase 6: User Story 4 - Coupon limits stay correct when orders are placed and cancelled (Priority: P2)

**Goal**: The last use goes to one customer only, cancellations give uses back, restores are
warned about, and a coupon changed before "Place order" never charges an unconfirmed amount.

**Independent Test**: With a coupon limited to 1 use, two customers place at once and exactly one
order gets it; cancelling that order (by the customer, by staff, or by payment expiry) lets
another customer use it; restoring the cancelled order shows the warning and counts it again.

### Tests for User Story 4

- [X] T045 [P] [US4] Create `tests/e2e/coupons-limits.spec.ts`: two accounts review the same
  usage-1 coupon, then both "Place order" posts are sent together (like
  `order-cancel-race.spec.ts`) → exactly one order with the coupon, the other summary shows
  `couponChanged.usedUp`; a customer cancel gives the use back; an unpaid card order expired
  through `GET /api/payments/expire` (bearer `CRON_SECRET`, with `payment_deadline` moved into the
  past) gives it back; a staff restore from Cancelled shows the `couponRestore.overTotal` warning
  and the list shows "2 of 1"; an unpaid card order with `payment_deadline` moved into the past
  but **not swept** (no expire call) no longer blocks another customer from the usage-1 coupon on
  apply or on "Place order"; disabling the coupon between review and "Place order" refuses the
  order with `couponChanged.invalid`; editing its percentage refuses with `couponChanged.changed`;
  lowering the cart below the minimum shows the `noLongerApplies` notice.
- [X] T046 [P] [US4] Extend `tests/unit/order-status-rules.test.ts` for `couponRestoreWarning` (T047).

### Implementation for User Story 4

- [X] T047 [US4] Add `couponRestoreWarning({ from, to, coupon, totalUses, customerUses, today })`
  to `src/lib/admin/order-status-rules.ts` (research R12): null unless `from === "CANCELLED"`,
  `to !== "CANCELLED"` and the order has a coupon; otherwise the first of `disabled`, `expired`,
  `overTotal` (`totalUses + 1 > usageLimit`), `overCustomer` (`customerUses + 1 >
  perCustomerLimit`), or null.
- [X] T048 [US4] In `src/app/[locale]/admin/orders/actions.ts`, the `intent=review` step loads the
  order's coupon and use counts (`countCouponUses` with `now`, so overdue unpaid card orders don't
  count) and returns `couponRestore: { code, reason }`
  next to the slot overflow warning; `src/components/admin/order-status-form.tsx` shows it in an
  `Alert` on the confirm step (the code in `<bdi dir="ltr">`). The confirm step never refuses.
- [X] T049 [US4] Add `admin.orders.couponRestore.{overTotal,overCustomer,expired,disabled}` to both
  message files.

**Checkpoint**: Limits hold under concurrency, cancellation and restore.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T050 [P] Create `tests/e2e/coupons-no-js.spec.ts` (`javaScriptEnabled: false`): apply,
  replace and remove a code and place an order; a failure shows its message with the typed code;
  as staff create, edit and disable a coupon and filter orders by coupon.
- [X] T051 [P] Check every new and changed screen on phones (375 px) and desktop in `/en` and `/ar`:
  no horizontal scroll, the discount row and minus sign read correctly right to left, codes stay
  left to right, admin cards and tables fit (constitution VII "equally good in both languages").
- [X] T052 [P] Confirm `npm run lint` (`eslint.config.mjs`) passes the no-hardcoded-text and
  `no-physical-direction-classes` rules and `messages-parity.test.ts` passes.
- [X] T053 Update CLAUDE.md: a **Discount coupons** paragraph in Project Overview (018) and a
  **Coupons** entry in Architecture (tables, derived status, uses counted from non-cancelled
  orders, the coupon lock in `placeOrder` and the new lock order, the draft's `coupon_id` and
  "reads never write", the reviewed-snapshot comparison, `orderTotals` with the discount and the
  relaxed total CHECKs, card minimum, attempt limit, admin pages and the order filter, the restore
  warning, files under `src/lib/coupons/`); add the folder to the folder list; remove "There are
  no coupons yet."
- [ ] T054 Run (per `package.json` scripts) `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; all must
  pass (stop any leftover server on port 3000 first). In the `npm run build` output confirm the
  catalog pages are still prerendered with a 5-minute revalidate.
- [ ] T055 Walk through `specs/018-discount-coupons/quickstart.md` scenarios 1–14 by hand.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none. T002 depends on T001.
- **Foundational (Phase 2)**: depends on Phase 1; blocks every story. T010 depends on T003.
- **US1 (Phase 3)**: depends on Phase 2.
- **US2 (Phase 4)**: depends on US1 (it extends `applyCouponAction` T019, `CouponForm` T020 and
  the review page T021).
- **US3 (Phase 5)**: depends only on Phase 2, so it can be built alongside US1. T043 needs T011.
- **US4 (Phase 6)**: depends on US1 (the coupon lock and comparison in T022); T048 changes the
  existing admin status action from 008, not US3's pages. Its e2e test also uses US2's notice
  (T032), so run it after US2.
- **Polish (Phase 7)**: after the stories you ship.

### Within each story

- Tests first, written to fail.
- Rules → store → action → components → page → messages.
- `src/app/[locale]/checkout/actions.ts`, `src/lib/checkout/order-store.ts`,
  `src/lib/coupons/coupon-store.ts`, `coupon-schemas.ts` and the message files are shared:
  tasks that touch them must not run at the same time.

### Parallel opportunities

- Phase 2: T003–T009, T011 and T012 are all different files; T010 follows T003.
- US1: T013, T014, T015 together; then T025 and T026 alongside T022–T024.
- US3: T034 and T035 together; T039, T040 and T043 together once T036–T038 exist.
- After Phase 2, US1 and US3 can be built side by side.

---

## Parallel Example: User Story 3

```bash
Task: "Create admin-coupon-table.tsx and coupon-list-filters.tsx (T039)"
Task: "Create the admin coupon-form.tsx and coupon-enabled-form.tsx (T040)"
Task: "Show the discount in admin-order-detail.tsx and admin-order-table.tsx (T043)"
```

---

## Implementation Strategy

### MVP first

1. Phases 1–2.
2. US1 → US2 → US3. All three are P1: US1 and US2 give customers working codes with clear
   messages, and US3 lets staff create them. Validate each with its independent test.
3. Ship the three P1 stories together; US4's guarantees (the coupon lock) already ship with US1,
   and US4 adds the restore warning and the tests that prove them.

### Incremental delivery

1. Setup + Foundational → schema, rules and totals ready (no visible change).
2. + US1 → codes apply at checkout (coupons inserted by staff in the database).
3. + US2 → every failure explained, guessing limited.
4. + US3 → staff manage coupons in the admin panel (MVP complete).
5. + US4 → restore warning and the concurrency and cancellation tests.

---

## Notes

- [P] tasks touch different files and have no dependency on unfinished tasks.
- Commit after each task or logical group with Conventional Commits (`feat:`, `test:`, `docs:`).
- The discount is always recomputed on the server; the reviewed snapshot is only compared.
- Orders without a coupon must render exactly as before (SC-006); check one in every changed view.
