---

description: "Task list for the basic admin panel (008)"
---

# Tasks: Basic Admin Panel

**Input**: Design documents from `specs/008-admin-panel/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R18), data-model.md, contracts/routes.md,
contracts/ui-admin.md, quickstart.md

**Tests**: Requested. FR-028 and constitution Principle IV require automated tests for access
checks, product input validation (including price conversion and the care-tips rule) and order
status changes; plan.md and research R18 list the unit and e2e files. Within each story, write the
tests first and see them fail before implementing.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its
own. US1 (access) is the gate for every other story, so its shared mechanism (role column,
`adminAccess`, `requireAdmin`, `authorizeAdminAction`, panel layout) is in Phase 2.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US6)
- Paths are from the repository root (single Next.js app, see plan.md "Project Structure")

## Rules that apply to every task

Read these before starting; tasks don't repeat them.

- Read the relevant guide in `node_modules/next/dist/docs/` before using a Next.js API (AGENTS.md),
  in particular for `updateTag`, `revalidatePath`, `serverActions.bodySizeLimit`, route handlers
  and Server Actions.
- Pages follow the CLAUDE.md page pattern: `resolveLocale(params)`, `getTranslations`,
  `generateMetadata` with `buildPageMetadata({ …, noIndex: true })`. `params`/`searchParams` are
  Promises. No `loading.tsx` anywhere under `src/app/[locale]/admin/` (research R16).
- Every admin page calls `requireAdmin` first; every admin Server Action calls
  `authorizeAdminAction` first (research R2). The admin layout does no checks.
- Server Actions are passed straight to `useActionState` (never `.bind()`), receive a hidden
  `locale` field, validate everything with Zod, and return an `AdminActionState` stamped with a
  nonce. Field errors are translation keys under `admin.errors.*` (or the namespace the task
  names); `values` echoes everything typed (FR-009).
- Every new user-facing string goes in **both** `messages/en.json` and `messages/ar.json`; numbers
  in messages are ICU arguments. No literal text, `aria-label`, `alt`, `title` or `placeholder` in
  `.tsx` files.
- Logical Tailwind utilities only (`ms-`, `pe-`, `start-`, `text-start` …); directional icons get
  `rtl:-scale-x-100`. Order numbers, slugs, typed prices and emails are `dir="ltr"`. Product data
  inputs carry `lang`/`dir` of their data language (Arabic `lang="ar" dir="rtl"`, English
  `lang="en" dir="ltr"`) whatever the panel's language.
- Checkboxes, radios and selects are **native** elements styled with theme tokens, not Radix
  `Checkbox`/`Select`/`RadioGroup` (research R16). Text fields use `Input`, `Textarea`, `Label`
  from `src/components/ui/`.
- Submit buttons show a pending state with `useFormStatus`; links into admin pages show
  `PendingLinkIndicator` (`src/components/layout/pending-link-indicator.tsx`).
- Navigation helpers come from `@/i18n/navigation`. Money is shown only through the `Price`
  component; dates and numbers through next-intl formatters.
- Logs go through `src/lib/admin/log.ts` and carry ids and order numbers only (FR-027).
- Lucide icons at `strokeWidth={1.25}`; transitions 150–200 ms.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, config and test-runner layout the feature needs.

- [ ] T001 Add `"sharp": "0.35.5"` (exact, no caret) to `dependencies` in `package.json`, and the scripts `"admin:grant": "tsx scripts/admin-role.ts grant"` and `"admin:revoke": "tsx scripts/admin-role.ts revoke"`; run `npm install` and confirm `node_modules/sharp/package.json` reports 0.35.5 and that `package-lock.json` gains no other new package (research R5)
- [ ] T002 [P] Set `experimental.serverActions.bodySizeLimit: "11mb"` in `next.config.ts`, keeping the existing `turbopackFileSystemCacheForDev: false` entry and its comment; add a comment citing 008 research R6 (10 MB photo + form fields)
- [ ] T003 [P] In `playwright.config.ts`, rename the `cart-limits` project to `catalog-mutating` with `testMatch: /(cart-limits|admin-products|admin-catalog-text|admin-no-js)\.spec\.ts/`, still `dependencies: ["chromium"]`, and make the `chromium` project's `testIgnore` use the same regex; update the comment above it to say these specs change the catalog and run serially after all others (research R18)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, shared limits, the admin access mechanism, action state, logging,
revalidation and the panel shell. Every story depends on this phase.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Schema and migration

- [ ] T004 Update `prisma/schema.prisma` (data-model.md "Changed models"/"New models"):
  - `User`: `isAdmin Boolean @default(false) @map("is_admin")`; relations `photoUploads PhotoFile[]`, `orderStatusChanges OrderStatusChange[]`
  - `Product`: `version Int @default(1)`
  - `ProductImage`: `fileId String? @unique @map("file_id")` with relation to `PhotoFile` `onDelete: Restrict`; `path` unchanged
  - `Order`: `@@index([placedAt(sort: Desc)])`, `@@index([status, placedAt(sort: Desc)])`, relation `statusChanges OrderStatusChange[]`
  - new `PhotoFile` → `@@map("photo_files")`: `id String @id @default(cuid())`, `bytes Bytes`, `byteSize Int @map("byte_size")`, `width Int`, `height Int`, `createdById String? @map("created_by_id")` (FK users, `onDelete: SetNull`), `createdAt DateTime @default(now()) @map("created_at")`, back-relation `productImage ProductImage?`; `@@index([createdAt])`, `@@index([createdById, createdAt])`
  - new `OrderStatusChange` → `@@map("order_status_changes")`: `id String @id @default(cuid())`, `orderId String @map("order_id")` (FK orders, `onDelete: Cascade`), `fromStatus OrderStatus @map("from_status")`, `toStatus OrderStatus @map("to_status")`, `changedById String? @map("changed_by_id")` (FK users, `onDelete: SetNull`), `changedAt DateTime @default(now()) @map("changed_at")`; `@@index([orderId, changedAt(sort: Desc)])`
  - change the `OrderStatus` comment from "Staff move orders … directly in the database" to "Admins change it in the admin panel (008)"
- [ ] T005 Create the migration with `npx prisma migrate dev --create-only --name admin_panel` (its folder must sort after `20261117120000_occasion_new_home`), then append hand-written CHECKs to `prisma/migrations/<timestamp>_admin_panel/migration.sql`: `product_images`: `CHECK (file_id IS NULL OR path = '/media/products/' || file_id || '.jpg')`; `photo_files`: `CHECK (byte_size > 0 AND byte_size <= 10485760)`, `CHECK (width >= 800)`, `CHECK (height >= 1000)`; `order_status_changes`: `CHECK (from_status <> to_status)`. Confirm the `file_id` FK is `ON DELETE RESTRICT`, then run `npm run db:migrate`

### Shared catalog limits and content rules

- [ ] T006 [P] Create `src/lib/catalog/catalog-limits.ts` (pure, UPPER_SNAKE_CASE constants, research R15): category/occasion name max 50, occasion description max 300, product name max 100, product description max 2000, meaning max 300, care tip max 200, care tips 1–6, photo alt max 150, photos 2–8, lifespan 1–999, slug 3–80; make `src/lib/catalog/product-schema.ts` (seed schemas) read its limits from it, re-exporting `MIN_PRODUCT_IMAGES`/`MAX_CARE_TIPS` from the new constants so existing imports keep working
- [ ] T007 Extend (after T006, whose limits it imports) `tests/unit/catalog-seed.test.ts` to assert every category and occasion in `prisma/seed-data/` fits the new limits (names ≤ 50, occasion descriptions ≤ 300); run it and fix nothing in the data unless it fails
- [ ] T008 [P] Move the religious-occasion word lists (`ENGLISH_FORBIDDEN`, `ARABIC_FORBIDDEN`, the English regex and the Arabic `normalizeSearchText` matching) from `tests/unit/content-rules.test.ts` into a new pure module `src/lib/catalog/content-rules.ts` exporting `findReligiousTerm(text: string): string | null`; make the test import from it, keep its existing assertions, and add direct cases for `findReligiousTerm` ("Christmas", an Arabic term, a clean string)

### Access mechanism (FR-001–FR-003a, research R1, R2)

- [ ] T009 [P] Write `tests/unit/admin-access.test.ts` for `adminAccess({ session, now })`: no session → `login`; non-admin → `home` (even with an old session); admin with `session.createdAt` exactly 12 h before `now` → `ok`; 12 h + 1 ms → `reauth`; fresh admin → `ok`. Run it and see it fail
- [ ] T010 [P] Create `src/lib/admin/access-rules.ts` (pure): `ADMIN_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000`, type `AdminAccess = "ok" | "login" | "home" | "reauth"`, and `adminAccess({ session, now })` checking in the order login → home → reauth → ok, where `session` is `{ user: { isAdmin: boolean }, session: { createdAt: Date } } | null`; make T009 pass
- [ ] T011 Add `isAdmin: { type: "boolean", required: false, defaultValue: false, input: false }` to `user.additionalFields` in `src/lib/auth/auth.ts` (comment: research R1, set only by `scripts/admin-role.ts`); add `isAdmin: boolean` to `PublicSession.user` in `src/lib/auth/public-session.ts` and copy it in `toPublicSession` (a non-boolean value becomes `false`); check `src/app/api/auth/[...all]/route.ts` still serves only `get-session` and `sign-out`, and update any unit test of `toPublicSession` for the new field
- [ ] T012 Create `src/lib/admin/access.ts` (`import "server-only"`):
  - `adminLoginHref(locale, returnPath, reason: "admin" | "adminReauth")` → `{ pathname: "/login", query: { next: "/{locale}{returnPath}", reason } }` (same shape as `loginHref` in `src/lib/checkout/access.ts`)
  - `returnPath` is the page's own path plus its validated query string (for example `/admin/orders?status=PENDING&page=2`, rebuilt from the parsed query, never raw), so the admin comes back to the exact view after logging in (spec US1-5)
  - `requireAdmin(locale, returnPath)`: reads `getSession()` from `src/lib/auth/session.ts`, calls `adminAccess` with `new Date()`; `login` → redirect to `adminLoginHref(…, "admin")`, `reauth` → `adminLoginHref(…, "adminReauth")`, `home` → redirect to `/` in the locale; `ok` returns the session (with `user.id`)
  - `authorizeAdminAction(locale, returnPath)`: same decision; `login`/`reauth` redirect to the login page exactly like `requireAdmin` (a redirect from a Server Action works with and without JavaScript, as `src/app/[locale]/checkout/actions.ts` does), `home` returns `{ ok: false, status: "forbidden" }` and logs `access refused`; `ok` returns `{ ok: true, adminId }`. `returnPath` must be one of the action's own fixed paths, never taken unchecked from the form
- [ ] T013 [P] Create `src/lib/admin/action-state.ts`: `AdminActionStatus = "idle" | "success" | "invalid" | "confirm" | "stale" | "deleted" | "unchanged" | "forbidden" | "error"` (logged-out and stale-admin posts are redirected by `authorizeAdminAction`, so there is no `reauth` state); `AdminActionState<V = Record<string, unknown>>` with `status`, `nonce`, optional `fieldErrors: Record<string, string>` (translation keys), `values?: V`, `message?: string` (translation key) and `data?` for action-specific results (`fileId`, `previewUrl`, `currentStatus`, `productName`); `INITIAL_ADMIN_ACTION_STATE`; `withAdminNonce(state)` modelled on `withNonce` in `src/lib/auth/action-helpers.ts`
- [ ] T014 [P] Create `src/lib/admin/log.ts` (`server-only`): `logAdminEvent(event, outcome, fields)` writing one JSON line `{ scope: "admin", event, outcome, adminId, productId?, orderId?, orderNumber?, fileId?, from?, to? }`; `event` is a union of `product created|updated|deleted`, `category updated`, `occasion updated`, `photo uploaded|rejected`, `order status changed|stale`, `access refused` (research R17); the field type allows no free text (no names, emails, phones, addresses, gift messages or product text)
- [ ] T015 [P] Create `src/lib/admin/revalidate-catalog.ts` (`server-only`): `revalidateCatalog()` calls `updateTag("catalog")` and `revalidatePath("/[locale]", "layout")` (research R14); confirm the `catalog` tag name matches `unstable_cache` usage in `src/lib/catalog/queries.ts`

### Panel shell

- [ ] T016 Add `admin.meta.title`, `admin.nav.{label, home, orders, products, categories, occasions}`, `admin.home.{title, intro}` and `admin.common.{save, saving, saved, cancel, confirm, edit, back, required, englishLabel, arabicLabel, forbidden, genericError, notFound}` to `messages/en.json` and `messages/ar.json` (contracts/ui-admin.md); run `npx vitest run tests/unit/messages-parity.test.ts`
- [ ] T017 [P] Create `src/components/admin/admin-nav.tsx` (**client**, only for `usePathname`): `<nav aria-label={t("nav.label")}>` with links to `/admin/orders`, `/admin/products`, `/admin/categories`, `/admin/occasions`; current item (path equal or under it) gets `aria-current="page"`; on phones a single horizontally scrollable row (`overflow-x-auto` on the list only, no page scroll at 360 px); each link shows `PendingLinkIndicator`
- [ ] T018 [P] Create `src/components/admin/admin-page-header.tsx` (heading, optional description, optional actions slot) and `src/components/admin/admin-notice.tsx` (`Alert` with `role="status"` for success/stale messages and `role="alert"` for errors; takes a translated message)
- [ ] T019 Create `src/app/[locale]/admin/layout.tsx`: panel heading link to `/admin` plus `AdminNav`, inside the existing store header/footer from the locale layout; **no access check** (comment citing research R2)
- [ ] T020 [P] Create `tests/e2e/helpers/admin.ts` using `sql` from `tests/e2e/helpers/users.ts`: `makeAdmin(email)` (`UPDATE users SET is_admin = true`), `removeAdmin(email)`, `ageSessions(email, hours)` (`UPDATE sessions SET created_at = now() - interval …` for that user), `signUpAdminAndLogIn(page)` (uses `signUpAndVerify`, `makeAdmin`, `logIn`), `makePhoto({ width, height, format })` returning a `Buffer` generated with `sharp` (solid colour or gradient), and `createTempProduct()` / `deleteTempProduct(id)` following the pattern in `tests/e2e/cart-limits.spec.ts`

**Checkpoint**: migration applied; `adminAccess` tested; `requireAdmin`/`authorizeAdminAction`
exist; the panel layout renders. Stories can start.

---

## Phase 3: User Story 1 - Only admins get in (Priority: P1) 🎯 MVP

**Goal**: The operator can make an account an admin; admins reach the panel from the account
menu; everyone else is refused on every admin page and action; admin logins older than 12 hours
must log in again.

**Independent Test**: Run `npm run admin:grant -- <email>` for a verified account, log in and open
`/en/admin` and `/ar/admin`; then open every admin path logged out, as a customer and with an aged
admin session, and send a forged admin action, confirming each is refused (quickstart §1–2).

### Tests for User Story 1 ⚠️

- [ ] T021 [P] [US1] Write `tests/e2e/admin-access.spec.ts`: for each admin path in contracts/routes.md "Pages" (read, never change, the id of an existing seeded product and a category and occasion with `sql`; place one order for a real order number; this spec runs in the parallel `chromium` project, so it must not create or delete products), logged out → login page with the admin note and, after logging in as admin, back at that path (`/ar/admin/orders`); customer → redirected to `/{locale}` with no admin content; aged admin (`ageSessions(email, 13)`) → login page with the "log in again" note, then returned, while `/en/cart` still works on the old session; role removed mid-session (`removeAdmin`) → next admin page redirects home; account menu shows "Admin panel" only for admins (desktop and phone menus); a forged POST of `changeOrderStatusAction` by a customer changes nothing (order status read with `sql` before/after); the panel home in both locales passes `tests/e2e/helpers/axe.ts`; run `npm run admin:grant`/`admin:revoke` with `execFileSync` for a verified email, an unverified one, an unknown one and no argument, checking output text and exit codes 0/1/1/2

### Implementation for User Story 1

- [ ] T022 [US1] Create `scripts/admin-role.ts` (research R3, contracts/routes.md "Operator script"): load `.env.local`/`.env` and build its own Prisma client the way `prisma/seed.ts` does (`src/lib/db.ts` is `server-only`); args `grant|revoke <email>`; trim and lowercase the email; outputs exactly: `Admin role granted to user <id>.` / `Admin role removed from user <id>.` (exit 0), `User <id> is already an admin.` / `User <id> is not an admin.` (exit 0), `No account with that email.` (exit 1), `That account's email is not verified; nothing changed.` (exit 1), usage text for a missing/invalid argument (exit 2); never reads, creates or prints a password, never prints the email; disconnects the client before exiting
- [ ] T023 [US1] Add `accountMenu.admin` and `auth.login.reasons.admin` / `auth.login.reasons.adminReauth` to both message files ("Log in with an admin account to open the admin panel." / "For your security, log in again to keep using the admin panel."; Arabic equivalents)
- [ ] T024 [US1] Update `src/app/[locale]/(auth)/login/page.tsx`: `reasonSchema` accepts `"checkout" | "orders" | "admin" | "adminReauth"`; when `reason === "adminReauth"` skip `redirectIfLoggedIn` so a logged-in admin sees the form (research R2); update `src/components/auth/login-form.tsx` to show the two new reason notes, and widen the `LoginReason` type in `src/lib/checkout/access.ts` (or a shared type) so both callers type-check
- [ ] T025 [US1] Update `src/app/[locale]/(auth)/login/actions.ts`: before signing in, read the current session's token (if any) with `getSession()`; after a successful sign-in and the existing cart merge, revoke it with `auth.api.revokeSession({ headers: requestHeaders, body: { token } })` — the incoming headers still carry the old cookie, and Better Auth only revokes a session of the same user — so stale admin sessions don't pile up (research R2; constitution VI: no session rows touched outside the auth library). Skip it when there was no old session or it equals the new one; a failure is logged (ids only) and does not fail the login; don't add `revoke-session` to the HTTP allowlist
- [ ] T026 [P] [US1] Update `src/components/layout/account-menu.tsx` and `src/components/layout/header-account.tsx` (and the phone menu in `src/components/layout/mobile-menu.tsx` if it lists account links) to show an "Admin panel" link to `/admin` with `PendingLinkIndicator` only when `session.user.isAdmin` is true (FR-004)
- [ ] T027 [US1] Create `src/app/[locale]/admin/page.tsx`: `requireAdmin(locale, "/admin")`, `noIndex` metadata, `AdminPageHeader` with `admin.home.title`/`intro`, and four `Card` links to Orders, Products, Categories and Occasions (no statistics); make T021 pass

