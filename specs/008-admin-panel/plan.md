# Implementation Plan: Basic Admin Panel

**Branch**: `008-admin-panel` | **Date**: 2026-11-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/008-admin-panel/spec.md`

## Summary

Store staff whose account has the admin role get a bilingual panel under `/{locale}/admin`. In it
they can:
- see all orders and change their status, with a confirmation, a stale-change check and a
  history;
- add, edit and delete products, including photo uploads;
- edit the text of the fixed categories and occasions.

An operator script grants the first admin. The sample-data loader stops overwriting the catalog.

Technical approach:
- **Access** (R1, R2): a `users.is_admin` flag, exposed through Better Auth as a read-only
  additional field. A pure `adminAccess()` decides `ok` / `login` / `home` / `reauth` (admin login
  older than 12 hours). `requireAdmin` runs in every page and `authorizeAdminAction` in every
  Server Action; the layout does no checks.
- **Photos** (R4–R8): stored in PostgreSQL (`photo_files`), checked and re-encoded with `sharp`
  (centre 4:5 crop, at most 1600 × 2000, metadata stripped), and served from
  `/media/products/{id}.jpg` with immutable caching. With JavaScript, the browser shrinks photos
  before upload; without it, one photo per submit. Unattached uploads are swept after 24 hours.
- **Products** (R9, R10): one Zod schema for FR-008, with limits shared with the seed. Prices are
  parsed as strings into minor units. A `products.version` counter refuses stale saves. Deletes
  rely on the existing foreign keys.
- **Orders** (R12, R13): a paginated list with status filter and look-alike-tolerant number
  search. Status changes compare the expected status in a guarded update and write an
  `order_status_changes` row.
- **Storefront freshness** (R14): `updateTag("catalog")` plus
  `revalidatePath("/[locale]", "layout")` after every catalog write.
- **Confirmations** (R11): two-step forms driven by the action state, identical with and without
  JavaScript.
- **Seed** (R15): create-only for categories and occasions, and products only into an empty store.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**:
- Existing: Next.js 16.4.6 (App Router, Server Actions, `updateTag`, `revalidatePath`), React
  19.3.0 (`useActionState`, `useFormStatus`), next-intl 4, Prisma 7.10, Better Auth 1.7.23 (an
  additional user field only), Zod 4, Tailwind CSS 4.3.3, shadcn/ui on `radix-ui`, lucide-react.
- **New direct dependency**: `sharp` **0.35.5**, pinned exactly. It is already installed as
  Next.js's optional dependency for image optimization, so declaring it adds no new package to the
  install. Justified in research R5: decoding, verifying, orienting, cropping and re-encoding
  uploads on the server.

**Storage**: PostgreSQL 17 through Prisma. One migration, `admin_panel`
([data-model.md](./data-model.md)):
- `users.is_admin` and `products.version`
- `product_images.file_id` plus a CHECK
- new tables `photo_files` and `order_status_changes`
- two order indexes

Photo bytes live in `photo_files` (R4).

**Testing**:
- Vitest: `admin-access`, `money-input`, `product-input`, `photo-rules`, `photo-processing`,
  `order-status-rules`, `order-number-input`, `seed-plan`, plus the extended
  `catalog-seed` and `content-rules`.
- Playwright: `admin-access`, `admin-orders`, `admin-products`, `admin-catalog-text` and
  `admin-no-js`, with axe in both locales. The product-changing specs run in the serial
  catalog-mutating project (R18).

**Target Platform**: Modern evergreen browsers (e2e on Chromium), phones from 360 px up, a Node
server on Vercel.

**Project Type**: Web application (one Next.js app).

**Performance Goals**:
- Finding an order and marking it delivered takes under 30 s (SC-002): one search, one click, two
  submits.
- A catalog change shows on the storefront's next visit, well within 1 minute (FR-023, R14).
- A photo upload with JavaScript sends about 1 MB after shrinking in the browser.
- Server processing takes under 1 s per photo.

**Constraints**:
- Every admin form works without JavaScript (spec Edge Cases). Photo upload without JavaScript is
  one photo per submit, limited to about 4 MB on Vercel by the platform (R6).
- No `loading.tsx` in admin routes.
- Prices are integer minor units with no float arithmetic (Principle VIII).
- Logs carry ids only (FR-027).
- Arabic is right to left with no letter-spacing. Data fields carry the `lang`/`dir` of their data
  language.

**Scale/Scope**:
- A few admins, and tens to low hundreds of products with 2–8 photos each.
- Orders at most 10 per customer per day, so 25 per page.
- New pages: 10. Changed pages and components: login, account menus, seed, the session API.
- 6 Server Actions, 1 route handler, 1 operator script.
- About 16 new components, and about 10 new modules in `src/lib/admin/` plus additions to
  `money.ts` and `order-rules.ts`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | All admin text is under `admin.*` in both message files (contracts/ui-admin.md), and limits use ICU arguments. Every product, category and occasion field is edited in both languages and stored in its `*En`/`*Ar` columns. Inputs carry the data's `lang`/`dir` whatever the panel's language. Dates, numbers and prices use next-intl formatters and `Price`. Order numbers, slugs and emails are `dir="ltr"`. Admin pages are reviewed and axe-checked in both locales. | ✅ |
| II. Type safety & validation | No `any`. Every action validates with Zod (`productInputSchema`, `catalogTextInput`, `orderStatusInput`, `orderListQuery`). Photos are checked by content with sharp, never by the declared type or extension. Prices come from `parseMoneyInput` (string arithmetic). The client never supplies a trusted total: order amounts are read-only, and product prices are admin input, validated. | ✅ |
| III. Mobile-first UX | Phone layouts first: cards instead of tables, a scrollable admin nav. Pending states on every submit and on links into the panel (no `loading.tsx`, as in 006/007 R11). Field-level translated errors with focus on the first one and typed values kept. Stale, deleted, forbidden and reauth outcomes have actionable messages. Native, keyboard-usable controls with translated labels. | ✅ |
| IV. Tested commerce logic | Price conversion, product validation, access decisions, status-change rules, order-number input, photo rules and the seed plan are pure functions with unit tests (FR-028). Guarded writes (stale product, stale status) and "orders keep their prices" are covered end to end (SC-005, SC-006). | ✅ |
| V. Built only when needed | No statistics, coupons, delivery settings, customer management, role management, order editing or customer messages. No category or occasion creation (Clarification). One admin level (a boolean, not a role system). Seams kept: `OrderStatus` stays an enum; `ProductImage.path` is still the only read path, so object storage can replace `photo_files` later, and more media types can sit beside it. No speculative tables or columns: `photo_files` and `order_status_changes` are both required by the spec (FR-010, FR-022). | ✅ |
| VI. Secure by default | No new secrets or env vars. Authorization runs on the server in every page and every action, reading the role from the database each time (FR-002). Admin sessions expire for the panel after 12 h (FR-003a). The Better Auth surface stays an allowlist, and `isAdmin` has `input: false`. The first admin is granted by an operator script with no passwords (FR-005). Uploads are size-capped before decoding, pixel-capped against decompression bombs, re-encoded, stripped of EXIF/GPS, and served `nosniff` from an id-only route. Prisma only, no raw SQL. Logs carry ids only (FR-027). | ✅ |
| VII. Garden design & content | New UI uses shadcn/ui pieces (Button, Input, Textarea, Label, Card, Alert) and theme tokens. Native checkboxes, radios and selects are styled with the tokens, because Radix versions don't submit without JS (R16). Uploaded photos show the people-free reminder (US4-3). Occasion text is checked against the religious-occasion list (FR-017). The occasion illustrations are reused unchanged. | ✅ |
| VIII. Single currency & integer prices | The admin types amounts in `STORE_CURRENCY`'s major units. Fraction digits come from `Intl` for that currency, with no hard-coded currency. Values are stored as integer `priceMinor`, never through floats. All amounts are displayed through `Price`. | ✅ |
| Tech stack | Existing stack plus one justified direct dependency (`sharp`, already present transitively). The schema change is a committed migration. Hosting stays Vercel with env-only configuration. | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No constitution violations. Points to carry into
tasks and review:
- **Hosting limit (R6)**: FR-010's 10 MB limit holds with JavaScript. Without JavaScript on
  Vercel, the platform's 4.5 MB request cap applies first, and the form's no-script hint says "up
  to 4 MB". The spec now records this (FR-010, Edge Cases "No JavaScript").
- **Order-number look-alikes (R12)**: only the admin search maps them
  (`normalizeOrderNumberInput`); the customer URLs (007 `parseOrderNumberParam`) are unchanged.
  The spec's Edge Cases now say so.
- **Content rules (FR-017)**: every bilingual text field an admin types (product, category and
  occasion) is checked with `findReligiousTerm`, the same rule `content-rules.test.ts` applies to
  the seed data and messages.
- **Behaviour change (R15)**: `npm run db:seed` no longer updates existing data. CLAUDE.md's
  catalog note ("run it again whenever the sample data changes") is replaced. The seed and admin
  limits are unified in `catalog-limits.ts`. Category and occasion name limits become 50 and
  occasion descriptions 300, and `catalog-seed.test.ts` proves the current data fits.
- **Spec 007 update**: the `OrderStatus` comment and CLAUDE.md "Statuses … staff change order
  status in the database" now point to the admin panel.
- **Photo storage in PostgreSQL (R4)**: size grows with the catalog, at about 0.15–0.5 MB per
  photo. R4 states when to move to object storage.

## Project Structure

### Documentation (this feature)

```text
specs/008-admin-panel/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R18
├── data-model.md        # Phase 1: schema changes, input schemas, pure rules, read models
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes.md        # Access matrix, pages, actions, media route, script, seed, logging
│   └── ui-admin.md      # Components, message keys, accessibility checks
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                              # + User.isAdmin, Product.version, ProductImage.fileId,
│                                              #   PhotoFile, OrderStatusChange, Order indexes
├── migrations/<timestamp>_admin_panel/        # new, + CHECK constraints
├── seed.ts                                    # create-only (FR-029, R15)
└── seed-plan.ts                               # new: pure planSeed

