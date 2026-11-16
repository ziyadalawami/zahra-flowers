<!--
Sync Impact Report (temporary; remove before committing)
- Version change: 1.2.0 → 1.3.0 (MINOR: occasions content rule changed)
- Modified principles: VII. Garden-Inspired Visual Design & Content Rules (occasions rule
  rewritten as its own bullet; "birthday" removed from the allowed occasions)
- Added sections: none
- Removed sections: none
- Follow-up: existing content still mentions birthdays (home copy in messages/en.json:70 and
  messages/ar.json:70, tulip description in prisma/seed-data/products.ts:32 and :34);
  update it in a feature change.
- Follow-up TODOs: none
-->

# Flower Store Constitution

## Core Principles

### I. Bilingual by Default (English + Arabic, Full RTL)

- Every user-facing string MUST come from next-intl translation files; hardcoded UI text in
  components, pages, emails, metadata, or error messages is prohibited.
- Every translation key MUST exist in both `en` and `ar` message files. A missing key in either
  locale is a defect.
- Product-facing data (product names, descriptions, flower info such as scent, meaning, and care
  tips, categories, and occasions) MUST be stored in both English and Arabic in the database.
- Layouts MUST render correctly in RTL: use logical CSS properties / Tailwind logical utilities
  (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) instead of `left`/`right`
  variants, set `dir` and `lang` on the root element per locale, and mirror directional icons.
- Dates, numbers, and currency MUST be formatted through locale-aware formatters, never by
  string concatenation.

**Rationale**: Arabic is a first-class market, not a translation afterthought. Retrofitting RTL
and bilingual data is far more expensive than building them in from the start.

### II. Type Safety & Server-Side Validation

- TypeScript `strict` mode MUST be enabled. The `any` type is prohibited (explicit or implicit);
  use `unknown` with narrowing when a type is genuinely unknown.
- All user input (forms, Server Actions, route handlers, query/search params) MUST be validated
  on the server with Zod before use. Client-side validation is allowed for UX but never replaces
  server validation.
- Zod schemas SHOULD be the single source of truth for input shapes, with TypeScript types
  derived via `z.infer`.
- Prices and order totals MUST be computed on the server from database values; client-submitted
  prices or totals MUST NOT be trusted. Monetary amounts MUST NOT use floating-point arithmetic
  (store as integer minor units or Prisma `Decimal`).

**Rationale**: Strict typing catches defects at compile time; server validation is the only
reliable defense against malformed or malicious input, especially for orders and money.

### III. Mobile-First, Clear User Experience

- UI MUST be designed for small screens first and progressively enhanced for larger
  breakpoints.
- Every async user action and data-loading view MUST show a loading state (e.g. `loading.tsx`,
  Suspense fallbacks, pending button states).
- Every failure the user can encounter MUST show a clear, translated, actionable error message
  (e.g. `error.tsx`, `not-found.tsx`, field-level form errors). Raw stack traces or technical
  errors MUST NOT be shown to users.
- Interactive elements MUST be keyboard-accessible and have accessible labels in both locales.

**Rationale**: Most flower orders are placed on phones, often under time pressure for a gift;
users must always know what is happening and how to recover.

### IV. Tested Commerce Logic

- Important business logic MUST have automated tests, at minimum: checkout and order
  creation, price and total calculation, stock/availability checks, and delivery date
  validation.
- Such logic MUST live in plain, framework-independent functions (e.g. under `src/lib/`) so it
  can be unit-tested without rendering UI or calling the network.
- Tests for the above MUST pass before a change is merged. Broad UI test coverage is not
  required.

**Rationale**: Bugs in prices, stock, or checkout cost money and customer trust directly;
focusing tests there gives the most protection for the least effort.

### V. Extensible Scope, Built Only When Needed

- The current scope is: browsing flowers and bouquets, viewing flower information, and ordering
  delivery for a specific date with a gift message.
- Planned future phases MUST NOT be implemented until they are specified in their own feature
  spec. They are:
  - online payments, delivery time slots, reviews, coupons, and a bouquet builder;
  - customer reviews with customer photos of their bouquets;
  - a 360° product view;
  - short unboxing videos on product pages;
  - an "our journey" section showing how flowers are prepared and delivered.
- Designs MUST NOT block these phases: e.g. order status and payment fields kept extensible,
  delivery modelled so a time slot can be added later, price calculation isolated in one place
  so discounts can plug in, products modelled so composition can be added, product media
  modelled so more than one image (and later 360° sets and videos) can be attached, product
  page layouts leaving room for a reviews area and a media gallery, and the content and
  navigation structure able to take an editorial section such as "our journey".
- Speculative abstractions, unused tables, or placeholder UI for future phases are prohibited.

**Rationale**: Keeping seams open avoids costly rewrites later, while YAGNI keeps the current
codebase small and shippable.

### VI. Secure by Default

- Secrets (database URLs, auth secrets, API keys) MUST live only in environment variables /
  `.env*` files, which MUST be git-ignored. A committed `.env.example` with placeholder values
  is allowed.
- Authentication MUST use an established, maintained auth library; custom password hashing or
  session handling is prohibited.