**Checkpoint**: US1 is complete and testable on its own: the panel home is reachable only by
fresh admins.

---

## Phase 4: User Story 2 - See every order and update its status (Priority: P1)

**Goal**: Admins list all orders (filter by status, search by number, 25 per page), open any
order with full details and customer, and change its status with a confirmation, a stale check
and a history.

**Independent Test**: Place orders as two customers (one at the 5-pending limit); as admin find
both, mark one delivered and one cancelled; the customers' "My orders" pages show the new
statuses and the limited customer can check out again (quickstart §3).

### Tests for User Story 2 ⚠️

- [ ] T028 [P] [US2] Write `tests/unit/order-status-rules.test.ts`: `canChangeStatus` allows all six transitions between different statuses and refuses same→same; `orderStatusInputSchema` refuses `newStatus === expectedStatus`, unknown statuses and unknown intents; `orderListQuerySchema` falls back to `{ page: 1 }`, no status and no `q` for invalid values (page `0`, `-1`, `abc`, status `SHIPPED`, `q` over 20 characters)
- [ ] T029 [P] [US2] Write `tests/unit/order-number-input.test.ts` for `normalizeOrderNumberInput`: `k7mq-4t9d` → `K7MQ4T9D`; spaces and dashes removed; `I`/`L` → `1` and `O` → `0`; a 7- or 9-character value or one with `U` → `null`; and that `parseOrderNumberParam` behaviour is unchanged
- [ ] T030 [P] [US2] Write `tests/e2e/admin-orders.spec.ts`: place orders as two customers (helpers in `tests/e2e/helpers/checkout.ts`); the admin list shows both newest first with number, dates, recipient, total and status; filter Pending keeps the `status` query; search the number in lower case with `O`/`I`/`L` look-alikes finds it; an invalid number shows the translated invalid message; open the order and check lines, total, payment method, recipient, phone, address with notes, gift message (or "none"), customer name and email; change to Delivered with confirm → success message and a history entry with the admin's name; the customer's `/en/orders/{number}` shows Delivered; a customer at the 5-pending limit can open checkout again after one of their orders is cancelled (SC-008); two pages on the same order: change in one, the other's confirm shows the stale message with the current status and nothing changes; a line whose product link is gone (simulate a deleted product with `UPDATE order_items SET product_id = NULL WHERE order_id = …` through `sql`; this spec runs in the parallel `chromium` project, so it must not create or delete products) still shows its copied name and price; keyboard-only path (find, change, confirm); axe on list and detail in `/en` and `/ar`