scripts/admin-role.ts                          # new: admin:grant / admin:revoke (R3)
package.json                                   # + sharp 0.35.5, admin:grant, admin:revoke scripts
next.config.ts                                 # + serverActions.bodySizeLimit "11mb"

src/
├── app/
│   ├── media/products/[file]/route.ts         # new: serves photo_files (R8)
│   └── [locale]/
│       ├── admin/
│       │   ├── layout.tsx                     # panel heading + AdminNav (no access check)
│       │   ├── page.tsx                       # panel home
│       │   ├── orders/{page.tsx, [orderNumber]/page.tsx, actions.ts}
│       │   ├── products/{page.tsx, new/page.tsx, [productId]/page.tsx, actions.ts}
│       │   ├── categories/{page.tsx, [categoryId]/page.tsx, actions.ts}
│       │   └── occasions/{page.tsx, [occasionId]/page.tsx, actions.ts}
│       └── (auth)/login/{page.tsx, actions.ts} # + admin/adminReauth reasons, replaced-session cleanup
├── components/
│   ├── admin/                                 # new: nav, page header, notice, order filters/table/detail,
│   │                                          #      status form, pagination, product table/form, slug field,
│   │                                          #      care tips, photo manager, delete form, catalog text form/list
│   ├── layout/{account-menu,header-account}.tsx # + Admin panel link
│   └── auth/login-form.tsx                    # + reason notes
├── lib/
│   ├── admin/                                 # new
│   │   ├── access-rules.ts                    # pure: adminAccess, 12 h rule
│   │   ├── access.ts                          # server-only: requireAdmin, authorizeAdminAction
│   │   ├── product-input.ts                   # pure: productInputSchema
│   │   ├── catalog-text-input.ts              # pure: category/occasion schemas
│   │   ├── order-status-rules.ts              # pure
│   │   ├── photo-rules.ts                     # pure: formats, sizes, crop box
│   │   ├── photo-processing.ts                # server-only: sharp pipeline
│   │   ├── photo-store.ts                     # server-only: insert, read, sweep, pending count
│   │   ├── product-store.ts                   # server-only: list, read, create, guarded update, delete
│   │   ├── order-admin-store.ts               # server-only: list, detail, guarded status change
│   │   ├── catalog-text-store.ts              # server-only: categories/occasions
│   │   ├── revalidate-catalog.ts              # server-only: updateTag + revalidatePath (R14)
│   │   ├── slugify.ts                         # pure
│   │   ├── action-state.ts                    # AdminActionState
│   │   └── log.ts                             # ids-only logging
│   ├── auth/{auth.ts, public-session.ts}      # + isAdmin field
│   ├── catalog/
│   │   ├── catalog-limits.ts                  # new: shared limits (R15)
│   │   ├── content-rules.ts                   # new: religious-occasion terms (moved from the test)
│   │   └── product-schema.ts                  # uses catalog-limits
│   ├── checkout/order-rules.ts                # + normalizeOrderNumberInput
│   └── money.ts                               # + parseMoneyInput, formatMinorForInput, currencyFractionDigits
messages/en.json, messages/ar.json             # admin.*, accountMenu.admin, auth.login.reasons.admin*
CLAUDE.md                                      # + "Admin panel" architecture entry; seed and status notes updated

