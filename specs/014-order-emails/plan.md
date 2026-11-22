# Implementation Plan: Order Email Notifications

**Branch**: `014-order-emails` | **Date**: 2026-11-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/014-order-emails/spec.md`

## Summary

Customers get a confirmation email when they place an order and an email for each status change, in the language of the page the order was placed from. Staff can untick "Notify the customer by email" on the confirmation step of a status change. All five store emails (two new order types, three existing auth types) share one new branded layout with the Zahra logo.

Approach: a new nullable `orders.locale` column is written at placement. The three Server Actions that place, change or cancel orders schedule the email with `after()`, so it is sent once the response is out, tried once, and never blocks or undoes the change. Pure builders turn a single order read into a view and the view into HTML and plain text. The existing string renderer becomes a table-based, block-based layout, with colors taken from `design-tokens.ts`. The header rebuilds the site's stacked logo: the flower mark as a PNG (rendered from the real SVG by a dev script) over the store name as live text, so the name shows even with images blocked. No new runtime dependency.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (`after()` from `next/server`), next-intl ^4.15.1 (`createTranslator`, `createFormatter`), Prisma 7.10, Zod 4, Resend over HTTPS (existing `sendEmail`). Dev only: Playwright Chromium and `react-dom/server` for the logo script.

**Storage**: PostgreSQL 17, one new nullable column `orders.locale` with a CHECK constraint.

**Testing**: Vitest (layout, templates, status kind, locale fallback), Playwright e2e reading `.outbox/` (with polling, since sending happens after the response), and a manual check in email apps.

**Target Platform**: Vercel (Node runtime; `after()` is backed by `waitUntil`), plus email clients: Gmail web and apps, Apple Mail, Outlook web and Windows.

**Project Type**: Web application (single Next.js project).

**Performance Goals**: Placing an order or changing a status takes at most 0.5 s longer than before, even when the email service fails (SC-004). The email reaches the provider within 1 minute (SC-001).

**Constraints**: Send once with no retry or queue (clarification Q1). Logs carry ids only. The email layout must work without `<style>` support, without images and in forced dark mode. Every string comes from both message files.

**Scale/Scope**: Two new email types (confirmation, and status with six wordings), three restyled ones, about 1 to 3 emails per order, low volume (at most 10 orders per store day by 007's limit).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | All email text (subjects, headings, labels, footer, status names, plain text) comes from `emails.*` in both message files; `lang`/`dir` on the document and tables; `text-align: start`/`end` only; Arabic never letter-spaced; dates, prices and slots through next-intl formatters (R4, R8, R9). The admin checkbox label and hint are in both files. | Pass |
| II. Type safety, server validation | `notifyCustomer` validated by Zod in `orderStatusInputSchema`; no `any`; emails use stored order values only. | Pass |
| III. Mobile-first, clear UX | Fluid layout from 320 px, 44 px button (R5, R7); the admin success notice says whether the customer was emailed; the checkbox is native, labelled and keyboard accessible. Email failures show no error by design (FR-020) and are logged. | Pass |
| IV. Tested commerce logic | `statusEmailKind`, `orderEmailLocale`, `buildOrderEmailView` and the templates are pure functions with unit tests; e2e covers sending rules (R14). | Pass |
| V. Built only when needed | No queue, retry, email history, preferences or staff alerts (clarifications, spec Assumptions). One column, no new tables. | Pass |
| VI. Secure by default | No new secrets; Resend key stays in env. Emails go only to the account email (FR-022); logs carry ids, order numbers and types only (R13); every value is escaped. Admin action keeps `authorizeAdminAction` first; customer cancel keeps the session check. | Pass |
| VII. Garden design, content rules | Theme colors from `design-tokens.ts`; the logo with its sprig is the only image; no faces, no religious content. Emails can't use shadcn/ui (HTML email), so they follow the theme tokens instead; the admin checkbox is a native input styled with theme tokens beside the shadcn `Label`. This deviates from "UI components MUST use shadcn/ui" and is justified under Complexity Tracking. | Pass (justified deviation) |
| VIII. Single currency, integer prices | Amounts are the stored minor-unit values in the order's own `currency`, formatted by `formatStorePrice` (moved to `src/lib/money.ts`); line prices are integer products; nothing is recomputed from floats (R9). | Pass |
| Stack & workflow | No new runtime dependency (Playwright and `react-dom` are already installed, used only by a dev script). Schema change through a Prisma migration. | Pass |

**Post-design re-check** (after Phase 1): the design keeps every gate above. The only shared-code moves are `formatStorePrice` into `src/lib/money.ts` and the rewrite of `renderEmail` into `renderEmailLayout`. Both are covered by existing and new unit tests.

## Project Structure

### Documentation (this feature)

```text
specs/014-order-emails/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── emails.md                # layout, all five types, sending and testing rules
│   └── admin-status-notify.md   # the "Notify the customer by email" box
├── checklists/requirements.md
└── tasks.md                     # /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                  # Order.locale
└── migrations/<timestamp>_order_locale/           # column + CHECK orders_locale_valid