### Implementation for User Story 2

- [ ] T031 [P] [US2] Create `src/lib/admin/order-status-rules.ts` (pure): `ORDER_STATUSES = ["PENDING", "DELIVERED", "CANCELLED"] as const`, `canChangeStatus(from, to)` (true when different), `orderStatusInputSchema` (`{ orderId, expectedStatus, newStatus, intent: "review" | "confirm" }` with `newStatus !== expectedStatus`), `ORDERS_PER_PAGE = 25`, and `orderListQuerySchema` (`{ status?: OrderStatus, q?: string (≤ 20), page: int ≥ 1 (default 1) }`, each invalid value falling back to its default with `.catch`); make T028 pass
- [ ] T032 [P] [US2] Add `normalizeOrderNumberInput(raw: string): string | null` to `src/lib/checkout/order-rules.ts`: strip spaces and dashes, uppercase, map `I`/`L` → `1` and `O` → `0`, then accept only `ORDER_NUMBER_PATTERN`; leave `parseOrderNumberParam` unchanged (research R12); make T029 pass
- [ ] T033 [US2] Create `src/lib/admin/order-admin-store.ts` (`server-only`, Prisma only):
  - `listAdminOrders({ status, number, page })` → `{ rows: AdminOrderRow[], page, pageCount, total }`, ordered `placedAt desc, id desc`, `skip`/`take` 25; `AdminOrderRow` = id, orderNumber, placedAt, deliveryDate, recipientName, totalMinor, currency, status
  - `readAdminOrder(orderNumber)` → `AdminOrderDetail` (007's order row with lines, recipient, address, notes, gift message, payment method, plus `user.name`, `user.email`, and `statusChanges` newest first with each admin's name) or `null`; reuse the reading/localizing code in `src/lib/checkout/order-store.ts` and `src/lib/checkout/localize-order.ts` rather than duplicating it
  - `changeOrderStatus({ orderId, expectedStatus, newStatus, adminId })` in one transaction: `order.updateMany({ where: { id: orderId, status: expectedStatus }, data: { status: newStatus } })`; count 0 → re-read and return `{ result: "stale", currentStatus }` (or `notFound`); otherwise insert `OrderStatusChange` (from, to, `changedById: adminId`) and return `{ result: "success" }` (research R13)
