# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project Overview

A bilingual flower store: English and Arabic, with full right-to-left (RTL) support for Arabic. Only the site foundation exists so far (spec `specs/001-site-foundation/`). It has locale routing, a shared header and footer, a language switch, and placeholder pages for home, shop, about, contact, cart and login. There is no database, authentication or product data yet.

## Architecture

- **Locale routing.** Every URL starts with `/en` (default, LTR) or `/ar` (RTL), set by `localePrefix: "always"` in `src/i18n/routing.ts`. `src/proxy.ts` (Next 16's replacement for `middleware.ts`) wraps next-intl's middleware and changes two things:
  - It removes `Accept-Language`, so a URL without a prefix redirects to the remembered `NEXT_LOCALE` cookie, or to English if there is none. The browser language is never used.
  - It removes any `NEXT_LOCALE` Set-Cookie header, so opening a shared `/en/...` or `/ar/...` link doesn't change the saved choice. Only `LanguageSwitch` (a next-intl `Link` with `locale`) writes that cookie.
- **Layouts.** `src/app/layout.tsx` only passes its children through. `src/app/[locale]/layout.tsx` renders `<html lang dir>` (the direction comes from `getDirection` in `src/i18n/locale-config.ts`), the fonts, the header and footer, and `NextIntlClientProvider`.
  - `src/app/not-found.tsx` renders its own full document, for requests that never reach a valid locale.
  - Unknown paths under a locale go to `[locale]/[...rest]/page.tsx`, which shows the translated 404 page.
- **Page pattern** (see any page in `src/app/[locale]/*/page.tsx`):
  1. Call `resolveLocale(params)` from `src/i18n/resolve-locale.ts`. It checks the locale segment (404 if it's invalid) and calls `setRequestLocale` so the page can be rendered statically.
  2. Read text with `getTranslations({ locale, namespace })`.
  3. Export `generateMetadata` built with `buildPageMetadata` from `src/lib/page-metadata.ts`. It adds hreflang links for each page; the layout deliberately adds none.
  4. If the page belongs in the navigation, add it to `NAV_ITEMS` in `src/lib/nav-items.ts`.
- **Folders:**
  - `messages/`: `en.json` and `ar.json`
  - `src/i18n/`: routing, navigation helpers, request config, direction helpers
  - `src/components/layout/`: header, footer, navigation, mobile menu, language switch
  - `src/components/icons/`
  - `src/lib/`: shared constants and helpers
  - `tests/unit/` and `tests/e2e/`
- Code comments cite spec IDs such as `FR-012`, `research R3` or `contracts/routes.md`. Look them up in `specs/001-site-foundation/`.

## Tech Stack

- **Core:** Next.js 16.4.6 (App Router, Turbopack), React 19.3.0, TypeScript 5 (strict), Node >= 24
- **Text and styling:** next-intl ^4.15.1 and Tailwind CSS 4.3.3
  - Tailwind is set up through `@tailwindcss/turbopack` in `next.config.ts`.
  - Theme colors (`brand`, `ink`, `muted`, `line`, `surface`) are defined with `@theme` in `src/app/globals.css`. There is no `tailwind.config`.
- **Testing and linting:** Vitest ^5.1.0 (unit), Playwright ^1.65.0 with Chromium only (e2e), ESLint 9 with `eslint-config-next`

## Commands

```bash
npm run dev          # dev server at http://localhost:3000
npm run build        # production build (npm run start serves it)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint, including the no-hardcoded-text rules
npm run test         # Vitest: tests/unit/**/*.test.ts
npm run test:e2e     # Playwright: builds and starts a production server first

npx vitest run tests/unit/messages-parity.test.ts   # one unit test file
npx vitest run -t "<test name>"                     # tests matching a name
npx playwright test tests/e2e/routing.spec.ts       # one e2e file
npx playwright install chromium                     # one-time e2e setup
```

Locally, Playwright reuses whatever server is already running on port 3000. If a dev server is running, the e2e tests run against it, not against a production build.

## Conventions

The full rules are in `.specify/memory/constitution.md`, which overrides conflicting habits. In short:

- **Naming:**
  - Files and folders: kebab-case (`site-header.tsx`)
  - Components and types: PascalCase
  - Variables and functions: camelCase
  - Constants: UPPER_SNAKE_CASE (`NAV_ITEMS`, `LOCALE_COOKIE_NAME`)
  - Translation keys: camelCase, grouped by feature (`cart.emptyMessage`)
- **Text:** every user-facing string goes in **both** `messages/en.json` and `messages/ar.json`. `src/types/next-intl.d.ts` types the keys from `en.json`.
- **Navigation:** use `Link`, `useRouter`, `usePathname` and `redirect` from `@/i18n/navigation`, not from `next/link` or `next/navigation`.
- **Components:** write Server Components by default. Mark a component `"use client"` only when it needs interactivity (the language switch and mobile menu do).
- **Next 16 params:** `params` is a Promise and has to be awaited.
- **Commits:** use Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`).
- **Feature workflow:** each feature follows the Spec Kit steps `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. The artifacts go in `specs/NNN-name/`, and `.specify/feature.json` points to the active feature.

## Do

- Use logical Tailwind utilities that work in both directions: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `border-s`, `rounded-e`. Flip directional icons with `rtl:-scale-x-100`.
- Format numbers, dates and currency with next-intl's `getFormatter` or `useFormatter`.
- Give every async action or view a loading state, and make every error the user can see translated and actionable. Make interactive elements keyboard-accessible, with translated labels.
- Design for small screens first.
- Run typecheck, lint, unit tests and e2e tests before merging. All of them must pass.
- Add a Constitution Check to every plan.

## Don't

- Don't put literal text in JSX, or literal `aria-label`/`alt`/`title`/`placeholder` values, in `src/**/*.tsx`. ESLint rejects them.
- Don't add a translation key to only one message file. `messages-parity.test.ts` fails.
- Don't use left/right classes such as `ml-`, `pr-`, `left-` or `text-right`. `no-physical-direction-classes.test.ts` fails.
- Don't use `any`. It's a lint error; use `unknown` and narrow it.
- Don't let the browser language choose the locale, and don't write the locale cookie anywhere except the language switch.
- Don't build future-phase features (payments, delivery time slots, reviews, coupons, bouquet builder) or placeholder UI for them until they have their own spec.
- Don't add a runtime dependency unless a plan justifies it.
