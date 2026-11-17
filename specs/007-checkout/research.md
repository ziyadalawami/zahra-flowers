# Research: Checkout with Cash on Delivery

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-16

Each entry records a decision, why it was chosen, and what else was considered. Code comments
cite these as `007 research R{n}`.

## R1. Checkout steps and where the entered details live

**Decision**: Two pages plus a server-side draft.

- `/checkout` shows the details form. Submitting it validates on the server, saves the details
  as the customer's **checkout draft** (one row per user, table `checkout_drafts`), and redirects
  to `/checkout/review`.
- `/checkout/review` reads the draft and the live cart and shows the summary with the
  cash-on-delivery confirmation and "Place order". "Edit details" is a plain link back to
  `/checkout`, which pre-fills the form from the draft.
- Placing the order deletes the draft in the same transaction. Drafts expire 24 hours after their
  last change: reads ignore older drafts, and saving a draft deletes a bounded batch of expired ones,
  as the cart does for stale guest carts (006 research R4).

**Rationale**:
- The steps work without JavaScript: a form post and a redirect, nothing kept only in the
  browser (FR-030).
- "Edit details" keeps everything (FR-014), reloading the summary works, and switching language
  on the review page re-renders the same summary in the other language (spec edge case).
- The order can only be placed from details the server has already validated and stored. The
  final form carries only a key, a snapshot of the reviewed lines and the confirmation box.

**Alternatives considered**:
- *Carry every field through the review page as hidden inputs*: no table, but a language switch
  or reload loses everything, and every field has to be validated twice.
- *An encrypted cookie holding the draft*: keeps recipient data out of the database before the
  order exists, but needs hand-rolled encryption and key rotation, and cookies are capped at
  4 KB, which the longest addresses plus a gift message can approach. The 24-hour expiry limits
  how long a draft's personal data is kept.
- *A single page with the form and summary side by side*: the spec requires reviewing a summary
  before confirming, and on a phone the summary would sit below a long form.

## R2. Store time zone and the same-day cut-off

**Decision**:
- New required environment variable `STORE_TIME_ZONE`, an IANA zone name (for example
  `Asia/Riyadh`), validated in `src/lib/env.ts` by constructing an `Intl.DateTimeFormat` with it.
  It has no default: a wrong zone silently moves the cut-off, so a missing value must fail at
  start.
- The cut-off is a constant, `SAME_DAY_CUTOFF_HOUR = 14`, in `src/lib/checkout/delivery-date.ts`
  (the "one store setting" of FR-011), next to `MAX_DELIVERY_DAYS_AHEAD = 60`.
- `deliveryWindow(now: Date, timeZone: string)` is a pure function. It reads the store's local
  date and hour with `Intl.DateTimeFormat(…, { timeZone }).formatToParts`, and returns
  `{ today, earliest, latest, sameDayOpen }` as ISO calendar dates (`YYYY-MM-DD`). Day arithmetic
  uses `Date.UTC` on the calendar date only, so daylight-saving changes cannot shift a day.
- Delivery dates are stored as a calendar date (`@db.Date`), never as an instant.

**Rationale**: FR-011 requires the store's clock, not the device's. Keeping the logic pure, with
`now` passed in, lets unit tests cover 13:59, 14:00, midnight, month ends, leap days and DST
changes without mocking the clock (constitution IV).

**Alternatives considered**:
- *`Temporal`*: the right tool, but not available without a flag in Node 24, and a polyfill is a
  new dependency.
- *A configurable cut-off env var*: no requirement asks for it, and a constant is simpler to test.
  It can become a setting later without changing callers.
- *Defaulting to `UTC`*: every deployment outside UTC would get a wrong cut-off with no error.

## R3. The date picker

**Decision**: Use react-day-picker **10.0.2** (pinned exactly), through a shadcn-style
`src/components/ui/calendar.tsx` wrapper themed with our tokens. It adds `date-fns` and
`@date-fns/tz`, which react-day-picker declares as dependencies.

- The calendar gets the page's locale (`date-fns/locale` `enUS` / `ar`), `dir` from
  `getDirection`, `disabled={{ before: earliest, after: latest }}`, `startMonth`/`endMonth` limited
  to the window, and Western digits in both languages, matching `Price` and the rest of the site
  (`numberingSystem: "latn"`).
- It opens in a Radix Popover from a button that shows the chosen date. A hidden input
  `deliveryDate` carries the `YYYY-MM-DD` value.
- **Without JavaScript**: the server renders a native `<input type="date" name="deliveryDate"
  min max>`, and the client component swaps it for the picker after hydration. Both send the
  same field, and the server checks the range either way (FR-012, FR-030).
- react-day-picker 10's API differs from the v9 API that the shadcn Calendar template targets.
  Read the version's documentation before writing the wrapper.