- [ ] T034 [US2] Add `admin.orders.*` keys to both message files: `title, empty, emptyFiltered, columns.*, status.{all, PENDING, DELIVERED, CANCELLED}, search.{label, hint, submit, invalid}, page, previous, next, detail.{customer, customerEmail, history, historyEmpty, historyEntry, changedBy}, statusForm.{legend, submit, confirmTitle, confirmBody, success, stale, unchanged}`; `confirmBody` takes `{orderNumber}`, `{from}`, `{to}`; `stale` names `{current}`
- [ ] T035 [P] [US2] Create `src/components/admin/order-list-filters.tsx` (GET form, works without JS: native radio group All/Pending/Delivered/Cancelled named `status`, order-number `Input` named `q` with `dir="ltr"` and hint, Search button) and `src/components/admin/pagination-links.tsx` (Previous/Next links keeping the other query params, "Page X of Y" via ICU, chevrons with `rtl:-scale-x-100`, hidden at the ends)
- [ ] T036 [P] [US2] Create `src/components/admin/admin-order-table.tsx`: a table on `md+` and stacked cards on phones; columns order number (`formatOrderNumber`, `dir="ltr"`, link to the detail page with `PendingLinkIndicator`), placed date, delivery date (next-intl formatter; delivery date as a calendar date), recipient, `Price`, `OrderStatusBadge` from `src/components/orders/order-status-badge.tsx`; empty and empty-filtered messages
- [ ] T037 [P] [US2] Create `src/components/admin/admin-order-detail.tsx`: reuse 007's line and summary pieces (`src/components/orders/order-confirmation.tsx`, `src/components/checkout/order-summary.tsx` or their parts) for lines (name as copied, quantity, unit price, line total) and total; add payment method, recipient name and phone (`dir="ltr"` for phone), full address with notes, gift message or "none", customer name and email (`dir="ltr"`), and the status history list (newest first: time, from → to, admin name, or `historyEmpty`)
- [ ] T038 [US2] Create `src/components/admin/order-status-form.tsx` (**client**): `useActionState(changeOrderStatusAction, INITIAL_ADMIN_ACTION_STATE)`; hidden `locale`, `orderId`, `expectedStatus`; a native radio `fieldset` (legend `statusForm.legend`) of the other two statuses and a "Change status" button (`intent=review`); when the state is `confirm`, render the confirmation panel (heading with focus moved to it, body naming number/from/to, Confirm button `intent=confirm` with the chosen `newStatus` hidden, Cancel as a link back to the same page); on `success`/`stale`/`unchanged` show `AdminNotice` and move focus to it (research R11)
- [ ] T039 [US2] Create `src/app/[locale]/admin/orders/actions.ts` with `changeOrderStatusAction(prev, formData)`: `authorizeAdminAction`; parse with `orderStatusInputSchema` (invalid → `invalid`); `review` → `confirm` without writing; `confirm` → `changeOrderStatus`; map results to `success`, `stale` (with `currentStatus`), `unchanged`; log `order status changed` / `order status stale` with adminId, orderId, orderNumber, from, to; no revalidation (customer pages are dynamic)
- [ ] T040 [US2] Create `src/app/[locale]/admin/orders/page.tsx`: `requireAdmin(locale, "/admin/orders")`; parse `searchParams` with `orderListQuerySchema`; `normalizeOrderNumberInput(q)` → invalid shows `search.invalid`; render header, `OrderListFilters`, `AdminOrderTable`, `PaginationLinks`
- [ ] T041 [US2] Create `src/app/[locale]/admin/orders/[orderNumber]/page.tsx`: `requireAdmin` with the path including the number; `parseOrderNumberParam` then `readAdminOrder`; unknown or invalid → `notFound()` (translated 404); render `AdminOrderDetail` and `OrderStatusForm`; make T030 pass

**Checkpoint**: US1 + US2 deliver the most urgent need: staff stop editing order status in the
database.

---

## Phase 5: User Story 3 - Edit an existing product (Priority: P1)

**Goal**: Admins list and search products and edit every field, including photos (upload,
reorder, remove, alt text), with full validation, price conversion, stale-save protection and
storefront refresh. The seed stops overwriting admin edits.

**Independent Test**: Edit a product's Arabic name, price (typed `٤٥٫٥٠`), occasions and second
photo; the product, category, occasion, home and search pages show the change on the next visit
in both languages; an existing order keeps its old price; `npm run db:seed` leaves the edit in
place (quickstart §4.1, 4.2, 4.6, §7).

### Tests for User Story 3 ⚠️

- [ ] T042 [P] [US3] Write `tests/unit/money-input.test.ts` for `parseMoneyInput(raw, fractionDigits)` with every row of the data-model table (USD: `45` → 4500, `45.5` → 4550, `٤٥٫٥٠` → 4550, `45.505` → `tooManyDecimals`, `0` → `zero`, `-3` → `format`, `1,000` → `format`, `100000` → 10000000, `100000.01` → `tooLarge`), plus Eastern Arabic-Indic digits (`۴۵`), empty/whitespace → `required`, JPY (0 digits: `45.5` → `tooManyDecimals`, `45` → 45), KWD (3 digits: `1.234` → 1234), and round trips `parseMoneyInput(formatMinorForInput(m, d), d)` → `m`
- [ ] T043 [P] [US3] Write `tests/unit/product-input.test.ts` for `productInputSchema` and `slugify`: required and trimmed text (empty after trim is invalid), each length limit at max and max + 1, description line endings normalised to `\n`, care tips (empty entries dropped, 1–6, each ≤ 200, different counts → `careTipsCount` on `careTipsAr`), lifespan (Arabic-Indic digits accepted, 1–999, min > max → `lifespanOrder` on `lifespanMax`), colors 1–8 distinct and valid, occasions 0–8 distinct, photos 2–8 after dropping `remove`d entries, exactly one of `fileId`/`imageId`, alt text required ≤ 150, `position` numbers reorder with ties keeping list order, slug pattern and 3–80 length, empty slug derived from `nameEn`, a non-Latin `nameEn` with empty slug → `slugFromName`, price errors mapped to `priceFormat`/`priceTooManyDecimals`/`priceZero`/`priceTooLarge`; "Christmas" in `nameEn`, an Arabic forbidden phrase in `descriptionAr`, and one in a care tip or photo alt each give `religiousOccasion` on that field (FR-017); `slugify("Rosé Garden 2")` → `rose-garden-2`
- [ ] T044 [P] [US3] Extend `tests/unit/catalog-seed.test.ts`: every product in `prisma/seed-data/products.ts` mapped to form input (price via `formatMinorForInput`, photos as `imageId` entries) passes `productInputSchema` (research R9)
- [ ] T045 [P] [US3] Write `tests/unit/photo-rules.test.ts` (pure): `cropBox` for 4:5, square (1000×1000 → 800×1000 centred), landscape (2000×1000 → 800×1000 centred) and tall images; `outputSize` caps at 1600×2000 and keeps 4:5 within 1 px; constants `MAX_PHOTO_BYTES = 10 * 1024 * 1024`, `MIN_PHOTO_WIDTH = 800`, `MIN_PHOTO_HEIGHT = 1000`, `MAX_PENDING_UPLOADS = 40`, accepted formats `jpeg|png|webp`
- [ ] T046 [P] [US3] Write `tests/unit/photo-processing.test.ts`: generate images in memory with sharp; JPEG, PNG and WebP of 1600×2000 are accepted; a GIF → `photoType`; random bytes → `photoUnreadable`; 700×900 → `photoTooSmall`; a buffer over 10 MB → `photoTooLarge` before decoding; a square and a landscape image come out 4:5 JPEG; an image with EXIF orientation 6 is rotated before the size check; the output has no EXIF/GPS metadata (`sharp(out).metadata()` has no `exif`)
- [ ] T047 [P] [US3] Write `tests/unit/seed-plan.test.ts` for `planSeed({ productCount })`: 0 → `{ loadProducts: true }`, 1 and more → `{ loadProducts: false }`
- [ ] T048 [P] [US3] Write the edit part of `tests/e2e/admin-products.spec.ts` (catalog-mutating project; `test.describe.configure({ mode: "serial" })`; works only on products from `createTempProduct`, deleted in `afterAll`): list shows the product with photo, name, category, price and featured mark; search by Arabic and English name and the category filter narrow it; put the product in a guest cart and in an order first; edit Arabic name, price `٤٥٫٥٠`, occasions and the second photo (upload with `setInputFiles` of `makePhoto`) → reloaded edit page with the saved notice; save again straight away without changing anything → success (fresh image ids and version after the redirect); `/ar/products/{slug}`, its category page, an occasion page and search show the new name and price on the next visit; the cart shows the new price (US3-5); the order placed before the edit keeps its old price (SC-006); an unattached upload whose `photo_files.created_at` is aged 25 hours with `sql` is gone after the next upload (24-hour sweep, spec Edge Cases); invalid input (empty Arabic name, price `0`, 3 English vs 2 Arabic tips, lifespan 7–3) shows each field error, focus on the first, values kept; two pages save the same product → the second gets the stale message; a 12 MB file, a GIF and a 700×900 PNG are each refused with the translated type/size message and the form is kept; keyboard-only edit and photo move/remove with the buttons; axe on list and edit page in `/en` and `/ar`

