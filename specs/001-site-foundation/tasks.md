---

description: "Task list for Site Foundation (shared layout, language switching, RTL)"
---

# Tasks: Site Foundation (Shared Layout, Language Switching, RTL)

**Input**: Design documents from `/specs/001-site-foundation/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/routes.md,
contracts/ui-shell.md, quickstart.md

**Tests**: Included. The plan (research R12) and quickstart.md require Vitest unit tests and
Playwright e2e tests, and the merge checks run them.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested on
its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story the task belongs to (US1–US5)

## Path Conventions

Single Next.js project at the repository root: `src/`, `messages/`, `tests/` (see plan.md
"Project Structure").

## Global Rules (apply to every task)

- No user-facing literal text in JSX or metadata. All text comes from `messages/en.json` **and**
  `messages/ar.json`, added to both files in the same task with camelCase keys grouped by feature.
- Tailwind logical utilities only (`ms-/me-/ps-/pe-/start-/end-/text-start/text-end/border-s/e/
  rounded-s/e`). Never `ml-/mr-/pl-/pr-/left-/right-/text-left/text-right`.
- Files and folders are kebab-case, components PascalCase, constants UPPER_SNAKE_CASE. No `any`.
- Every page under `src/app/[locale]/` calls `setRequestLocale(locale)` and exports
  `generateMetadata` that returns a translated `title`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the project and its tooling

- [X] T001 Scaffold the Next.js app at the repository root with `npx create-next-app@latest .
  --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`, keeping the existing
  `.claude/`, `.specify/`, `specs/` folders. If the CLI refuses the non-empty directory, scaffold
  into a temp folder and move the files in. Add `"engines": { "node": ">=24" }` to `package.json`.
- [X] T002 Ensure `tsconfig.json` has `"strict": true` and the `@/*` → `./src/*` path alias; add
  `"resolveJsonModule": true` for importing `messages/*.json`
- [X] T003 Install `next-intl` (dependency) and `vitest`, `@playwright/test` (dev dependencies);
  run `npx playwright install chromium`
- [X] T004 [P] Configure `eslint.config.mjs` (flat config extending `eslint-config-next`): set
  `@typescript-eslint/no-explicit-any` to error, and `react/jsx-no-literals` to error for
  `src/**/*.tsx` with `{ noStrings: true, ignoreProps: true }`. Because `ignoreProps` lets
  attribute literals through, also add `no-restricted-syntax` (error) for
  `JSXAttribute[name.name=/^(aria-label|alt|title|placeholder)$/] > Literal` with the message
  "Accessible text must come from translation files". Hardcoded accessible names then fail lint.
- [X] T005 [P] Set `package.json` scripts: `dev`, `build`, `start`, `lint` (`eslint .`),
  `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:e2e` (`playwright test`)
- [X] T006 [P] Create `vitest.config.ts`: node environment, `include: ['tests/unit/**/*.test.ts']`,
  `@` alias → `src`
- [X] T007 [P] Create `playwright.config.ts`: `testDir: 'tests/e2e'`, `baseURL:
  'http://localhost:3000'`, Chromium project, `webServer: { command: 'npm run build && npm run
  start', url: 'http://localhost:3000', reuseExistingServer: !process.env.CI }`
- [X] T008 [P] Make `.gitignore` ignore `.env*` except `!.env.example`; create `.env.example` with
  a comment saying no variables are needed yet. Delete the create-next-app boilerplate:
  `src/app/page.tsx` contents, demo SVGs in `public/`, and demo styles in `src/app/globals.css`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: i18n routing, the locale-aware root layout, and the guard-rail tests. Every story
depends on this phase.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T009 Create `src/i18n/routing.ts` with `defineRouting({ locales: ['en', 'ar'],
  defaultLocale: 'en', localePrefix: 'always' })`, and export `type AppLocale = (typeof
  routing.locales)[number]`
- [X] T010 [P] Create `src/i18n/locale-config.ts`: `LOCALE_DIRECTIONS = { en: 'ltr', ar: 'rtl' }
  as const satisfies Record<AppLocale, 'ltr' | 'rtl'>`, `getDirection(locale: AppLocale)`, and
  `getOtherLocale(locale: AppLocale): AppLocale`
- [X] T011 [P] Create `src/i18n/navigation.ts` exporting `Link`, `redirect`, `usePathname`,
  `useRouter`, `getPathname` from `createNavigation(routing)`
- [X] T012 Create `src/i18n/request.ts` with `getRequestConfig`: resolve `requestLocale`, fall
  back to `routing.defaultLocale` when `!hasLocale(routing.locales, locale)`, and load
  `messages/${locale}.json`
- [X] T013 Wrap `next.config.ts` with `createNextIntlPlugin('./src/i18n/request.ts')`
- [X] T014 Create `messages/en.json` and `messages/ar.json` with the namespaces `common`
  (`storeName`: "Flower Store" / "متجر الزهور", `skipToContent`) and `metadata` (`titleTemplate`:
  "%s | Flower Store" / "%s | متجر الزهور", `defaultDescription`)
- [X] T015 [P] Create `src/types/next-intl.d.ts` augmenting next-intl `AppConfig` with `Locale:
  AppLocale` and `Messages: typeof import('../../messages/en.json')`
- [X] T016 Create `src/proxy.ts` exporting `createMiddleware(routing)` as the default handler, with
  `config.matcher = '/((?!api|trpc|_next|_vercel|.*\\..*).*)'` (contracts/routes.md "Excluded")
- [X] T017 Replace `src/app/layout.tsx` with a pass-through root layout (`return children`). Set
  up `src/app/globals.css` with `@import "tailwindcss";`, theme color tokens, and a visible
  `:focus-visible` outline style.
- [X] T018 Create `src/app/[locale]/layout.tsx`:
  - `generateStaticParams` over `routing.locales`
  - `notFound()` unless `hasLocale(routing.locales, locale)`; then `setRequestLocale(locale)`
  - render `<html lang={locale} dir={getDirection(locale)}>`, importing `../globals.css`
  - wrap children in `NextIntlClientProvider`
  - a skip link (`common.skipToContent` → `#main-content`) and `<main id="main-content">` around
    children
  - `generateMetadata` returning `title: { template: t('metadata.titleTemplate'), default:
    t('common.storeName') }` and `description`. Do **not** set `alternates` here: hreflang links
    are page-level only (T032, T033), so the 404 page never gets them (contracts/routes.md).
  - `export const revalidate = 86400`, so the statically generated pages (and the footer year,
    T030) refresh at least daily without a redeploy
- [X] T019 [P] Create `src/components/placeholder-page.tsx`: a server component taking `title` and
  `body` strings, rendering one `<h1>` and a paragraph with mobile-first spacing
- [X] T020 [P] Create `tests/unit/messages-parity.test.ts`. It flattens both message files to
  dotted key paths and asserts the sets are equal, listing missing keys per locale. It also asserts
  no value is an empty string.
- [X] T021 [P] Create `tests/unit/no-physical-direction-classes.test.ts`. It scans
  `src/**/*.{ts,tsx,css}` and fails, reporting file and line, on matches of
  `/(?<![\w-])(-?(ml|mr|pl|pr|left|right)-[\w\[\]./]+|text-(left|right)|(border|rounded)-(l|r)(-|\b))/`
- [X] T022 [P] Create `tests/unit/locale-config.test.ts` covering `getDirection('en') === 'ltr'`,
  `getDirection('ar') === 'rtl'`, and `getOtherLocale` for both locales

**Checkpoint**: `npm run typecheck && npm run lint && npm run test` pass, and `/en` and `/ar`
render an empty shell with the correct `lang`/`dir`

---

## Phase 3: User Story 1 - Navigate the site through a consistent layout (Priority: P1) 🎯 MVP

**Goal**: The shared header (logo, nav, login, cart) and footer on every page, plus the Home,
Shop, About, Contact, Cart, and Login placeholder pages

**Independent Test**: In English, visit each page from the header. The header and footer are
identical everywhere, the current nav item is marked, and cart and login open "coming soon" pages.

### Tests for User Story 1

- [X] T023 [P] [US1] Create `tests/e2e/layout.spec.ts`. For each path in `/en`, `/en/shop`,
  `/en/about`, `/en/contact`, `/en/cart`, `/en/login`, assert:
  - roles `banner`, `navigation` (name "Main navigation"), `main`, and `contentinfo`; exactly one
    `h1`
  - `<title>` matches `/ \| Flower Store$/`
  - the logo link (name "Flower Store") goes to `/en`
  - the current nav link has `aria-current="page"`
  - link "Cart" → `/en/cart` and link "Log in" → `/en/login`
  - the footer contains the current year
  - keyboard: starting at the top of `/en`, pressing `Tab` repeatedly reaches, in order, the skip
    link, the logo, each nav link, the login link, and the cart link; each focused element is
    visible and pressing `Enter` on "Shop" navigates to `/en/shop` (SC-008, FR-019)

### Implementation for User Story 1

- [X] T024 [P] [US1] Add namespaces to both `messages/en.json` and `messages/ar.json`. Use these
  exact values, because the e2e tests select elements by them:
  - `nav`: `home` "Home" / "الرئيسية", `shop` "Shop" / "المتجر", `about` "About" / "من نحن",
    `contact` "Contact" / "تواصل معنا", `cart` "Cart" / "السلة", `login` "Log in" / "تسجيل الدخول",
    `mainNavigation` "Main navigation" / "التنقل الرئيسي"
  - `footer`: `copyright` "© {year} Flower Store. All rights reserved." / "© {year} متجر الزهور.
    جميع الحقوق محفوظة.", `footerNavigation` "Footer navigation" / "روابط التذييل"
  - `home`, `shop`, `about`, `contact`, `cart`, `login`, each with `title`, `description`, `body`.
    Cart and Login use "coming soon" wording.
- [X] T025 [P] [US1] Create `src/lib/nav-items.ts` exporting `NAV_ITEMS = [{ href: '/', labelKey:
  'home' }, { href: '/shop', labelKey: 'shop' }, { href: '/about', labelKey: 'about' }, { href:
  '/contact', labelKey: 'contact' }] as const`. Allowed `href` values are exactly `'/' | '/shop' |
  '/about' | '/contact'`.
- [X] T026 [P] [US1] Create `src/components/icons/cart-icon.tsx` and
  `src/components/icons/user-icon.tsx`: inline SVG components with `aria-hidden="true"`,
  `currentColor` stroke, and a `className` prop
- [X] T027 [US1] Create the client component `src/components/layout/nav-link.tsx`. It wraps `Link`
  from `@/i18n/navigation`, compares `usePathname()` to `href` (exact match for `/`), and sets
  `aria-current="page"` plus an active style on the current link.
- [X] T028 [US1] Create `src/components/layout/main-nav.tsx`: `<nav aria-label={t('nav.mainNavigation')}>`
  rendering `NAV_ITEMS` as `NavLink`s, with a `className` prop so the header can control layout
- [X] T029 [US1] Create `src/components/layout/site-header.tsx` (server):
  - the logo `Link` to `/`, with text `common.storeName`
  - `MainNav`
  - the login `Link` to `/login`, with `UserIcon` and text `nav.login`
  - the cart `Link` to `/cart`, icon only, with `aria-label={t('nav.cart')}`
  - a flex layout using logical spacing, with marked places for the language switch (US2) and
    menu button (US4)
- [X] T030 [US1] Create `src/components/layout/site-footer.tsx` (server): the store name, `<nav
  aria-label={t('footer.footerNavigation')}>` with `NAV_ITEMS`, and the copyright line. The year
  MUST go through a locale-aware formatter (constitution Principle I): get `format` from
  `getFormatter()`, compute `const year = format.dateTime(new Date(), { year: 'numeric',
  numberingSystem: 'latn' })`, and render `t('footer.copyright', { year })` with that formatted
  string. Digits are Western (`latn`) in both locales so they match future prices and phone
  numbers. Freshness comes from the layout's
  daily `revalidate` (T018).
- [X] T031 [US1] Render `SiteHeader` above and `SiteFooter` below `<main>` in
  `src/app/[locale]/layout.tsx`
- [X] T032 [P] [US1] Create `src/app/[locale]/page.tsx`, `src/app/[locale]/shop/page.tsx`,
  `src/app/[locale]/about/page.tsx`, and `src/app/[locale]/contact/page.tsx`. Each calls
  `setRequestLocale`, renders `PlaceholderPage` from its namespace, and has `generateMetadata`
  (title = `<namespace>.title`, description = `<namespace>.description`, page-level
  `alternates.languages`).
- [X] T033 [P] [US1] Create `src/app/[locale]/cart/page.tsx` and `src/app/[locale]/login/page.tsx`
  the same way (including page-level `alternates.languages`), using the `cart` and `login`
  namespaces ("coming soon", FR-005)

**Checkpoint**: `tests/e2e/layout.spec.ts` passes; US1 is usable in English (MVP shell)

---

## Phase 4: User Story 2 - Read the site in Arabic with a right-to-left layout (Priority: P1)

**Goal**: A language switch in the header; full Arabic text and a mirrored layout with no flash
of left-to-right

**Independent Test**: On `/en/contact`, click "العربية". The URL becomes `/ar/contact`, all text is
Arabic, the layout is mirrored, and switching back restores English and left-to-right.

**Depends on**: US1 (`site-header.tsx`)

### Tests for User Story 2

- [X] T034 [P] [US2] Create `tests/e2e/language.spec.ts` ("switching" block):
  - on `/en/contact`, clicking the link named "Switch to Arabic" leads to `/ar/contact` with
    `html[lang=ar][dir=rtl]`, and the header shows "English"
  - switching back leads to `/en/contact` with `dir=ltr`
  - the raw HTML from `request.get('/ar')` already contains `dir="rtl"` (no flash)
  - on `/ar`, the banner, navigation, and footer text contain none of "Home", "Shop", "About",
    "Contact", "Cart", "Log in"
  - timing: from the click on the switch until the new `h1` is visible takes under 1000ms
    (`Date.now()` around the click and `expect(...).toBeVisible()`; SC-002)

### Implementation for User Story 2

- [X] T035 [US2] Add the `languageSwitch` namespace to both message files: `label` ("العربية" in
  `en.json`, "English" in `ar.json`) and `switchTo` ("Switch to Arabic" / "التبديل إلى
  الإنجليزية"). Review all existing Arabic strings for natural wording.
- [X] T036 [US2] Create the client component `src/components/layout/language-switch.tsx`. It reads
  `useLocale()`, computes `otherLocale` with `getOtherLocale`, and renders `<Link
  href={usePathname()} locale={otherLocale} lang={otherLocale} hrefLang={otherLocale}
  aria-label={t('languageSwitch.switchTo')}>{t('languageSwitch.label')}</Link>` from
  `@/i18n/navigation`. Inside the `Link`, render a small child client component that calls
  `useLinkStatus()` from `next/link`. While `pending` is true, it shows an `aria-hidden` spinner
  and the link gets reduced opacity. This is the loading state required by constitution
  Principle III.
- [X] T037 [US2] Insert `LanguageSwitch` into `src/components/layout/site-header.tsx` before the
  login link
- [X] T038 [P] [US2] Load fonts in `src/app/[locale]/layout.tsx` with `next/font/google`: `Inter({
  subsets: ['latin'], variable: '--font-latin', display: 'swap' })` and `Noto_Sans_Arabic({
  subsets: ['arabic'], variable: '--font-arabic', display: 'swap' })`. Without `subsets` the build
  fails. Apply both
  variables on `<html>`. In `src/app/globals.css`, set `font-family: var(--font-latin)` and
  `:lang(ar) { font-family: var(--font-arabic), var(--font-latin) }`.
- [X] T039 [US2] RTL audit of `src/components/**` and `src/app/**`:
  - use only logical utilities (`npm run test` must pass the scan)
  - add `rtl:-scale-x-100` to any directional icon
  - wrap interpolated Latin text or digits inside Arabic strings in `<bdi>`
  - in Arabic, check that the header order and alignment are mirrored

**Checkpoint**: `tests/e2e/language.spec.ts` "switching" passes; every page is fully Arabic and RTL

---

## Phase 5: User Story 3 - Language choice is remembered (Priority: P2)

**Goal**: The remembered choice controls unprefixed addresses for 1 year. The browser language is
ignored, so first visits get English.

**Independent Test**: In a fresh browser with Arabic as the browser language, `/` opens `/en`.
After switching to Arabic, a new session with the same cookies opens `/` as `/ar`.

**Depends on**: US2 (language switch writes the cookie)

### Tests for User Story 3

- [X] T040 [US3] Add a "remembered preference" block to `tests/e2e/language.spec.ts`:
  - context `locale: 'ar-SA'` (Accept-Language Arabic) with no cookie: `/` → `/en`
  - clicking the switch sets cookie `NEXT_LOCALE=ar`, `path=/`, expiring ≥ 364 days from now
  - a new context with that cookie only: `/` → `/ar` and `/shop` → `/ar/shop`
  - with cookie `ar`, visiting `/en/about` keeps `NEXT_LOCALE=ar`
  - cookie `NEXT_LOCALE=fr` → `/` → `/en`

### Implementation for User Story 3

- [X] T041 [US3] Set `localeCookie` in `src/i18n/routing.ts` to `{ name: 'NEXT_LOCALE', maxAge:
  LOCALE_COOKIE_MAX_AGE_SECONDS, sameSite: 'lax' }`. Define `export const
  LOCALE_COOKIE_MAX_AGE_SECONDS = 31536000` in `src/i18n/locale-config.ts`. Lifetime is "1 year
  (`LOCALE_COOKIE_MAX_AGE_SECONDS = 31536000`)" and scope is "path `/`, `SameSite=Lax`"
  (data-model.md).
- [X] T042 [US3] Update `src/proxy.ts` (research R3). Copy `request.headers`, delete
  `accept-language`, build `new NextRequest(request, { headers })`, and pass it to the next-intl
  handler. Detection is then cookie → `defaultLocale` only (FR-011).
- [X] T043 [US3] Run T040. If the cookie is not written on the switch click, add an `onClick` to
  `src/components/layout/language-switch.tsx` that sets
  `document.cookie = \`NEXT_LOCALE=${otherLocale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE_SECONDS}; samesite=lax\``.
  Do **not** set the cookie from the proxy on prefixed visits (research R3).

**Checkpoint**: all of `tests/e2e/language.spec.ts` passes

---

## Phase 6: User Story 4 - Use the site comfortably on any device (Priority: P2)

**Goal**: The navigation collapses behind a menu button below 1024px and shows inline at 1024px
and wider. There is no horizontal scroll from 320px up in either language.

**Independent Test**: At 375px, the menu opens and closes (button, Escape, link) and focus
returns to the button. At 1280px the nav is inline. Every page at 320, 768, and 1280px in en and
ar has no horizontal scroll.

**Depends on**: US1 (header). US2 is needed for the language switch inside the panel.

### Tests for User Story 4

- [X] T044 [P] [US4] Create `tests/e2e/responsive.spec.ts`:
  - **375px**: the button "Open menu" is visible and the inline nav links are hidden; clicking it
    gives `aria-expanded="true"` and shows the nav links, "Log in", and the language switch;
    `Escape` closes the menu and focuses the button; choosing "Shop" navigates to `/en/shop` with
    the menu closed
  - **1280px**: the nav links are visible inline and the menu button is hidden
  - **900px → 1280px**: open the menu, resize, and the panel is gone with no overlay
  - **direction**: at 375px, the open panel touches the right edge of the viewport in `en` and the
    left edge in `ar` (it opens from the `end` side)
  - **overflow**: for widths [320, 768, 1280] × locales [en, ar] × the 6 pages,
    `document.documentElement.scrollWidth <= document.documentElement.clientWidth`

### Implementation for User Story 4

- [X] T045 [P] [US4] Create `src/components/icons/menu-icon.tsx` and
  `src/components/icons/close-icon.tsx` (inline SVG, `aria-hidden`, `className` prop)
- [X] T046 [P] [US4] Add `nav.openMenu` "Open menu" / "فتح القائمة" and `nav.closeMenu` "Close
  menu" / "إغلاق القائمة" to both message files (exact values used by T044)
- [X] T047 [US4] Create the client component `src/components/layout/mobile-menu.tsx`, following
  contracts/ui-shell.md "Mobile menu behaviour":
  - a button with `aria-expanded`, `aria-controls="mobile-menu-panel"`, and its name toggling
    between `nav.openMenu` and `nav.closeMenu`
  - a panel (`id="mobile-menu-panel"`) containing `<nav aria-label={t('nav.mainNavigation')}>`
    with `NAV_ITEMS` as `NavLink`s, plus `children` (for the language switch and login)
  - on open, focus moves to the first link; it closes on link click, on `Escape` (focus returns to
    the button), and on `usePathname()` change
  - it closes when `matchMedia('(min-width: 1024px)')` matches
  - the panel is positioned with logical properties (`end-0`) so it opens from the `end` side. Any
    slide animation using `translate-x-*` MUST have a mirrored `rtl:` counterpart (e.g.
    `translate-x-full rtl:-translate-x-full`), because the class scan (T021) does not check
    transforms
- [X] T048 [US4] Make `src/components/layout/site-header.tsx` responsive (mobile-first):
  - `MainNav`, `LanguageSwitch`, and the login link get `hidden lg:flex`
  - `<MobileMenu className="lg:hidden">` contains the `LanguageSwitch` and login link
  - the logo, cart, and menu button stay visible at every width
- [X] T049 [US4] Mobile-first layout pass on `site-header.tsx`, `site-footer.tsx`, and
  `placeholder-page.tsx`:
  - a fluid container with a horizontal padding of 16px or more
  - `min-w-0` / `flex-wrap` / `break-words` so long Arabic and English text never overflows at
    320px
  - the footer nav stacks on small screens

**Checkpoint**: `tests/e2e/responsive.spec.ts` passes in both locales

---

## Phase 7: User Story 5 - Recover from a page that does not exist (Priority: P3)

**Goal**: A localized not-found page with the shared layout and a real HTTP 404. Unprefixed
addresses and unsupported codes behave as contracts/routes.md describes.

**Independent Test**: `/en/does-not-exist` and `/ar/does-not-exist` return 404 with header,
footer, and a link home in the right language. `/fr/shop` ends on a 404 in the remembered
language.

**Depends on**: US1 (layout). For full redirect behaviour, also US3.

### Tests for User Story 5

- [X] T050 [P] [US5] Create `tests/e2e/routing.spec.ts`:
  - with `maxRedirects: 0`, and no cookie: `/` → 307 with `location` `/en`, and `/shop` → 307 with
    `/en/shop`
  - with cookie `NEXT_LOCALE=ar`: `/` → `/ar`
  - `/en/does-not-exist`: status 404, banner and contentinfo present, a link to `/en`
  - `/ar/does-not-exist`: 404, `dir=rtl`, heading "الصفحة غير موجودة"
  - `/fr/shop`: the final response is 404, in `en` without a cookie and in `ar` with cookie `ar`
  - the 6 valid pages × 2 locales: status 200

### Implementation for User Story 5

- [X] T051 [P] [US5] Add the `notFound` namespace to both message files: `title` "Page not found"
  / "الصفحة غير موجودة", `description`, `backHome` "Back to home" / "العودة إلى الرئيسية",
  `goToShop` "Go to the shop" / "تصفح المتجر" (exact values used by T050)
- [X] T052 [US5] Create `src/app/[locale]/not-found.tsx`: `useTranslations('notFound')`, an `h1`,
  the description, and links to `/` and `/shop` via `@/i18n/navigation`. It renders inside the
  `[locale]` layout, so the header and footer appear.
- [X] T053 [US5] Create `src/app/[locale]/[...rest]/page.tsx` that calls `notFound()`
- [X] T054 [P] [US5] Create `src/app/not-found.tsx`, the fallback outside any locale. It renders
  its own `<html lang="en" dir="ltr"><body>`, imports `./globals.css`, and gets its text from
  `getTranslations({ locale: 'en', namespace: 'notFound' })` with a link to `/en`. No hardcoded
  strings.
- [X] T055 [US5] Confirm that no `loading.tsx` or Suspense boundary sits above page level in
  `src/app/[locale]/`, so 404 responses keep their status (research R4). Then run `npm run build &&
  npm run start` and check `/en/does-not-exist` returns 404.

**Checkpoint**: `tests/e2e/routing.spec.ts` passes; all stories work

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T056 [P] Write `README.md`:
  - prerequisites (Node 24) and the scripts
  - project structure
  - i18n rules: add keys to both message files, logical utilities only, adding a page under
    `src/app/[locale]/`
  - the testing commands
- [X] T057 [P] Accessibility pass in `src/app/globals.css` and the layout components:
  - the skip link is visually hidden until focused
  - focus outlines are visible on all header controls
  - color contrast is at least 4.5:1 for text
  - touch targets are 44px or more on mobile header controls
- [X] T058 Run `npm run typecheck && npm run lint && npm run test && npm run build && npm run
  test:e2e` and fix any failures
- [ ] T059 Run manual scenarios 1–11 in `specs/001-site-foundation/quickstart.md` and record
  any defects as follow-up tasks

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies
- **Foundational (Phase 2)**: depends on Setup and blocks all user stories
- **US1 (Phase 3)**: depends on Foundational
- **US2 (Phase 4)**: depends on US1 (adds the switch to the header)
- **US3 (Phase 5)**: depends on US2 (the cookie is written by the switch)
- **US4 (Phase 6)**: depends on US1; US2 for the switch inside the mobile panel
- **US5 (Phase 7)**: depends on US1; US3 for the remembered-locale cases in T050
- **Polish (Phase 8)**: depends on all stories

### Story Graph

```text
Setup → Foundational → US1 ─┬─▶ US2 ─▶ US3
                            ├─▶ US4 (after US2 for the panel switch)
                            └─▶ US5 (redirect-with-cookie tests after US3)
```

### Within Each Story

- Write the e2e test first and confirm it fails, then implement
- Message keys → small components → composite components → layout wiring → pages

### Parallel Opportunities

- Setup: T004–T008 together after T003
- Foundational: T010, T011, T015 after T009; T019–T022 any time after T014
- US1: T023, T024, T025, T026 together; T032 and T033 together after T031
- US4: T044, T045, T046 together
- US5: T050, T051, T054 together
- After US1, US4 and US5 can proceed alongside US2 and US3 (different files, except
  `site-header.tsx` in T037/T048; do those one after the other)

---

## Parallel Example: User Story 1

```bash
Task: "T023 Create tests/e2e/layout.spec.ts"
Task: "T024 Add nav/footer/page namespaces to messages/en.json and messages/ar.json"
Task: "T025 Create src/lib/nav-items.ts"
Task: "T026 Create cart-icon.tsx and user-icon.tsx in src/components/icons/"
# then, after T027–T031:
Task: "T032 Create Home/Shop/About/Contact pages"
Task: "T033 Create Cart/Login coming-soon pages"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup → Phase 2 Foundational
2. Phase 3 US1 → **stop and validate** with `tests/e2e/layout.spec.ts`
3. Deploy a preview: the English shell with all pages

### Incremental Delivery

1. US2: Arabic and RTL (completes the P1 scope)
2. US3: remembered preference
3. US4: responsive menu and overflow guarantees
4. US5: localized 404
5. Polish → full check suite → quickstart validation

---

## Implementation Notes (2026-11-13)

- **T003**: `@types/node` was raised to `^24` because Vitest 5 requires Node 22+ types; this also
  matches the Node 24 target.
- **T006**: The config is `vitest.config.mts` instead of `.ts`, so Vite loads it as ESM without a
  warning.
- **T041**: The cookie constants live in `src/i18n/locale-cookie.ts` and are re-exported from
  `locale-config.ts`. This avoids a circular import with `routing.ts`.
- **T042**: The proxy also strips `NEXT_LOCALE` `Set-Cookie` headers. next-intl would otherwise
  overwrite the remembered choice whenever a prefixed link is opened (research R3 "Implementation
  finding").
- **T043**: The fallback was not needed. next-intl's `Link` with `locale` writes the cookie with
  max-age 1 year, and the e2e test confirms it.
- **Extra helpers** (not in the plan tree): `src/i18n/resolve-locale.ts` (validates the locale
  segment and calls `setRequestLocale`) and `src/lib/page-metadata.ts` (title, description, and
  hreflang for each page).
- **Home title**: the layout's title template does not apply to `[locale]/page.tsx`, because the
  page is in the same segment as the layout. The page applies the template itself.
- **T059**: Scenarios 1–11 are covered by the e2e suite, plus RTL screenshots checked at 1280px
  and 375px. A hands-on pass on a real phone is still open.

## Notes

- [P] = different files, no dependency on incomplete tasks
- Commit after each task or logical group, using Conventional Commits (`feat:`, `test:`,
  `chore:` …)
- `site-header.tsx` is edited by T029, T037, T048, and T049. Never run these in parallel.
- Both message files are edited in many tasks; keep them in sync in the same commit
  (`tests/unit/messages-parity.test.ts` enforces this)