- **Checked against 10.0.2 (T001)**:
  - `DayPicker` props: `mode="single"`, `selected`, `onSelect`, `locale` (from
    `react-day-picker/locale`: `enUS`, and `ar`, which already carries Arabic aria labels), `dir`,
    `lang`, `numerals` (`"latn"` is the default), `disabled` (a `Matcher` such as
    `{ before: Date }` / `{ after: Date }`), `startMonth`/`endMonth`, `defaultMonth`, `labels`,
    `classNames` and `components` (`Chevron` gets `orientation: "left" | "right" | "up" | "down"`).
  - `classNames` keys come from the `UI`/`DayFlag`/`SelectionState` enums: `root`, `months`,
    `month`, `month_caption`, `caption_label`, `nav`, `button_previous`, `button_next`,
    `month_grid`, `weekdays`, `weekday`, `weeks`, `week`, `day`, `day_button`, `selected`,
    `today`, `outside`, `disabled`, `hidden`, `focused`, `chevron`.
  - Label creators: `labelNext(month)`, `labelPrevious(month)`, `labelDayButton(date, modifiers)`.
  - A stylesheet is optional (`react-day-picker/style.css`). We don't import it and style through
    `classNames` with theme tokens.
  - The package README now names `@daypicker/react` as the preferred package name for new projects,
    but it is the same API. We keep `react-day-picker`, as planned.

**Rationale**: FR-010 asks for a keyboard- and screen-reader-usable calendar in both languages and
directions, with unavailable days announced. react-day-picker implements the WAI-ARIA date grid
(arrow, Page Up/Down and Home/End keys, `aria-disabled` days), supports RTL and locales, and is what
shadcn/ui's Calendar is built on (constitution VII asks for shadcn/ui components). Version 10.0.2
was released on 2026-09-30, more than two weeks ago.

**Alternatives considered**:
- *Native `<input type="date">` only*: no new dependency, but its language follows the browser,
  not the page, so an Arabic page can show an English calendar. Its disabled days aren't
  announced consistently, and it can't show the cut-off hint next to the days. It is kept as the
  no-JavaScript fallback.
- *A hand-built calendar grid*: no dependency, but about 300 lines of focus management and ARIA
  that would need their own tests, for a solved problem.

## R4. Order numbers

**Decision**: 8 random characters from Crockford's Base32 alphabet without `I`, `L`, `O`, `U`
(`0-9A-HJKMNP-TV-Z`, 32 symbols, 40 bits). They are generated with `crypto.randomInt` and stored
uppercase without separators in `orders.order_number` (unique). They are shown as two groups of
four (`K7MQ-4T9D`), with `dir="ltr"`, in Western digits in both languages. The URL uses the stored
form: `/orders/K7MQ4T9D`. A unique-constraint collision retries up to 3 times.

**Rationale**: Short, easy to read aloud (no 0/O or 1/I/L confusion), and not derivable from
another order (FR-022). With 2^40 possibilities, collisions are negligible at this store's volume,
and guessing a URL gets only a "not found" page, because pages check the owner (FR-024).

**Alternatives considered**:
- *A sequence (`#1042`)*: guessable, and reveals sales volume.
- *A UUID*: unique, but can't be read aloud to a courier.
- *Date-prefixed numbers (`20261116-XXXX`)*: longer, and they reveal when an order was placed.

## R5. Placing the order: one transaction, locking, idempotency

**Decision**: `placeOrder` in `src/lib/checkout/order-store.ts` runs one interactive Prisma
transaction:

1. `SELECT id FROM users WHERE id = $1 FOR UPDATE` (parameterized `$queryRaw`). This serializes
   all placements by one customer, so two tabs can't both pass the limits or both empty the cart.
2. If an order with this `checkoutKey` already exists for the user, return it: the request is a
   repeat (FR-020).
3. Load the draft: missing or expired means `draftMissing`.
4. Check the delivery date against `deliveryWindow(now)` (FR-012).
5. Count the user's `PENDING` orders and their orders with `placedOnStoreDate = today`
   (FR-020a).
6. Read the live cart lines with current prices and compare them with the reviewed snapshot
   (R6): any difference means `cartChanged`, and nothing is written.
7. Create the order and its items with the snapshot names and prices, delete the cart's items,
   and delete the draft.

`checkoutKey` is a random UUID created with the draft and kept across edits. It reaches the
review form as a hidden field and is stored as the order's unique `checkout_key`. A replay finds
the existing order and redirects to its confirmation page.

**Rationale**: FR-019 requires all or nothing; FR-020 and SC-004 require exactly one order under
double submission; SC-005a requires the limits to hold under concurrency. A customer has one draft,
and saving it again keeps its `checkoutKey`, so two tabs placing at once share a key: the second
finds the first's order (step 2). The user-row lock is the safety net that makes the key check, the
limit counts and the cart read happen one placement at a time. It works even when the cart has no
row and costs nothing without contention.