### Implementation for User Story 3

- [ ] T049 [P] [US3] Add to `src/lib/money.ts` (pure, string arithmetic only, no `Number * 100`): `currencyFractionDigits(currency)` (delegating to the existing `minorUnitDigits`), `parseMoneyInput(raw, fractionDigits)` → `{ minor } | { error: "required" | "format" | "tooManyDecimals" | "zero" | "tooLarge" }` accepting Latin, Arabic-Indic and Eastern Arabic-Indic digits and `.` or `٫` (U+066B), no grouping or signs, `> 0` and `≤ 100,000` major units (reuse the digit normalisation in `src/lib/catalog/price-input.ts` if it fits), and `formatMinorForInput(minor, fractionDigits)` (plain Latin digits, no grouping); make T042 pass
- [ ] T050 [P] [US3] Create `src/lib/admin/slugify.ts` (pure): lowercase, strip diacritics (NFKD), keep `a-z0-9`, collapse other runs to a single `-`, trim dashes, cut to 80 characters; returns `""` when nothing Latin remains; must produce values that pass `SLUG_PATTERN` in `src/lib/catalog/slug.ts`
- [ ] T051 [US3] Create `src/lib/admin/product-input.ts` (pure, Zod 4, limits from `catalog-limits.ts`, errors as `admin.errors.*` keys): `productInputSchema` per data-model.md — `nameEn`/`nameAr` "Required, 1–100"; `descriptionEn`/`descriptionAr` "Required, 1–2,000", line endings normalised to `\n`; `slug` "3–80 characters, `SLUG_PATTERN`", derived from `nameEn` when empty (`slugFromName` when that fails); `price` string → `parseMoneyInput` → `priceMinor` "(> 0, ≤ 100,000 major units)" with the currency's fraction digits passed in; `categoryId` required (`categoryRequired`); `occasionIds` "0–8 distinct"; `colors` "1–8 distinct `ProductColor` values" (`colorsRequired`); `featured` checkbox; `scentLevel` `NONE | LIGHT | MEDIUM | STRONG`; `meaningEn`/`meaningAr` "Required, 1–300"; `careTipsEn[]`/`careTipsAr[]` "Empty entries are dropped. 1–6 each, each 1–200. Both lists have the same count (the error is on `careTipsAr`)"; `lifespanMin`/`lifespanMax` "Whole numbers 1–999 (Arabic-Indic digits accepted), with `min ≤ max` (the error is on `lifespanMax`)"; `lifespanUnit` `DAY | WEEK | MONTH | YEAR`; `photos[]` "2–8 entries", each exactly one of `fileId`/`imageId` plus `altEn`/`altAr` "required, 1–150", ordered by `position` when sent (ties keep list order), `remove`d entries dropped before the count (`photoCount`, `photoAltRequired`); `version` positive integer (edit only); every name, description, meaning, care tip and alt text, in both languages, refined with `findReligiousTerm` from `src/lib/catalog/content-rules.ts` → `religiousOccasion` on that field (FR-017). Also export `readProductForm(formData)` turning `FormData` (indexed names such as `photos[0].fileId`, `careTipsEn[2]`, repeated `occasionIds`/`colors`) into the raw object; make T043 and T044 pass
- [ ] T052 [P] [US3] Create `src/lib/admin/photo-rules.ts` (pure): `ACCEPTED_PHOTO_FORMATS = ["jpeg", "png", "webp"]`, `MAX_PHOTO_BYTES = 10 * 1024 * 1024`, `MIN_PHOTO_WIDTH = 800`, `MIN_PHOTO_HEIGHT = 1000`, `MAX_OUTPUT_WIDTH = 1600`, `MAX_OUTPUT_HEIGHT = 2000`, `MAX_PENDING_UPLOADS = 40`, `PENDING_UPLOAD_TTL_MS = 24 h`, `cropBox(width, height)` (largest centred 4:5 box) and `outputSize(box)`; make T045 pass
- [ ] T053 [US3] Create `src/lib/admin/photo-processing.ts` (`server-only`): `processProductPhoto(buffer)` → `{ ok: true, bytes, width, height } | { ok: false, error: "photoType" | "photoTooLarge" | "photoTooSmall" | "photoUnreadable" }` following research R5 exactly: byte length check before decoding; `sharp(buffer, { limitInputPixels: 50_000_000, animated: false })` metadata, format from content only, multi-frame refused; `.rotate()` then oriented size ≥ 800 × 1000; `resize({ width, height, fit: "cover", position: "centre", withoutEnlargement: true })` to `outputSize(cropBox(…))`; `.jpeg({ quality: 82, mozjpeg: true })` without `withMetadata`; make T046 pass
- [ ] T054 [US3] Create `src/lib/admin/photo-store.ts` (`server-only`): `sweepUnattachedPhotos(now)` → `photoFile.deleteMany({ where: { createdAt: { lt: now - 24h }, productImage: null } })`; `countPendingUploads(adminId)` (unattached rows by `createdById`); `insertPhotoFile({ bytes, width, height, adminId })` returning `{ fileId, previewUrl: "/media/products/{id}.jpg" }`; `readPhotoFile(id)` returning bytes or null
- [ ] T055 [US3] Create `src/app/media/products/[file]/route.ts` (research R8, contracts/routes.md "Media route"): `GET`/`HEAD` only; `file` must match `^[a-z0-9]{20,40}\.jpg$` (cuid shape), else 404; unknown id → 404; found → 200 with `Content-Type: image/jpeg`, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`; other methods → 405; confirm `src/proxy.ts`'s matcher skips the path and that `next/image` accepts `/media/products/…` as a local `src` (add a `localPatterns` entry in `next.config.ts` only if the docs require it)
- [ ] T056 [US3] Create `src/lib/admin/product-store.ts` (`server-only`, Prisma only): `listAdminProducts(locale)` → `AdminProductRow[]` in `position` order (id, slug, main photo path and alt in the panel's language, name in the panel's language plus both names, category name and slug, `priceMinor`, featured, position); `readAdminProductForm(id)` → `AdminProductForm` (every field in both languages, `version`, occasion ids, colors, care tips, photos with `imageId`, path, `altEn`, `altAr`) or null; `updateProduct({ id, version, input })` in one transaction: `product.updateMany({ where: { id, version }, data: { …, version: { increment: 1 } } })`, count 0 → `deleted` if the row is gone else `stale`; then validate that each `imageId` belongs to this product and each `fileId` exists and is either unattached or already attached to this product (anything else → the field error `photoUnavailable` on `photos`, nothing written; also map `P2002` on `file_id` to it), delete and recreate `product_images` in order (positions from 1; uploads get `path = "/media/products/{fileId}.jpg"` and `fileId`) and replace `product_occasions`; `P2002` on `slug` → `slugTaken`; also export `listCategoryOptions`/`listOccasionOptions` for the form
- [ ] T057 [US3] Add to both message files: `admin.products.{title, empty, emptyFiltered, search.*, filterCategory, columns.*, featuredYes, featuredNo, saved, stale, gone, form.{sections.*, fields.*, hints.*, slugChangeWarning, slugNoScriptHint}}`, `admin.photos.{title, add, uploading, uploaded, main, hover, moveUp, moveDown, remove, altEn, altAr, position, reminder, noScriptSizeHint, countHint, errors.{photoType, photoTooLarge, photoTooSmall, photoUnreadable, tooManyPending, uploadFailed}}` and `admin.errors.{required, tooLong, slugFormat, slugTaken, slugFromName, priceFormat, priceTooManyDecimals, priceZero, priceTooLarge, categoryRequired, colorsRequired, careTipsRequired, careTipsCount, careTipsTooMany, lifespanFormat, lifespanRange, lifespanOrder, photoCount, photoAltRequired, photoUnavailable, religiousOccasion}`; limits as ICU arguments; photo errors state types and sizes ("Use a JPEG, PNG or WebP photo of at most {maxMb} MB and at least {minWidth} × {minHeight} pixels."); `moveUp`/`moveDown`/`remove` name the photo number ("Move photo {n} up"); `reminder` says photos must show only flowers, plants or still life, never people, in the shop's one consistent style, with bouquets photographed from above (constitution VII); `noScriptSizeHint` states the 4 MB limit without JavaScript
- [ ] T058 [P] [US3] Create `src/components/admin/admin-product-table.tsx`: a GET form above (name search `q`, native category `select` named `category` with slugs, submit) and a table on `md+` / cards on phones with a 4:5 `next/image` thumbnail (alt from the photo), name, category, `Price`, featured mark (`featuredYes`/`featuredNo`) and an Edit link with `PendingLinkIndicator`; empty and empty-filtered messages
- [ ] T059 [P] [US3] Create `src/components/admin/care-tips-fields.tsx` (**client**): numbered English/Arabic pairs named `careTipsEn[i]`/`careTipsAr[i]`; the server-rendered HTML (no JS) has all six pairs; after hydration it shows the filled pairs plus one empty pair and an "Add tip" button up to six; field errors on `careTipsEn`/`careTipsAr` with `aria-describedby`
- [ ] T060 [P] [US3] Create `src/components/admin/slug-field.tsx` (**client**): `Input` named `slug` (`dir="ltr"`); while untouched, follows `slugify(nameEn)` (the form passes the current English name); when the value differs from `savedSlug`, shows `slugChangeWarning` (old address will show "not found"); `slugNoScriptHint` is rendered in the server HTML and hidden after hydration
- [ ] T061 [US3] Create `src/components/admin/photo-manager.tsx` (**client**, contracts/ui-admin.md): ordered photo cards with a 4:5 preview, "Main photo"/"Hover photo" labels on positions 1 and 2, `altEn` (`lang="en" dir="ltr"`) and `altAr` (`lang="ar" dir="rtl"`) inputs, Move up/Move down buttons (`aria-label` with the photo number, arrows with `rtl:-scale-x-100` where directional) and Remove; hidden fields `photos[i].fileId` or `photos[i].imageId`; "Add photos" file input (`accept="image/jpeg,image/png,image/webp"`, `multiple`): for each file check type, 10 MB and the minimum size in the browser, shrink on a canvas to the centred 4:5 crop at most 1600 × 2000 (JPEG 0.92), then call `uploadProductPhotoAction` one file at a time with a per-photo progress and translated error line, appending on success; a `<noscript>` block with a single file input named `photoFile`, an "Upload photo" submit button `name="intent" value="upload"`, `photos[i].position` number fields, `photos[i].remove` checkboxes and `noScriptSizeHint`; always shows `reminder` and `countHint` (2–8); announces upload results in a `role="status"` region
- [ ] T062 [US3] Create `src/components/admin/product-form.tsx` (**client**): `useActionState(saveProductAction, initial)`; sections Names and description · Web address · Price and category · Occasions and colors · Flower info · Photos; English/Arabic pairs side by side on `md+` with their `lang`/`dir`; price `Input` (`dir="ltr"`, `inputMode="decimal"`, value from `formatMinorForInput`); native category `select`, occasion and color checkboxes (colors with the swatch from `src/lib/catalog/colors.ts`), featured checkbox, scent and lifespan-unit radios/selects, lifespan number fields; `CareTipsFields`, `SlugField`, `PhotoManager`; hidden `locale`, `productId?`, `version?`; values re-filled from `state.values` after a failed submit; field errors with `aria-describedby` and focus moved to the first invalid field (as in `src/components/checkout/checkout-details-form.tsx`); `stale`/`deleted` show `AdminNotice` with a reload link; Save button with `useFormStatus` pending state
- [ ] T063 [US3] Create `src/app/[locale]/admin/products/actions.ts`:
  - `uploadProductPhotoAction(prev, formData)`: `authorizeAdminAction`; `sweepUnattachedPhotos`; refuse with `tooManyPending` when `countPendingUploads ≥ 40`; `processProductPhoto`; `insertPhotoFile`; return `success` with `{ fileId, previewUrl }` or `invalid` with the photo error; log `photo uploaded|rejected` with adminId and fileId
  - `saveProductAction(prev, formData)`: `authorizeAdminAction`; `readProductForm`; `intent=upload` → process the `photoFile` like above, append it to the echoed photo list and return the state with every typed value **without saving** (research R7); `intent=save` with `productId` → `sweepUnattachedPhotos`, validate with `productInputSchema` (currency digits from `env.STORE_CURRENCY`), check `categoryId`/`occasionIds` exist, `updateProduct`, map `stale`/`deleted`/`slugTaken`/`photoUnavailable`, on success `revalidateCatalog()`, log `product updated`, then **redirect** to `/admin/products/{id}?saved=1` so the form reloads with the recreated image ids and the new `version` (a returned state would keep stale `imageId`s and break the next save)
- [ ] T064 [US3] Create `src/app/[locale]/admin/products/page.tsx`: `requireAdmin(locale, "/admin/products")`; parse `q` and `category` from `searchParams`; filter `listAdminProducts` in memory with `normalizeSearchText` on both names and the category slug (research R16); `AdminNotice` for `?deleted=1`; render `AdminPageHeader` and `AdminProductTable`
- [ ] T065 [US3] Create `src/app/[locale]/admin/products/[productId]/page.tsx`: `requireAdmin` with this path; `readAdminProductForm`; unknown id → `notFound()`; `AdminNotice` for `?saved=1`; render `ProductForm` with the category and occasion options; make the edit part of T048 pass
- [ ] T066 [US3] Create `prisma/seed-plan.ts` (pure): `planSeed({ productCount }) → { loadProducts: productCount === 0 }`; make T047 pass
- [ ] T067 [US3] Make `prisma/seed.ts` create-only (FR-029, research R15): categories and occasions `upsert` with `update: {}`; remove the step that parks positions on negative numbers; call `planSeed({ productCount: await prisma.product.count() })` and load products only when `loadProducts`, else print `Store already has products; sample products skipped.`; never touch orders, users or photo files; run `npm run db:seed` twice and confirm the second run skips products

**Checkpoint**: US3 works on its own: existing products can be fully edited and the seed no
longer undoes the edits.

---

## Phase 6: User Story 4 - Add a new product (Priority: P2)

**Goal**: Admins add a product with all fields and uploaded photos; it appears last in the shop.

**Independent Test**: Add a product with three uploaded photos (square JPEG, landscape PNG, WebP),
move the third to first, fill alt text and save; it is last in `/en/shop` and `/ar/shop`, on its
category and occasion pages and in search, and can be added to the cart and ordered (quickstart
§4.3).

### Tests for User Story 4 ⚠️

- [ ] T068 [US4] Add the add-product part to `tests/e2e/admin-products.spec.ts`: "Add product" opens an empty form; typing the English name suggests the slug; upload three generated photos (square JPEG, 1250 × 1000 PNG, WebP) whose previews are 4:5; move the third to first; save → redirect to the edit page with the created notice; the product is last in `/en/shop`, on its category and occasion pages and in search, and can be added to the cart and ordered; a second product with the same slug → `slugTaken` with the form kept; fewer than two photos → `photoCount`; axe on `/en/admin/products/new` and `/ar/admin/products/new` (SC-007); delete the created products in `afterAll`

### Implementation for User Story 4

- [ ] T069 [US4] Add `createProduct(input)` to `src/lib/admin/product-store.ts`: in one transaction `position = (max(position) ?? 0) + 1` (FR-011), create the product with `version: 1`, its `product_images` (uploads only, each `fileId` must exist and be unattached) and `product_occasions`; on `P2002` on `position` retry once; `P2002` on `slug` → `slugTaken`
- [ ] T070 [US4] Extend `saveProductAction` in `src/app/[locale]/admin/products/actions.ts`: `intent=save` without `productId` → validate, `createProduct`, `revalidateCatalog()`, log `product created`, redirect to `/admin/products/{id}?saved=1&created=1`
- [ ] T071 [P] [US4] Add `admin.products.{add, created}` to both message files; show `created` in `src/app/[locale]/admin/products/[productId]/page.tsx` when `?created=1`
- [ ] T072 [US4] Create `src/app/[locale]/admin/products/new/page.tsx`: `requireAdmin(locale, "/admin/products/new")`; render an empty `ProductForm` (no `productId`/`version`, slug suggestion active, no saved slug); add the "Add product" `Button` link with `PendingLinkIndicator` to the actions slot of `AdminPageHeader` in `src/app/[locale]/admin/products/page.tsx`; make T068 pass

**Checkpoint**: products can be added and edited.

---

## Phase 7: User Story 5 - Delete a product (Priority: P2)

**Goal**: Admins delete a product after a two-step confirmation; it disappears from the
storefront; carts show the existing notice; past orders keep their lines.

**Independent Test**: With a temp product in a guest cart and in a past order, delete it as admin;
its page is 404, the shop and search no longer list it, the cart shows the "no longer available"
notice and the order still lists the line (quickstart §4.5).

### Tests for User Story 5 ⚠️

- [ ] T073 [US5] Add the delete part to `tests/e2e/admin-products.spec.ts`: put a temp product in a guest cart and in an order; on its edit page choose Delete → the confirmation names the product and says it can't be undone; Cancel changes nothing; Confirm → product list with the deleted notice; `/en/products/{slug}` is 404; shop, category, occasion pages and search no longer show it; the guest cart shows the 006 removal notice; the order page (customer and admin) still shows the line's copied name, quantity and price; deleting from a second page that was already open returns the "already gone" message; saving the edit form on a page opened before the delete shows the `gone` message and writes nothing (spec Edge Cases); keyboard-only delete

### Implementation for User Story 5

- [ ] T074 [US5] Add `deleteProduct(id)` to `src/lib/admin/product-store.ts`: `product.delete({ where: { id } })` relying on the existing FKs (`product_images`/`product_occasions` cascade; `cart_items.product_id` and `order_items.product_id` set null, research R10); `P2025` → `deleted`; also `readProductName(id, locale)` for the confirmation
- [ ] T075 [US5] Add `deleteProductAction(prev, formData)` to `src/app/[locale]/admin/products/actions.ts`: `authorizeAdminAction`; Zod `{ productId, intent: "review" | "confirm" }`; `review` → `confirm` with `productName` (or `deleted`); `confirm` → `deleteProduct`, `sweepUnattachedPhotos`, `revalidateCatalog()`, log `product deleted`, redirect to `/admin/products?deleted=1`
- [ ] T076 [P] [US5] Add `admin.products.{deleted, delete.{title, warning, submit, confirmTitle, confirmBody}}` to both message files (`deleted` is the one success message, shown on the list) (`confirmBody` takes `{name}` and says it can't be undone)
- [ ] T077 [US5] Create `src/components/admin/delete-product-form.tsx` (**client**, research R11): `useActionState(deleteProductAction, …)`; hidden `locale`, `productId`; a destructive `Button` (`intent=review`); on `confirm` show the panel (heading focused, product name, warning, Confirm `intent=confirm`, Cancel link back to the edit page); `deleted` shows `AdminNotice`; add it as a separate section below `ProductForm` in `src/app/[locale]/admin/products/[productId]/page.tsx` (its own `<form>`, never nested); make T073 pass

**Checkpoint**: full product management (US3–US5).

---

## Phase 8: User Story 6 - Edit categories and occasions (Priority: P3)

**Goal**: Admins edit the names of the four categories and the names and descriptions of the
eight occasions in both languages; there is no add, delete, reorder or slug control.

**Independent Test**: Change one category's Arabic name and one occasion's English description;
the shop's category links, filters, occasion pages and home page show the new text on the next
visit; "Christmas" as an occasion name is refused (quickstart §5).

### Tests for User Story 6 ⚠️

- [ ] T078 [P] [US6] Write `tests/e2e/admin-catalog-text.spec.ts` (catalog-mutating project, serial; restore the original text in `afterEach` through `sql`): categories list shows four rows in position order with both names and product counts; occasions list shows eight rows with illustration, names and counts; edit a category's Arabic name → shop category links and filters show it in `/ar`; edit an occasion's English description → `/en/occasions/{slug}` and the home "shop by occasion" show it; empty name and a 51-character name are refused with field messages; occasion name "Christmas" → `religiousOccasion`; a category Arabic name containing an Arabic forbidden phrase → `religiousOccasion`; no add, delete, reorder or slug input exists (slug shown read-only); axe on all four pages in `/en` and `/ar`

### Implementation for User Story 6

- [ ] T079 [P] [US6] Create `src/lib/admin/catalog-text-input.ts` (pure, Zod, limits from `catalog-limits.ts`): `categoryInputSchema` `{ categoryId, nameEn, nameAr }` with names "Required, 1–50"; `occasionInputSchema` `{ occasionId, nameEn, nameAr, descriptionEn, descriptionAr }` with names "Required, 1–50" and descriptions "Required, 1–300"; in **both** schemas a refinement puts `admin.errors.religiousOccasion` on any field where `findReligiousTerm` matches (FR-017, constitution VII covers categories too); text trimmed
- [ ] T080 [P] [US6] Create `src/lib/admin/catalog-text-store.ts` (`server-only`): `listAdminCategories()` / `listAdminOccasions()` in `position` order with `_count` of products (FR-016); `readCategory(id)` / `readOccasion(id)`; `updateCategoryText(id, names)` / `updateOccasionText(id, text)` updating only `nameEn`, `nameAr` (and `descriptionEn`, `descriptionAr`), never `slug` or `position` (FR-017)
- [ ] T081 [P] [US6] Add `admin.categories.{title, productCount, editTitle, slugReadOnly, saved}`, `admin.occasions.{title, productCount, editTitle, slugReadOnly, saved}` to both message files (`admin.errors.religiousOccasion` already exists from T057; if US6 is built before US3, add it here instead) (`productCount` uses ICU plural)
- [ ] T082 [P] [US6] Create `src/components/admin/admin-catalog-list.tsx`: rows/cards for categories or occasions with names (English `lang="en"`, Arabic `lang="ar" dir="rtl"`), product count, an Edit link with `PendingLinkIndicator`, and for occasions the illustration from `src/components/decor/occasions/` (`aria-hidden`)
- [ ] T083 [P] [US6] Create `src/components/admin/catalog-text-form.tsx` (**client**): `useActionState` with the category or occasion action passed in as a prop (not bound); English/Arabic name pairs, description `Textarea` pairs for occasions, slug shown read-only (`dir="ltr"`, not an input); hidden `locale` and id; field errors with focus on the first; success notice
- [ ] T084 [US6] Create `src/app/[locale]/admin/categories/actions.ts` (`saveCategoryAction`) and `src/app/[locale]/admin/occasions/actions.ts` (`saveOccasionAction`): `authorizeAdminAction`; validate; unknown id → `error`; update; `revalidateCatalog()`; log `category updated` / `occasion updated` with ids; return `success` or `invalid` with values
- [ ] T085 [US6] Create `src/app/[locale]/admin/categories/page.tsx` and `src/app/[locale]/admin/categories/[categoryId]/page.tsx` (`requireAdmin`, unknown id → `notFound()`, `AdminCatalogList` / `CatalogTextForm`)
- [ ] T086 [US6] Create `src/app/[locale]/admin/occasions/page.tsx` and `src/app/[locale]/admin/occasions/[occasionId]/page.tsx` (same pattern); make T078 pass

**Checkpoint**: all six stories work independently.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: The no-JavaScript path across stories, documentation and the full quality gate.

- [ ] T087 Write `tests/e2e/admin-no-js.spec.ts` (catalog-mutating project, `javaScriptEnabled: false`): edit and save a temp product; upload one photo with "Upload photo" and check every typed field is kept; set photo order with the number fields and save; delete with the two-step confirmation; change an order's status with the two-step confirmation; a logged-out no-JS POST to an admin form redirects to the login page; fix any component that fails without JavaScript
- [ ] T088 [P] Update `CLAUDE.md`: add the "Admin panel" feature to "Project Overview" and an **Admin panel** entry to "Architecture" (routes, `requireAdmin`/`authorizeAdminAction`, 12 h rule, `isAdmin` and `npm run admin:grant|revoke`, photos in `photo_files` served from `/media/products/{id}.jpg`, `sharp` pipeline, `version` stale check, `revalidateCatalog`, two-step confirmations, no `loading.tsx`); replace the catalog note "run `npm run db:seed` … again whenever the sample data changes" with the create-only behaviour and the reset command from quickstart.md; change "staff change order status in the database until order management exists" to point to the admin panel; remove "admin screens" from the "There is no …" list; add `sharp` to Tech Stack; add `src/lib/admin/` and `src/components/admin/` to "Folders"; mention the `catalog-mutating` Playwright project in place of `cart-limits`
- [ ] T089 [P] Check `src/app/robots.ts` (or equivalent, if any) and `NAV_ITEMS` in `src/lib/nav-items.ts`: admin paths are in neither; every admin page's metadata is `noindex, nofollow` (FR-006)
- [ ] T090 [P] Review all new logs (`src/lib/admin/log.ts` callers, `scripts/admin-role.ts`) and confirm none print names, emails, phones, addresses, gift messages or product text (FR-027)
- [ ] T091 Review every admin page by eye at 360 px in `/en` and `/ar`: no horizontal page scroll (only the admin nav row and wide tables scroll inside their containers), correct RTL layout, pending states visible (FR-024–FR-026)
- [ ] T092 Run `npm run typecheck`, `npm run lint` and `npm run test`; fix every failure (including `messages-parity`, `no-physical-direction-classes`, `content-rules`, `catalog-seed`)
- [ ] T093 Run `npm run test:e2e` with the database up (all projects, including `catalog-mutating`); fix every failure
- [ ] T094 Walk through `specs/008-admin-panel/quickstart.md` §1–§7 by hand and note any difference from the documented results

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: depends on Setup (T001 for `sharp` in the e2e helper). Blocks every story.
- **US1 (Phase 3)**: depends on Phase 2. The other stories need Phase 2's access mechanism, not US1's tasks, so they can start in parallel with US1; their e2e specs log in with `makeAdmin`, not the script.
- **US2 (Phase 4)**: depends on Phase 2 only.
- **US3 (Phase 5)**: depends on Phase 2 only.
- **US4 (Phase 6)**: depends on US3 (product form, store, photo pipeline, actions file).
- **US5 (Phase 7)**: depends on US3 (edit page and product store); independent of US4.
- **US6 (Phase 8)**: depends on Phase 2 only (uses `content-rules.ts` from T008).
- **Polish (Phase 9)**: depends on all stories.

### Story completion order

```text
Setup → Foundational ─┬─ US1 (P1, MVP gate)
                      ├─ US2 (P1)
                      ├─ US3 (P1) ─┬─ US4 (P2)
                      │            └─ US5 (P2)
                      └─ US6 (P3)
                                   → Polish