public/email/
└── logo-mark.png                                  # the flower mark, generated by scripts/render-email-logo.ts

scripts/render-email-logo.ts                       # npm run email:logo (dev only)

messages/en.json, messages/ar.json                 # emails.common.*, emails.orderConfirmation.*,
                                                   # emails.orderStatus.*, admin.orders.notifyCustomer*

src/lib/email/
├── render.ts                # renderEmailLayout (blocks, header, button, footer), EmailType
├── email-theme.ts           # colors picked from COLOR_TOKENS, font stacks, logo URL
├── send-email.ts            # OutgoingEmail.meta written by the file transport
└── templates/
    ├── verification.ts      # moved onto the layout, same text
    ├── password-reset.ts    # moved onto the layout, same text
    ├── password-changed.ts  # moved onto the layout, same text
    ├── order-confirmation.ts
    └── order-status.ts

src/lib/money.ts                                   # formatStorePrice moved here
src/components/catalog/price.tsx                   # imports formatStorePrice

src/lib/checkout/
├── order-store.ts            # placeOrder writes locale
├── order-status.ts           # statusEmailKind
├── order-email-view.ts       # OrderEmailView, buildOrderEmailView, orderEmailLocale (pure)
├── order-email-store.ts      # readOrderForEmail (server-only)
├── order-email.ts            # sendOrderConfirmationEmail / sendOrderStatusEmail: read, build,
│                             # send, log; never throws (server-only)
└── log.ts                    # logOrderEmailEvent

src/lib/admin/order-status-rules.ts                # orderStatusInputSchema.notifyCustomer
src/components/admin/order-status-form.tsx         # checkbox on the confirmation step

src/app/[locale]/checkout/actions.ts               # after(() => sendOrderConfirmationEmail)
src/app/[locale]/admin/orders/actions.ts           # after(() => sendOrderStatusEmail) when notified
src/app/[locale]/orders/[orderNumber]/actions.ts   # after(() => sendOrderStatusEmail) on cancel

tests/unit/
├── email-layout.test.ts
├── email-templates.test.ts          # existing, plus layout checks
├── order-email-templates.test.ts
├── order-email-view.test.ts         # view building and orderEmailLocale
└── order-status.test.ts             # statusEmailKind added

tests/e2e/
├── order-emails.spec.ts
└── helpers/outbox.ts                # new types, meta, waitForEmail, countEmails
```

**Structure Decision**: Single Next.js project, following the existing split: pure rules and builders under `src/lib/` (unit-tested), server-only reads and sends beside them, and the Server Actions only decide whether to send and schedule it. Order-email code lives in `src/lib/checkout/` next to the order store and status rules. Generic email code (layout, theme, transport) stays in `src/lib/email/`.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Principle VII, "UI components MUST use shadcn/ui": the "Notify the customer by email" box is a native `<input type="checkbox">` (styled with theme tokens, labelled with the shadcn `Label`), not a shadcn `Checkbox`. | Every admin page must work without JavaScript (008), and an unticked box must post nothing so the server reads "don't notify" (research R12). The project already uses native checkboxes for the same reason in `product-form.tsx`, `photo-manager.tsx`, `delivery-settings-form.tsx`, `checkout-details-form.tsx`, `place-order-form.tsx` and `shop-filters.tsx`. | The shadcn `Checkbox` (on the already-installed `radix-ui`) renders a `<button role="checkbox">` that can't be toggled before hydration and only adds its hidden form input on the client, so without JavaScript the box could neither be unticked nor submitted. |

**Emails** don't use shadcn/ui at all: they are HTML email, where React components and stylesheets don't apply. That isn't a deviation (Principle VII covers site UI), and they follow the theme tokens instead (research R5).