**Alternatives considered**:
- *`SERIALIZABLE` isolation*: also correct, but conflicts surface as retryable errors the code
  would have to loop on, and it affects the cart tables too.
- *A unique index for idempotency only*: stops double creation, but not two different drafts
  from two tabs going over the limits at the same moment.

## R6. Detecting a changed cart

**Decision**: The review form carries a hidden `reviewedLines` field: JSON of at most 50
`{ slug, quantity, unitPriceMinor }` entries in cart order, plus the reviewed `totalMinor`. When
the order is placed, the server parses it with Zod and compares it with the live cart, using a
pure function `diffReviewedCart(reviewed, live)`. That function returns `removed`, `added`,
`quantityChanged` and `priceChanged` product lists, or `null` when they match. A mismatch
returns `cartChanged` with the localized product names in each group, calls `refresh()`, and the
review page re-renders with the current cart and an unticked box.

The snapshot is only ever compared, never used for prices. A tampered snapshot can only make
placement fail, never change what is charged (constitution II).

**Rationale**: FR-018 asks for "a notice of what changed", and FR-015a ties the confirmation to
the total being ordered: if the total differs, the snapshot differs.

**Alternatives considered**:
- *A hash of the reviewed cart*: detects a change but can't say what changed.
- *Storing the snapshot in the draft when the review page renders*: then a GET request writes,
  and two open review tabs would overwrite each other's snapshot.

## R7. Login gate and return path

**Decision**:
- `/checkout`, `/checkout/review` and `/orders` call `requireCustomer(locale, returnPath)` in
  `src/lib/checkout/access.ts`. Without a session, it redirects to
  `/{locale}/login?next=/{locale}/checkout&reason=checkout` (`reason=orders` for `/orders`).
- The login page reads `reason` (allowlisted enum, otherwise ignored) and shows a short note above
  the form. The existing `returnPathSchema` / `safeReturnPath` already allow `/en/checkout` and
  `/ar/checkout`.
- The cart's "Checkout" button links to `/checkout` for everyone, so guests take the same path,
  and the login action's existing guest-cart merge applies (FR-002).
- `/orders/{orderNumber}` calls `notFound()` when there is no session or the order belongs to
  someone else (FR-024: don't reveal whether it exists).
- Both Server Actions re-check the session. Without one they `redirect()` to the same login URL,
  which works with and without JavaScript (spec US2 scenario 4).

**Rationale**: Reuses 002's return path handling, which is already tested against open
redirects. A Server Action redirect is a 303 for a no-JavaScript post and a client navigation
otherwise.

**Alternatives considered**: *Checking the session in `proxy.ts`*: the proxy only does locale
routing today, and the pages need the session anyway to load the user's cart.

## R8. Input rules

**Decision**: `src/lib/checkout/checkout-schema.ts` (pure Zod, no Next or Prisma imports) defines
`checkoutDetailsSchema`. Each error is a translation key under `checkout.errors`.

- Every text field: CRLF → LF, trim, then a length check in Unicode code points (`[...value]`),
  so an emoji or an Arabic letter counts once on both the server and the client counter. Limits:
  recipient name 100, street 200, area 100, city 100, notes 300, gift message 250 (FR-008).
- Name, street and city are single-line: line breaks are rejected. Notes and the gift message
  keep line breaks. A gift message that is empty after trimming is stored as `null` (US4
  scenario 4).
- Phone: `toLatinDigits` (from `price-input.ts`), remove spaces, dashes and the Unicode
  directional marks that copy-paste can add, then match `^\+?\d{7,15}$`. The normalized form is
  stored (FR-007).
- `deliveryDate`: `^\d{4}-\d{2}-\d{2}$` and a real calendar date. The window check is separate
  (R2), because the window depends on the current time.
- `recipientIsBuyer`: a checkbox. When it is ticked and the name is empty, the server fills in the
  account name, so the option works without JavaScript (FR-006). With JavaScript, ticking it fills
  the name field immediately, and the customer can still edit it.
- `codConfirmed` (review form): must be `"on"`; otherwise `confirmationRequired` (FR-015a).

**Rationale**: One schema used by the action and the unit tests. Messages are keys, as in
`src/lib/auth/schemas.ts`.

## R9. Data model choices

**Decision** (details in [data-model.md](./data-model.md)):

- **Enums**: `OrderStatus { PENDING, DELIVERED, CANCELLED }` and `PaymentMethod { CASH_ON_DELIVERY }`.
  Code sets only `PENDING`. `DELIVERED` and `CANCELLED` exist because staff must move orders out of
  `PENDING` in the database until order management exists (spec Assumptions); otherwise a customer
  at the 5-pending limit could never order again. Later features add values in a migration
  (constitution V: extensible, no speculative values).
- **Line snapshots**: each order item stores `nameEn`, `nameAr`, `unitPriceMinor` and `quantity`,
  plus `productId` with `ON DELETE SET NULL` (FR-027). Nothing else is copied: no slug, and no
  order locale, because nothing in this feature reads them (constitution V); a later feature that
  needs them (for example order emails) adds them. Photos are read through the
  product while it still exists; a deleted product's line shows its name without a photo.
- **Currency**: `orders.currency` stores `STORE_CURRENCY` at placement time. Amounts mean nothing
  without it, and if the store ever changes currency, old orders still display correctly.
  `Price` gets an optional `currency` prop for this, defaulting to the store currency.
- **Store date**: `orders.placed_on_store_date` (`DATE`) is the store's calendar day when the
  order was placed, so the daily limit is an equality check instead of a time-zone range
  calculation.
- **Owner**: `orders.user_id` with `ON DELETE RESTRICT`. Orders are business records, and the store
  has no account deletion. A future account-deletion feature must decide whether to anonymize
  orders or keep them.
- **CHECK constraints** (hand-written in the migration): `total_minor > 0`; `quantity BETWEEN 1 AND
  10`; `unit_price_minor > 0`; `order_number ~ '^[0-9A-HJKMNP-TV-Z]{8}$'`.
- **Totals**: the order total is computed with 006's `cartTotalMinor` (one place for price math,
  constitution V) and stored. Item totals are derived, not stored.

