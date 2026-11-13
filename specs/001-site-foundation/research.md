# Research: Site Foundation (Shared Layout, Language Switching, RTL)

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-13

The constitution fixes the main stack (Next.js App Router, TypeScript, Tailwind CSS, next-intl,
Prisma/PostgreSQL, Zod, Vercel). This document records the decisions needed to apply that stack to
this feature. The Technical Context had no open NEEDS CLARIFICATION items.

---

## R1. Framework and runtime versions

- **Decision**: Use the latest stable Next.js (App Router, v16 line or newer at setup time) with
  React 19, TypeScript in `strict` mode, and Node.js 24 LTS. Manage packages with npm.
- **Rationale**: These are the current supported versions on Vercel. Next.js 16 renamed
  `middleware.ts` to `proxy.ts`, and Next.js no longer ships the `next lint` command, so ESLint runs
  directly with the flat-config `eslint-config-next`.
- **Alternatives considered**: pnpm (faster, but adds a tool the team must install); pinning to an
  older major version (no benefit for a new project).

## R2. Locale routing: prefix both languages

- **Decision**: Use next-intl `defineRouting` with `locales: ['en', 'ar']`, `defaultLocale: 'en'`,
  and `localePrefix: 'always'`. Every page lives under `src/app/[locale]/…`.
- **Rationale**: This is clarification Q2 (`/en/...` and `/ar/...`, FR-013). With `'always'`, the
  next-intl proxy redirects unprefixed paths (e.g. `/shop`) to the visitor's locale, which also
  satisfies clarification Q3.
- **Alternatives considered**: `'as-needed'` (English without a prefix), which the user rejected
  in Q2.

## R3. Remember the chosen language, but ignore browser language

- **Decision**:
  1. Keep next-intl locale detection on, but in `src/proxy.ts` remove the `Accept-Language` header
     from the request before passing it to the next-intl handler. Detection is then left with only
     the `NEXT_LOCALE` cookie, falling back to `defaultLocale` (`en`).
  2. Configure `localeCookie` with `maxAge` = 1 year (`LOCALE_COOKIE_MAX_AGE_SECONDS`). next-intl
     v4 otherwise uses a session cookie, which would be lost when the browser closes (US3).
  3. The cookie is written when the visitor uses the language switch: next-intl's `Link` with a
     `locale` prop updates the locale cookie on click.
- **Rationale**: FR-011 requires English for first-time visitors whatever their browser language,
  and FR-012 requires the explicit choice to survive return visits. Removing one header is the
  smallest change that keeps next-intl's well-tested redirect logic.
- **Alternatives considered**:
  - `localeDetection: false` plus reading the cookie manually in the proxy: duplicates next-intl's
    redirect logic.
  - Writing the cookie in the proxy on every prefixed request: visiting a shared `/ar/...` link
    would silently overwrite the visitor's own remembered choice, which conflicts with FR-012's
    "choice".
- **Verification**: The e2e test "remembered language" checks this behaviour. If a next-intl
  version stops writing the cookie on `Link` click, the language switch writes it itself (the
  fallback is listed in tasks).
- **Implementation finding (next-intl 4.15)**: next-intl's proxy also writes `NEXT_LOCALE` on
  every document request to a prefixed URL whose locale differs from the cookie (and on a first
  visit to `/ar`). That would let a shared link overwrite the visitor's choice. `src/proxy.ts`
  therefore removes any `NEXT_LOCALE` `Set-Cookie` header from the proxy response. The cookie is
  written only by the language switch on the client (next-intl `Link` with `locale`, confirmed
  in source), and the proxy still reads it for redirects.

## R4. Unsupported language codes and unknown paths

- **Decision**: Add a catch-all `src/app/[locale]/[...rest]/page.tsx` that calls `notFound()`, and a
  localized `src/app/[locale]/not-found.tsx`. `src/app/[locale]/layout.tsx` validates the `locale`
  segment with `hasLocale(routing.locales, locale)` and calls `notFound()` otherwise. A minimal
  root `src/app/not-found.tsx` (English, renders its own `<html>`) covers requests that never reach
  a locale.
- **Rationale**: With `localePrefix: 'always'`, `/fr/shop` is treated as an unprefixed path. It is
  redirected to `/<remembered>/fr/shop`, which matches no page, so the localized not-found page is
  shown with HTTP 404 in the remembered language. This is exactly clarification Q3 / FR-008.