```

### Within each story

- Tests first; see them fail.
- Pure modules → server-only stores → messages → components → actions → pages.
- Message keys before the components that use them (typed keys from `en.json`).
- Tasks touching the same file run in order: `src/app/[locale]/admin/products/actions.ts`
  (T063 → T070 → T075), `src/lib/admin/product-store.ts` (T056 → T069 → T074),
  `tests/e2e/admin-products.spec.ts` (T048 → T068 → T073), and both message files (one writer at a
  time).

### Parallel Opportunities

- Setup: T002 and T003.
- Foundational: T006, T008, T009/T010, T013, T014, T015, T017, T018, T020 (T004 → T005 → T011 → T012 and T006 → T007 are sequential).
- After Phase 2: US1, US2, US3 and US6 can be built side by side by different people.
- Within stories: every task marked [P].

---

## Parallel Example: User Story 2

```bash
# Tests together:
Task: "Write tests/unit/order-status-rules.test.ts"
Task: "Write tests/unit/order-number-input.test.ts"
Task: "Write tests/e2e/admin-orders.spec.ts"

# Pure rules together:
Task: "Create src/lib/admin/order-status-rules.ts"
Task: "Add normalizeOrderNumberInput to src/lib/checkout/order-rules.ts"

# Components together (after T034 messages):
Task: "Create src/components/admin/order-list-filters.tsx and pagination-links.tsx"
Task: "Create src/components/admin/admin-order-table.tsx"
Task: "Create src/components/admin/admin-order-detail.tsx"
```

## Parallel Example: User Story 3

```bash
# Unit tests together:
Task: "Write tests/unit/money-input.test.ts"
Task: "Write tests/unit/product-input.test.ts"
Task: "Write tests/unit/photo-rules.test.ts"
Task: "Write tests/unit/photo-processing.test.ts"
Task: "Write tests/unit/seed-plan.test.ts"

