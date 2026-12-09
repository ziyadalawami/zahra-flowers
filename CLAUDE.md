# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project Overview

Zahra, a bilingual flower store: English and Arabic, with full right-to-left (RTL) support for Arabic. Each feature has its spec, plan, research and contracts in `specs/NNN-name/`. Read that folder before changing a feature:

| Spec | Feature |
|------|---------|
| 001 site-foundation | locale routing, header, footer, language switch |
| 002 user-auth | sign-up with email verification, login, password reset, throttling |
| 003 design-system | the garden theme, shadcn/ui, logo, hero slider, `/style-guide` |
| 004 product-catalog | categories, shop, product pages with gallery and flower info, seed data |
| 005 shop-discovery | eight occasions, name search, filters, home page |
| 006 shopping-cart | guest (cookie) and account carts, merged at login |
| 007 checkout | checkout, orders, "My orders" |
| 008 admin-panel | staff orders, products, photos, category and occasion text |
| 009 user-profile | "My account": name, phone, saved addresses, password |
| 010 product-extras | sorting, pagination, swipe gallery, main and hover photos |
| 011 product-inventory | stock counts, sold-out, low-stock admin views |
| 012 delivery-slots-fee | Morning/Afternoon/Evening slots with capacity, one delivery fee |
| 013 order-tracking-cancel | five statuses, customer timeline, cancelling a Pending order |
| 014 order-emails | order confirmation and status emails, one branded email layout |
| 015 card-payments | card (test mode) or cash on delivery, payment status, expiry |
| 016 wishlist | hearts, "My wishlist" (100 max) |
| 017 product-reviews | reviews with photos, staff approval, ratings |
| 018 discount-coupons | staff-managed coupons applied at checkout |
| 019 admin-customers-formatting | read-only admin customer list; one set of number and date rules |
| 020 roles-security-hardening | admin-only checks on every admin entry, ownership checks, device rate limits, input review, cookies and headers |
| 021 google-login | "Log in / Sign up with Google", linking by email, "Set a password" for Google-only accounts |
| 022 admin-dashboard | admin home dashboard: period picker, sales cards, orders placed per day, top products, orders by status, stock alerts |
| 023 offline-forms | forms held while offline with an amber "You're offline" toast, the "couldn't reach the store" error page, the offline notice |

The storefront and admin redesign (2026-11, branch `site-redesign`, merged) has no spec. Its rules are under **Design system** below.

## Architecture