- **Note**: The not-found page must return a real 404 status (US5 #3). To keep that, no
  `loading.tsx` or Suspense boundary is placed above page level. Streaming before `notFound()` runs
  can turn the response into a 200 that only has a noindex tag.

## R5. Text direction, `lang`, and fonts

- **Decision**: `src/app/[locale]/layout.tsx` renders `<html lang={locale} dir={dir}>`, with
  `dir = locale === 'ar' ? 'rtl' : 'ltr'` (from `LOCALE_DIRECTIONS`). It loads two fonts with
  `next/font/google` (a Latin sans and *Noto Sans Arabic*) as CSS variables, and applies the
  matching font family by `lang`.
- **Rationale**: Because the server renders `dir`, RTL is correct from the first paint, with no
  flash of left-to-right layout (US2 #4, FR-014, FR-016). `next/font` self-hosts the fonts, so
  there is no layout shift and no third-party request at runtime.
- **Alternatives considered**: Setting `dir` on the client after hydration (causes a flash);
  system fonts only (Arabic rendering varies a lot between devices).

## R6. RTL-safe styling

- **Decision**: Use Tailwind CSS v4 logical utilities only (`ms-/me-`, `ps-/pe-`, `start-/end-`,
  `text-start/text-end`, `border-s/e`, `rounded-s/e`). Mirror directional icons with
  `rtl:-scale-x-100`. A unit test scans `src/` and fails on physical-direction utilities (`ml-`,
  `mr-`, `pl-`, `pr-`, `left-`, `right-`, `text-left`, `text-right`, `border-l`/`border-r`,
  `rounded-l`/`rounded-r`).
- **Rationale**: Constitution Principle I. Automating the check keeps RTL regressions out without
  manual review.
- **Alternatives considered**: An RTL CSS post-processor, which is redundant now that logical
  utilities exist.

## R7. Guaranteeing there is no hardcoded text and no missing translations

- **Decision**:
  - Enable `react/jsx-no-literals` in ESLint for `src/**/*.tsx`, so raw text in JSX is an error.
  - Register types through next-intl's `AppConfig` augmentation, typing `Messages` from
    `messages/en.json`, so unknown keys fail type-checking.
  - Add a unit test that the key sets of `messages/en.json` and `messages/ar.json` are identical,
    which catches keys missing from Arabic.
- **Rationale**: Constitution Principle I ("a missing key in either locale is a defect"); SC-003.
- **Alternatives considered**: `eslint-plugin-i18next` (an extra dependency for the same rule).

## R8. Header navigation and the responsive menu

- **Decision**:
  - Get locale-aware navigation helpers (`Link`, `usePathname`, `redirect`) from next-intl
    `createNavigation(routing)` in `src/i18n/navigation.ts`.
  - Define the navigation items once as `NAV_ITEMS` (route path plus translation key).
  - Mark the active link with `aria-current="page"` and a visual style.
  - Show navigation inline at the `lg` breakpoint (1024px, clarification Q5). Below that, a client
    `MobileMenu` component handles the menu button. It sets `aria-expanded` and `aria-controls`,
    closes on link selection, on `Escape`, on route change, and when the viewport reaches `lg`, and
    returns focus to the menu button when it closes.
- **Rationale**: FR-003, FR-018, FR-019, and the edge case "rotate the device with the menu open".
  Only the menu and the active-link marking need client JavaScript; the rest of the header is
  rendered on the server.
- **Alternatives considered**: A headless UI library, which is not justified for a single
  disclosure menu.

## R9. Language switch control

- **Decision**: A `LanguageSwitch` client component. It renders one next-intl `Link` to the current
  pathname with `locale={otherLocale}`, labelled with the other language's own name ("العربية" /
  "English"). It sets `lang`/`hrefLang` attributes on that link and gives it an accessible name
  ("Switch to Arabic" / "التبديل إلى الإنجليزية").
- **Rationale**: Clarification Q4 and FR-010 (stay on the equivalent page). Because it is a real
  link, it also works before JavaScript loads.

## R10. Icons

- **Decision**: Small inline SVG React components (cart, user, menu, close) in
  `src/components/icons/`, marked `aria-hidden`, with the accessible name on the parent control.
- **Rationale**: Only four icons are needed, so no icon library dependency is added.

## R11. Page metadata and SEO

- **Decision**: Each page exports `generateMetadata`, which uses `getTranslations` for a translated
  title and its own `alternates.languages` (hreflang `en`/`ar`). The `[locale]` layout sets only
  the title template `%s | {storeName}`, so the 404 page carries no hreflang links. Pages are
  statically generated per locale with `generateStaticParams` and `setRequestLocale`, and
  revalidate daily (`revalidate = 86400`) so time-based content such as the footer year stays
  current without a redeploy.
- **Rationale**: FR-007, FR-016, and SC-002 (static pages make switching fast).

## R12. Testing approach

- **Decision**:
  - **Vitest** for unit tests: translation key parity, the physical-direction class scan, and the
    `getDirection` helper.
  - **Playwright** for end-to-end checks of the user stories, run against a production build: the
    redirects from `/` and `/shop`, 404 status codes, the remembered-language cookie, `dir`/`lang`,
    header and footer on every page, the mobile menu, and no horizontal scroll at 320/768/1280px in
    both locales.
- **Rationale**: This feature has no commerce logic, so Principle IV's minimum does not apply yet.
  The spec's success criteria (SC-001, SC-004, SC-005, SC-006, SC-008) are about browser behaviour
  and are most reliably checked end-to-end. Both are development-only dependencies.
- **Alternatives considered**: Cypress (heavier, and weaker multi-viewport and cookie handling);
  manual testing only (does not scale to 2 locales × 8 pages × 3 widths).

## R13. Deferred stack pieces

- **Decision**: Do **not** set up Prisma, PostgreSQL, Zod, or authentication in this feature.
- **Rationale**: Constitution Principle V (YAGNI). This feature stores no data and has no user
  input; the language comes from a fixed list checked with `hasLocale`. Each of these is
  introduced by the first feature that needs it (catalog, then login).