tests/
├── unit/{admin-access,money-input,product-input,photo-rules,photo-processing,
│         order-status-rules,order-number-input,seed-plan}.test.ts
│        (+ catalog-seed.test.ts, content-rules.test.ts updated)
└── e2e/
    ├── admin-access.spec.ts
    ├── admin-orders.spec.ts
    ├── admin-products.spec.ts                 # catalog-mutating project (serial, last)
    ├── admin-catalog-text.spec.ts             # catalog-mutating project
    ├── admin-no-js.spec.ts                    # catalog-mutating project
    └── helpers/admin.ts                       # make admin, age session, generate test photos
playwright.config.ts                           # cart-limits project becomes "catalog-mutating"
```

**Structure Decision**: the existing single Next.js app. Admin logic gets its own `src/lib/admin/`
and `src/components/admin/` folders beside `catalog/`, `cart/` and `checkout/`. Routes follow the
page pattern in CLAUDE.md under `src/app/[locale]/admin/`. The only route outside the locale tree
is the media handler, like `src/app/api/`.

## Complexity Tracking

| Deviation | Why it's needed | Simpler alternative rejected because |
|-----------|-----------------|--------------------------------------|
| Native checkboxes, radios and selects styled with the theme tokens instead of shadcn/ui's Radix `Checkbox`/`RadioGroup`/`Select` (Principle VII "UI components MUST use shadcn/ui") | Every admin form must work without JavaScript (spec Edge Cases). Radix renders these controls as buttons that only submit after hydration (R16). The store already does this in `shop-filters.tsx` and the checkout forms. | Radix controls with hidden-input fallbacks would need two implementations of each control and still fail before hydration. |