- **Locale routing.** Every URL starts with `/en` (default, LTR) or `/ar` (RTL), set by `localePrefix: "always"` in `src/i18n/routing.ts`. `src/proxy.ts` (Next 16's replacement for `middleware.ts`) wraps next-intl's middleware and changes two things:
  - It removes `Accept-Language`, so the browser language is never used. A URL without a prefix goes to the `NEXT_LOCALE` cookie's locale, or to English.
  - It removes any `NEXT_LOCALE` Set-Cookie header. Only `LanguageSwitch` writes that cookie.
  - It answers a `POST` larger than its page allows with 413 (`maxBodyBytes` in `src/lib/request-size.ts`: 11 MB for `/{locale}/admin/products` and `/{locale}/reviews`, 1 MB elsewhere).
- **Layouts.** `src/app/layout.tsx` only passes its children through. `src/app/[locale]/layout.tsx` renders `<html lang dir>` (from `getDirection` in `src/i18n/locale-config.ts`), the fonts, the header and footer, `NextIntlClientProvider`, and `CartProvider` with `WishlistProvider` inside it. `src/app/not-found.tsx` handles requests without a valid locale. `[locale]/[...rest]/page.tsx` shows the translated 404 page.
- **Page pattern** (see any `src/app/[locale]/*/page.tsx`):
  1. `resolveLocale(params)` (`src/i18n/resolve-locale.ts`) checks the locale and calls `setRequestLocale`.
  2. `getTranslations({ locale, namespace })` reads the text.
  3. `generateMetadata` uses `buildPageMetadata` (`src/lib/page-metadata.ts`), which adds hreflang links with `x-default` (the layout adds none). Indexable pages also get a canonical address and link-preview tags: the page's own photo (products, occasions) or the store's preview image (`src/lib/share-image.ts`, one per language). `noIndex` pages get neither.
  4. Pages that belong in the navigation go in `NAV_ITEMS` (`src/lib/nav-items.ts`).
- **Search engines.** `src/app/sitemap.ts` lists every indexable page in both languages (refreshed hourly) and `src/app/robots.ts` closes the private sections; their rules are in `src/lib/seo/sitemap-rules.ts`. Vercel previews are closed to crawlers. `favicon.ico`, `apple-icon.png` and `icon.svg` are in `src/app/`.
- **Static vs dynamic.** Home, `/products/{slug}`, `/occasions` and `/about` (its delivery times table) are prerendered from the database with `revalidate = 300`, so **`npm run build` needs the database running and migrated**. `/shop`, `/shop/{category}` and `/occasions/{occasion}` render per request, because they read the sort, filters and page from the address; their reads go through `unstable_cache` (tag `catalog`, kept in `.next/cache` across rebuilds). Account-specific data reaches static pages from the browser: the header session (`useSession`), the cart count (`GET /api/cart`), saved hearts (`GET /api/wishlist`) and the review prompt (`GET /api/reviews/status`). Cart, checkout, orders, account, wishlist, reviews and admin pages are dynamic and `noindex`.
- **No `loading.tsx`** on catalog, cart, checkout, order, account or admin routes. Streamed content never appears without JavaScript, and unknown slugs would return status 200 (004 research R15). Links into dynamic pages show `PendingLinkIndicator` instead. Only the `(auth)` group has a `loading.tsx`.
- **Forms and Server Actions.** Every form posts to a Server Action next to its page and works without JavaScript. Pass the action straight to `useActionState` and send `locale` as a hidden field (see `src/components/cart/add-to-cart-form.tsx`). **Don't `.bind()` Server Actions in client components**: on a no-JavaScript post, React's server renderer suspends forever and pins a CPU core. `no-bound-actions.test.ts` rejects it. Two-step actions (delete, status change, cancel) post `intent=review`, then `intent=confirm`. Stale writes are refused through `version` columns or an expected status. While the device is offline, `OfflineSubmitGuard` (in the locale layout) holds every submit, so nothing is sent and the page keeps its values, and `OfflineSubmitToast` (one amber `warning` toast in the cart's toast corner) says so until the connection returns. Forms need nothing of their own. A request lost on the way reaches `error.tsx`, which says the result can't be confirmed (`isConnectionError`).
- **Auth** (`src/lib/auth/`): Better Auth (`auth.ts`) uses the Prisma adapter and 30-day sessions that are never extended. Forms call `auth.api.*` from Server Actions inside `runWithEmailLocale`, not Better Auth's HTTP API. `src/app/api/auth/[...all]/route.ts` serves only `GET get-session`, `POST sign-out` and, while Google login is on, `GET callback/google`. Never reveal whether an email has an account (FR-035).
  - Google login (021): `GOOGLE_LOGIN` is `google` (real client), `fake` (tests and local; refused in production) or unset (no button). The start action `src/app/[locale]/(auth)/google-actions.ts` sets the short-lived `google_login` cookie (return path, pending heart) and redirects to Google; Better Auth's callback ends at the finish route `src/app/[locale]/(auth)/login/google/route.ts`, which runs the shared post-login steps (`after-login.ts`: guest cart, heart) or shows one of four `?google=` messages. The hooks in `google-hooks.ts` refuse emails Google hasn't verified, keep no Google tokens, allow one Google account per user, remove the password of an unverified account they link, and send the `googleLinked` email. The fake provider (`fake-google.ts`, page `src/app/test-google/authorize/`) uses the same callback. Google-only accounts get "Set a password" on My account, which sends the reset email (`password-reset-request.ts`).
  - Limits (`throttle.ts`, `throttle-store.ts`): login per email and device; per device, 5 sign-ups an hour, 5 reset requests and 5 verification resends in 15 minutes, 20 Google login starts in 15 minutes; coupons 10 failures per customer and 30 per device in 15 minutes. Refusals say how long to wait.
  - Cookies: the session and guest cart cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` exactly when `BETTER_AUTH_URL` is https (`SECURE_COOKIES` in `env.ts`, rule in `cookie-policy.ts`). Production must be https. There is no session cookie cache, so a role change applies on the next request.
  - `next.config.ts` sends basic browser protections on every response (no framing, `nosniff`, HSTS, referrer policy) and no `X-Powered-By`. There is deliberately no script content security policy.
- **Admin access** (`src/lib/admin/`): every admin page calls `requireAdmin(locale, returnPath)` and every admin action calls `authorizeAdminAction` first (`admin-entries.test.ts` checks every listed page and action; add new ones to its lists). The layout checks nothing. The role is `users.isAdmin`, changed only by `npm run admin:grant` or `npm run admin:revoke`. Admin logins older than 12 hours must log in again.
- **Pure rules vs stores.** Business rules live in plain, tested modules (`*-rules.ts`, `order-status.ts`, `delivery-slots.ts`, `order-pricing.ts`, `coupon-rules.ts`, `payment-rules.ts`, …), with tests in `tests/unit/`. Database writes live in server-only `*-store.ts` files. Each writing transaction locks rows in one fixed order: user → delivery settings → slot → coupon → products.
- **Orders and money paths:**
  - `orderTotals` (`src/lib/checkout/order-pricing.ts`) is the only place prices are added up.
  - `placeOrder` (`order-store.ts`) checks the reviewed snapshot against live values and takes stock with `takeStock` (`src/lib/catalog/stock-store.ts`), all in one transaction.
  - Every status write goes through `applyStatusChange` (`order-status-store.ts`), which also handles stock, payment status and refund flags.
- **Payments** (`src/lib/payments/`): `PAYMENT_PROVIDER=stripe` (test keys only) or `fake`. The fake gateway signs its events and sends them to the real webhook, so tests run the same code path as Stripe. Overdue unpaid card orders are cancelled mainly by `sweepOverduePayments`, so **any new page or action that reads stock, slots or a customer's orders must call it first**. The `vercel.json` cron runs only once a day (Vercel Hobby limit, so don't make it more frequent).
- **Emails** (`src/lib/email/`): one branded layout (`render.ts`, colors from `email-theme.ts`). Order emails are sent inside `after()` once the change is committed. They are never awaited or retried, and they use `orders.locale`. The `file` transport writes JSON with `meta`, which e2e tests read with `waitForEmail`.
- **Catalog data:**
  - Only `src/lib/catalog/localize.ts` reads `*En`/`*Ar` fields, with no fallback to the other language.
  - Sample product photos are `public/images/products/{slug}-{n}.jpg` (4:5, 1600 x 2000). Admin and review uploads are re-encoded by `sharp`, stored in the database, and served by `src/app/media/`.
  - Customer views get `inStock`, never the stock count.
- **Formatting** (019, `src/lib/locale-format.ts`): every number and date uses the helpers (`formatCount`, `formatDate`, `formatDeliveryDate`, `formatTime`, `formatChartDay` for the dashboard chart's labels, …) and prices use `Price`/`formatStorePrice`. They pin `numberingSystem: "latn"`, so both languages show Western digits. Messages write `{x, number, latn}`, and Arabic plurals need all six forms. `no-direct-formatting.test.ts` rejects `format.number(`, `toLocale*String(` and `new Intl.*Format(` elsewhere.
- **Logs** in each `log.ts` carry ids, order numbers and reason keys, never emails, names, phones, addresses, gift messages, tokens or card details.
- **Design system** (003 plus the 2026-11 redesign):
  - Theme colors are hex variables in `:root` of `src/app/globals.css`, mapped by `@theme inline`. There is no `tailwind.config`. When you change a color, also change `src/lib/design-tokens.ts`; `theme-contrast.test.ts` checks that they match and meet WCAG AA.
  - Brand "twin script" (2026-11-27): one family draws both scripts in each role. Alexandria sets headings, the logo and twin words (`font-display`, light 300 headings). IBM Plex Sans and IBM Plex Sans Arabic set the text, switching through `:lang(ar)`. Nothing is italic. An `<em>` in a heading message is the accent word, set heavier and in rose. Arabic never gets letter-spacing. `label-text` is the small sentence-case label style for nav, buttons, table heads and badges.
  - Twin words replace eyebrow labels: `TwinWord` (`src/components/brand/twin-word.tsx`) shows a heading's name in the other language, large and faint, read from the other locale's messages (a `twin` key, `getTwinLocale`). They appear on the home page and the page openings only, never on cart, checkout, account, auth or admin. They are decorative and `aria-hidden`. Labels never get a short rule in front. The logo is "Zahra زهرة", with the page's own language first.
  - Page openings: the home page has the full-bleed one-photo hero (`HomeHero`, `src/lib/home-hero.ts`, about four fifths of the screen tall so the page below shows), the twin word large across the top of the photo. About and Contact are story pages. Shopping pages use the text-only `PageIntro` (`src/components/page-intro.tsx`). Contact uses `ArchWindow` (`src/components/arch-window.tsx`, the same arched window as the home page's occasion index, with its pointer pan), and auth pages use a centred card. New pages follow one of these patterns.
  - Logo: `SiteLogo` (`src/components/brand/`) is the bloom mark beside "Zahra زهرة": a five-petal flower seen from the side and a little above (2026-12-03), drawn by the pure `src/lib/brand/bloom-geometry.ts`. `BloomMark` shows it open; the header's `AnimatedBloomMark` is a bud that opens on hover. Emails show the same stacked logo: the `BloomMark` image (drawn by `npm run email:logo`) over "Zahra زهرة" and "Flowers" as text. After changing the flower, run `npm run email:logo` and `npm run share:images` (which also writes `src/app/icon.svg`).
  - Each occasion has one studio photo (`src/components/occasions/occasion-photos.ts`), not an illustration. Every photo is listed in `src/assets/images/CREDITS.md`.
  - Corners are soft (`--radius` 0.5rem): buttons, fields and chips are soft rectangles, never pills. Only true circles (hearts, dots, count badges, icon-only round buttons) use `rounded-full`. A selected state is rose.
  - Category rows (`CategoryNav`): `look="editorial"` (Shop, Occasions: Alexandria light, space between links, current link rose and underlined; the header and footer links match it) or `look="quiet"` (My account, admin: labels, current link on a rose shape). Both stay on one line, snap to whole links, and show chevrons in small hairline circles (`CategoryTabsScroll`) only on a side with more, moving two links per click.
  - Icons are Lucide at `strokeWidth={1.25}`. The one exception is Google's own "G" on the Google button (`public/images/brand/google-g.svg`, unaltered). Motion takes 150–200 ms, except the entrances defined in `globals.css`. With reduced motion, a global rule in `globals.css` keeps only colour, opacity and shadow in every transition (fades stay, movement goes), and each keyframe animation sets its own fallback. To stop a transition entirely use `motion-reduce:duration-0`; `motion-reduce:transition-none` is overridden.
  - `/style-guide` (not indexed, not in the navigation) shows every UI piece. Check new pieces on `/en/style-guide` and `/ar/style-guide`.
- **Folders:**
  - `messages/en.json`, `messages/ar.json`: all text. `src/types/next-intl.d.ts` types the keys from `en.json`.
  - `src/i18n/`: routing, navigation helpers, request config, direction helpers
  - `src/app/[locale]/`: pages, with their Server Actions beside them. Auth pages are in `(auth)/` and staff pages in `admin/`.
  - `src/app/api/`: auth allowlist, cart, wishlist, reviews status, payment webhook and expiry cron. `src/app/media/`: uploaded photos.
  - `src/components/<feature>/`: one folder per feature (`catalog`, `cart`, `checkout`, `orders`, `account`, `admin`, `wishlist`, `reviews`, `payments`, `occasions`, `home`, `about`, `contact`, `layout`, `auth`, `brand`, `style-guide`)
  - `src/components/ui/`: shadcn/ui components (RTL mode). They are edited copies, so change them in place. Labels come in as props.
  - `src/lib/<feature>/`: rules, schemas, stores, localizing, logging for each feature. Shared files: `db.ts`, `env.ts`, `money.ts`, `locale-format.ts`, `design-tokens.ts`, `nav-items.ts`, `page-metadata.ts`, `store-contact.ts`.
  - `src/assets/images/`: site photos imported by `next/image` (hero, gallery, occasions, about, contact)
  - `prisma/`: schema, migrations (some CHECKs and partial indexes were added by hand) and `seed-data/`. The client is generated into `generated/` (git-ignored).
  - `scripts/`: admin role, email logo, photo preparation
  - `tests/unit/` (Vitest), `tests/e2e/` (Playwright; `helpers/` has the outbox reader, user and database helpers, axe)
  - `design/` (photo brief and raw photos) and `.taste-skill/` are local only and git-ignored.
- Code comments cite spec IDs such as `FR-012`, `research R3` or `contracts/routes.md`. Look them up in the matching `specs/NNN-*/` folder.

## Tech Stack

- **Core:** Next.js 16.4.6 (App Router, Turbopack), React 19.3.0, TypeScript 5 (strict), Node >= 24
- **Text and styling:** next-intl ^4.15.1, Tailwind CSS 4.3.3 (through `@tailwindcss/turbopack` in `next.config.ts`)
- **UI:** shadcn/ui on `radix-ui` 1.8.1, `class-variance-authority`, `tailwind-merge`, `lucide-react` 1.73.0, Embla 8.6.0 (hero slider), react-day-picker 10.0.2 (pinned; its v10 API differs from the shadcn template's v9, see 007 research R3)
- **Data and auth:** PostgreSQL 17 (Docker locally), Prisma ^7.10 with `@prisma/adapter-pg`, Better Auth 1.7.23 (pinned), Zod 4
- **Images:** `sharp` 0.35.5 (pinned)
- **Payments:** `stripe` 23.2.0 (pinned), used only in `src/lib/payments/stripe-gateway.ts`
- **Testing and linting:** Vitest ^5.1.0, Playwright ^1.65.0 (Chromium only) with `@axe-core/playwright`, ESLint 9 with `eslint-config-next`
- **Hosting:** Vercel (`vercel-build` runs `prisma migrate deploy && next build`)

## Environment

Copy `.env.example` to `.env.local` (git-ignored). `src/lib/env.ts` validates every variable at server start: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (also the site origin for links), `EMAIL_TRANSPORT`, `EMAIL_FROM`, `RESEND_API_KEY`, `STORE_CURRENCY` (default `USD`), `STORE_TIME_ZONE` (required; the build fails without it), `PAYMENT_PROVIDER` with its secrets, `CRON_SECRET` (required when `VERCEL_ENV` is set), and `GOOGLE_LOGIN` with `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (optional; see Auth).

Emails (there is no local mail server):

- `log` prints emails and their links to the dev-server console (local development).
- `file` writes each email as JSON to `.outbox/` (e2e tests).
- `resend` sends real emails, and production must use it.
- With `log` or `file`, any address at `send-fail.test` fails to send on purpose.

## Commands

```bash
# Database (PostgreSQL 17 in Docker: user/password flower, database flower_store, port 5432)
docker compose up -d db          # start it (needed by the app, the build and the e2e tests)
docker compose down              # stop it (the flower-store-db volume keeps the data)
docker compose exec db psql -U flower -d flower_store   # SQL shell
npm run db:migrate               # apply Prisma migrations and regenerate the client
npm run db:seed                  # add missing categories/occasions, and sample products if there are none

# Store admin and assets
npm run admin:grant -- you@example.com   # make a verified account an admin (admin:revoke undoes it)
npm run email:logo               # redraw public/email/logo-mark.png (only when BloomMark changes)
npm run share:images             # redraw the link-preview images and favicon.ico/apple-icon.png (logo, hero photo or store line changes)
npm run photos:prepare           # crop design/photos-raw/ into site photos (-- --check lists missing ones)

# Develop and check
npm run dev                      # http://localhost:3000
npm run build                    # production build (npm run start serves it)
npm run typecheck
npm run lint                     # includes the no-literal-text rules
npm run test                     # Vitest: tests/unit/**/*.test.ts
npm run test:e2e                 # Playwright: migrates, seeds, builds and starts a production server

npx vitest run tests/unit/messages-parity.test.ts   # one unit test file
npx vitest run -t "<test name>"                     # tests matching a name
npx playwright test tests/e2e/routing.spec.ts       # one e2e file
npx playwright install chromium                     # one-time e2e setup
```

- **Seeding** is create-only (008 research R15). It never overwrites rows, so admin edits survive. Deployments don't seed: after the first production deploy, run `npm run db:seed` once against the production database. To reset a development catalog, run `DELETE FROM products;` in psql and seed again.
- **Which tests to run when:**
  - After each change: `npm run typecheck`, `npm run lint`, and only the unit tests related to the change (`npx vitest run tests/unit/<name>.test.ts`). For UI changes include the guard tests: `no-physical-direction-classes`, `no-direct-formatting`, `no-bound-actions`, `messages-parity` (when messages change), `theme-contrast` (when colors change), `admin-entries` (when admin pages or actions change).
  - Before each commit: the E2E specs that cover what you changed, for any kind of change (design changes included), with `--no-deps`, for example `npx playwright test tests/e2e/cart.spec.ts tests/e2e/checkout.spec.ts --no-deps`.
  - Before merging to main: the full suite, `npm run test:e2e`, plus all unit tests (`npm run test`). Not after every change; the full suite takes 40+ minutes.
  - E2E tests run with reduced motion (`reducedMotion: "reduce"` in `playwright.config.ts`), so animations don't slow them down or make them flaky. A test about motion itself opens its own context with `reducedMotion: "no-preference"`.
- **E2E tests** reuse any server already on port 3000. That server must run with `EMAIL_TRANSPORT=file`, `PAYMENT_PROVIDER=fake`, `GOOGLE_LOGIN=fake`, and the secrets from `tests/e2e/helpers/payment-secrets.ts`. Stop it when you're done. Global setup clears `.outbox/` and resets delivery settings. Specs that change products or delivery settings run in the serial `catalog-mutating` project after the others. Each test uses fresh accounts and its own `X-Forwarded-For` IP.

## Skills

Project skills are in `.claude/skills/`:

- **Spec Kit** (one feature at a time; `.specify/feature.json` points to the active feature folder):
  - `/speckit-specify`: write `spec.md` from a feature description (starts a new `specs/NNN-name/`).
  - `/speckit-clarify`: ask up to 5 questions about gaps in the spec and record the answers.
  - `/speckit-plan`: write `plan.md`, research, data model and contracts, with the Constitution Check.
  - `/speckit-tasks`: write the ordered `tasks.md`.
  - `/speckit-analyze`: read-only consistency check of spec, plan and tasks, run before implementing.
  - `/speckit-checklist`: a requirements-quality checklist for one area (such as security or a11y).
  - `/speckit-implement`: carry out `tasks.md`.
  - `/speckit-converge`: compare the code with the spec and add the missing work to `tasks.md`.
  - `/speckit-constitution`: change `.specify/memory/constitution.md` (version bump in the commit).
- **`design-taste-frontend`**: visual design and polish of pages. It was used for the 2026-11 redesign. The tracked copy is in `.agents/skills/`, and `.claude/skills/design-taste-frontend` is a local symlink to it. Its rules give way to the constitution (real flower photos, no faces, no religious content) and to the design system above.

## Conventions

`.specify/memory/constitution.md` is the source of truth and overrides habits and this file. Every plan needs a Constitution Check. The principles in brief:

- **I. Bilingual by default:** all text from next-intl in both `en` and `ar`, bilingual product data in the database, logical (RTL-safe) layout, locale-aware formatting.
- **II. Type safety:** strict TypeScript, no `any`, Zod validation on the server for every input, totals computed on the server.
- **III. Mobile-first UX:** loading states, translated and actionable errors, keyboard access and labels.
- **IV. Tested commerce logic:** checkout, prices, stock and delivery rules are pure functions with unit tests.
- **V. Build only what is specified:** no future-phase code or placeholder UI. The remaining future phases are the bouquet builder, 360° views, product videos and automatic promotions or gift cards.
- **VI. Secure by default:** secrets only in env files, Better Auth, server-side authorization, Prisma or parameterized SQL only.
- **VII. Garden design and content rules:** real flower photos first, shadcn/ui themed. No religious occasions, and no facial details in any image.
- **VIII. One currency, integer prices:** `STORE_CURRENCY` only, amounts in minor units (`priceMinor`), shown through `Price`.

Naming (constitution table): kebab-case files and folders, PascalCase components, types and Prisma models, camelCase variables, functions, Prisma fields and translation keys (grouped by feature, `cart.emptyMessage`), UPPER_SNAKE_CASE constants and env vars, snake_case tables and columns via `@@map`/`@map`.

Workflow: Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`). Use the Spec Kit steps for each feature. `params` is a Promise in Next 16 and has to be awaited. Use `Link`, `useRouter`, `usePathname` and `redirect` from `@/i18n/navigation`. The exceptions are redirects to the payment provider and to Google (the Google start action), which use `next/navigation`. Server Components by default; use `"use client"` only for interactivity.

## Do

- Use logical Tailwind utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `border-s`, `rounded-e`). Flip directional icons with `rtl:-scale-x-100`.
- Build UI from `src/components/ui/` and the theme tokens. Check new pieces on `/en/style-guide` and `/ar/style-guide`.
- Format numbers and dates with the helpers in `src/lib/locale-format.ts`, and money with `Price`/`formatStorePrice`.
- Give every async action or view a loading state (pending buttons, `PendingLinkIndicator`). Make every error the user can see translated and actionable. Make interactive elements keyboard-accessible, with translated labels.
- Design for small screens first, and review every page in both English and Arabic.
- Keep business rules in pure `src/lib/` functions with unit tests.
- After each change, run typecheck, lint and the related unit tests. Before each commit, run the E2E specs that cover what you changed. Before merging to main, run the full unit and E2E suites. All of them must pass (see **Which tests to run when** under Commands).
- Add a Constitution Check to every plan.

## Don't

- Don't put literal text in JSX, or literal `aria-label`/`alt`/`title`/`placeholder` values, in `src/**/*.tsx`. ESLint rejects them.
- Don't add a translation key to only one message file. `messages-parity.test.ts` fails.
- Don't use left/right classes such as `ml-`, `pr-`, `left-` or `text-right`. `no-physical-direction-classes.test.ts` fails.
- Don't use `any`. It's a lint error; use `unknown` and narrow it.
- Don't hard-code hex colors in components or emails, or a currency code or symbol anywhere.
- Don't let the browser language choose the locale, and don't write the locale cookie anywhere except the language switch.
- Don't add a `loading.tsx` to catalog, cart, checkout, order, account or admin routes.
- Don't build future-phase features (bouquet builder, automatic promotions, gift cards) or placeholder UI for them until they have their own spec.
- Don't let the seed overwrite existing rows; admins edit the catalog in the panel.
- Don't add a runtime dependency unless a plan justifies it.
- Don't create backup copies of files or folders (such as `.next-old` or `*.bak`). Git is the
  backup. If something needs a reset, delete it, or ask first.
- Don't rename framework or tool files. Use their standard names, for example `.env.local` (not
  `.env_local`), `.next/`, `next.config.ts`, `prisma/schema.prisma`.