- Authorization MUST be enforced on the server for every protected action and route (e.g. admin
  operations, a customer's own orders); hiding UI is not access control.
- Database access MUST go through Prisma; raw SQL is allowed only with parameterized queries.

**Rationale**: The store handles customer personal data and delivery addresses; leaked secrets
or broken access control are the most likely and most damaging failures.

### VII. Garden-Inspired Visual Design & Content Rules

**Content rules** (non-negotiable):

- Religious occasions (for example Christmas, Halloween, Easter, Eid, Ramadan) MUST NOT appear
  in occasions, categories, copy, imagery, or promotions.
- Occasions are general, non-religious celebrations: anniversary, graduation, new baby, get well
  soon, thank you, congratulations, sympathy, just because.
- Images and illustrations MUST NOT show people. No faces anywhere, including in icons,
  avatars, placeholders, and stock photos.
- Illustrations MUST be delicate and colorful, built from simple shapes, with no detailed
  features.

**Visual design**:

- The mood is soft, elegant, fresh, and delicate; the site MUST feel like entering a garden.
- Large, professional, real-life flower photos MUST be the main visual element. Illustrations
  support photos; they do not replace them.
- Product photos MUST share one consistent style, and bouquets MUST be shown in flat-lay
  (top-down) photos.
- UI components MUST use shadcn/ui, styled to match the theme (the `@theme` colors and fonts),
  not left in their default look.
- Every page MUST look equally good in English and in Arabic (RTL): spacing, alignment, image
  cropping, and typography are reviewed in both locales, not only translated.

**Rationale**: The store sells beauty and feeling; a consistent, garden-like look built on real
flower photos is what earns trust. The content rules keep the brand welcoming to every customer
and consistent in both markets.

### VIII. Single Currency & Integer Prices

- The store sells in one currency. That currency MUST be set by a single configuration value,
  which defaults to USD; currency codes or symbols MUST NOT be hard-coded anywhere else.
- Prices and every other monetary amount MUST be stored and calculated as integers in the
  currency's smallest unit (cents for USD), never as decimal or floating-point values. Where
  Principle II allows Prisma `Decimal` for money, this principle takes precedence.
- Prices MUST be shown through the locale-aware currency formatter, so each amount follows the
  conventions of the current language (English or Arabic). Building a price string by hand is
  prohibited.

**Rationale**: One configured currency keeps every price consistent and lets the store change
market with one edit; integer amounts make rounding errors impossible; locale-aware formatting
makes prices read naturally in both languages.

## Technology Stack & Constraints

- **Framework**: Next.js (App Router) with TypeScript. Prefer Server Components; use Client
  Components only where interactivity requires them.
- **Styling**: Tailwind CSS, using logical (RTL-safe) utilities.
- **UI components**: shadcn/ui, themed to the project's `@theme` tokens and checked for RTL
  (Principle VII). Components are added as each feature needs them; the plan that first adds
  shadcn/ui records its runtime dependencies.
- **Database**: PostgreSQL (hosted) accessed via Prisma. Schema changes MUST go through Prisma
  migrations committed to the repository.
- **Internationalization**: next-intl with locale-prefixed routes for `en` and `ar`.
- **Validation**: Zod.
- **Authentication**: an established auth library (selected in the first plan that requires
  authentication).
- **Deployment**: Vercel. The app MUST build and run with configuration supplied solely via
  environment variables.
- New runtime dependencies MUST be justified in the relevant plan; prefer the stack above over
  adding overlapping libraries.

## Naming Conventions & Development Workflow

**Naming conventions** (MUST be followed):

| Item | Convention | Example |
|------|------------|---------|
| Variables and functions | camelCase | `calculateOrderTotal` |
| React components, types, interfaces | PascalCase | `ProductCard`, `OrderInput` |
| Constants | UPPER_SNAKE_CASE | `MAX_GIFT_MESSAGE_LENGTH` |
| Files and folders | kebab-case | `product-card.tsx`, `gift-message/` |
| Prisma models | PascalCase | `Product`, `OrderItem` |
| Prisma fields | camelCase | `deliveryDate` |
| Database tables and columns | snake_case via `@@map` / `@map` | `order_items`, `delivery_date` |
| Environment variables | UPPER_SNAKE_CASE | `DATABASE_URL` |
| Translation keys | camelCase, grouped by feature | `cart.emptyMessage` |

**Workflow**:

- Commits MUST follow Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`,
  `chore:`).
- Before merging, a change MUST pass type-checking, linting, and the tests required by
  Principle IV.
- Each feature follows the Spec Kit flow (specify → plan → tasks → implement); plans MUST
  include a Constitution Check against the principles above.

## Governance

- This constitution supersedes conflicting practices, conventions, or ad-hoc decisions in this
  repository.
- Amendments are made by updating this file (via `/speckit-constitution`), with the change
  described in the commit message and the version bumped per the policy below.
- **Versioning policy** (semantic versioning):
  - MAJOR: removal or backward-incompatible redefinition of a principle or governance rule.
  - MINOR: a new principle or section, or materially expanded guidance.
  - PATCH: clarifications, wording, or typo fixes with no change in meaning.
- **Compliance**: every plan MUST pass a Constitution Check before implementation, and every
  code review MUST verify compliance. Any deviation MUST be documented with justification in the
  plan's Complexity Tracking section, or the constitution amended first.

**Version**: 1.3.0 | **Ratified**: 2026-11-13 | **Last Amended**: 2026-11-16