# Pure modules together:
Task: "Add parseMoneyInput/formatMinorForInput to src/lib/money.ts"
Task: "Create src/lib/admin/slugify.ts"
Task: "Create src/lib/admin/photo-rules.ts"

# Components together (after T057 messages):
Task: "Create src/components/admin/admin-product-table.tsx"
Task: "Create src/components/admin/care-tips-fields.tsx"
Task: "Create src/components/admin/slug-field.tsx"
```

---

## Implementation Strategy

### MVP first (US1 + US2)

1. Phase 1 Setup, Phase 2 Foundational.
2. US1: the operator can grant the role; only fresh admins get in. **Validate** with quickstart §1–2.
3. US2: order list, detail and status changes. **Validate** with quickstart §3. This removes the
   most urgent manual database work (customers stuck at the pending limit) and is a shippable
   increment.

### Incremental delivery

1. MVP (US1 + US2) → deploy.
2. US3 (edit products, photos, create-only seed) → deploy. After this deploy, the seed no longer
   overwrites the catalog.
3. US4 (add) and US5 (delete) → deploy.
4. US6 (category and occasion text) → deploy.
5. Polish: no-JS spec, CLAUDE.md, full gate.

### Parallel team strategy

After Phase 2: developer A takes US1 then US2; developer B takes US3 then US4/US5; developer C
takes US6 and then the no-JS spec. Message files are a shared hotspot: merge their keys often.

---

## Notes

- [P] = different files and no dependency on an unfinished task.
- Commit after each task or logical group with Conventional Commits (`feat:`, `test:`, `docs:`).
- Product-changing e2e specs only touch products they create, and catalog-text specs restore the
  text they change, so the serial `catalog-mutating` project never disturbs storefront specs.
- Deviations already recorded in plan.md: the 4 MB no-JS upload limit on Vercel (R6) and
  look-alike order-number mapping only in the admin search (R12).
- `authorizeAdminAction` redirects logged-out and stale-admin posts to the login page in both JS
  and no-JS modes (contracts/routes.md access matrix, the pattern in
  `src/app/[locale]/checkout/actions.ts`), and returns `forbidden` only for logged-in non-admins.
  Either way nothing is written.
- Specs in the parallel `chromium` project (`admin-access`, `admin-orders`) never create or
  delete products; only `catalog-mutating` specs do.