## R10. Header count, cart page and account menu

**Decision**:
- The cart summary gains a "Checkout" link button (`Button asChild` + `Link` to `/checkout`), with
  a `PendingLinkIndicator`. Spec 006's "no checkout button" rule is replaced by 007 FR-003.
- The order confirmation page renders a small client component, `CartCountReset`, that calls
  `useCart().setTotalQuantity(0)` on mount. That clears the header badge after the redirect, since
  `CartProvider` only refetches on user changes, back/forward and tab visibility.
- The desktop account menu and the phone menu's account section gain a "My orders" link
  (`/orders`) above "Log out". `/orders` is not added to `NAV_ITEMS`.

## R11. Loading states and no-JavaScript behaviour

**Decision**: No `loading.tsx` on the checkout or order routes, for the reason in 004 research R15
and 006 research R13: streamed content would never appear without JavaScript. Instead:
- Every link into a checkout or order page shows `PendingLinkIndicator` while the next page
  loads (constitution III): the cart's Checkout link, the "My orders" links in both menus,
  "Edit details" on the review page, each order card on "My orders", the "My orders" link on the
  order page, and the links to `/checkout` and `/orders` in error alerts and limit notices.
- "Continue to summary" and "Place order" use `useFormStatus` pending states and are disabled
  while pending (FR-021).
- Forms send the locale as a hidden field and pass the action straight to `useActionState`. No
  `.bind()` (see CLAUDE.md "Cart").

## R12. Logging and personal data

**Decision**: `src/lib/checkout/log.ts` writes one JSON line per event (`order placed`, `order
refused` with the reason key, `unexpected error`), carrying only `userId`, `orderId` and
`orderNumber`. It never includes names, phones, addresses or gift messages (FR-032). Errors are
logged through `describeError`, which records the error's name and code, not values.

## R13. Testing approach

**Decision**:
- **Unit (Vitest)**:
  - `delivery-date.test.ts`: window around the cut-off, midnight, month and year ends, leap day,
    DST changes in a zone that has them, out-of-range dates.
  - `checkout-schema.test.ts`: every field's limits, trimming, line breaks, phone normalization
    with Arabic-Indic digits and marks, the gift message counted in code points.
  - `order-rules.test.ts`: order number alphabet, format and grouping; `diffReviewedCart` for every
    kind of change; the limit decision; order totals using `cartTotalMinor`.
- **Integration through e2e** (Playwright, real database):
  - `checkout.spec.ts`: the happy path in English and Arabic, edit and back, gift message, axe
    checks.
  - `checkout-access.spec.ts`: guest redirect, then login, then back to checkout with the merged
    cart; session expiry; another customer's order shows not found.
  - `checkout-no-js.spec.ts`: `javaScriptEnabled: false`.
  - `checkout-guards.spec.ts`: double submit, cart changed in another tab, empty cart, missing
    confirmation box.
  - `checkout-limits.spec.ts`: orders created through the database helper; a parallel placement
    from two pages.
  - `orders.spec.ts`: "My orders" list, empty state, account menu link.
- The e2e tests compute the expected earliest date with the same `deliveryWindow` function and
  the `STORE_TIME_ZONE` that Playwright passes to the server, so they pass at any time of day.
  Cut-off edge cases are unit-tested, because e2e can't move the server's clock.
