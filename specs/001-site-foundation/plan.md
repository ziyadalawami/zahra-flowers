# Implementation Plan: Site Foundation (Shared Layout, Language Switching, RTL)

**Branch**: `001-site-foundation` | **Date**: 2026-11-13 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-site-foundation/spec.md`

## Summary

Create the Next.js App Router project and its bilingual shell. All pages live under
`/[locale]` (`en`, `ar`, both prefixed), and a next-intl proxy redirects addresses without a
prefix. That proxy uses only the remembered `NEXT_LOCALE` cookie (1 year) and never the browser
language, so first-time visitors always get English.

A server-rendered `[locale]` layout sets `lang`/`dir` so the page is right-to-left from the first
paint. It renders a shared header (logo, nav, language switch, login, cart, and a collapsible menu
below 1024px) and a footer. Pages: Home, Shop, About, Contact, Cart, Login (placeholders), plus a
localized 404 that returns a real 404 status.

Hardcoded text and missing translations are blocked by lint, types, and a key-parity test.
Physical-direction CSS is blocked by a unit test. Playwright e2e tests check routing, RTL, cookies,
and responsiveness. Research: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 5.x (`strict`), React 19, Node.js 24 LTS

**Primary Dependencies**: Next.js (App Router, v16+), next-intl v4, Tailwind CSS v4.
Dev only: ESLint (`eslint-config-next`, flat config), Vitest, Playwright.

**Storage**: N/A for this feature. Only the language preference cookie in the browser. Prisma and
PostgreSQL are deferred to the first data feature (research R13).

**Testing**: Vitest (unit), Playwright (e2e against `next build` + `next start`)

**Target Platform**: Vercel; current mobile and desktop browsers (Safari iOS, Chrome Android,
Chrome/Edge/Firefox/Safari desktop)

**Project Type**: Web application (one Next.js app; server and client in the same project)

**Performance Goals**: Statically generated pages; language switch completes in < 1s (SC-002);
no layout shift from fonts or direction

**Constraints**: Usable from 320px wide; no horizontal scroll at 320/768/1280px (SC-006); no
flash of left-to-right layout in Arabic; keyboard-operable header (SC-008)

**Scale/Scope**: 2 locales × 7 routes (6 pages + 404); ~10 components; ~60 translation keys per
locale

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
|-----------|------------------------|--------|
| I. Bilingual by Default | All text is in `messages/{en,ar}.json`. `react/jsx-no-literals` lint, typed message keys, and a key-parity test. Server-rendered `lang`/`dir`. Logical Tailwind utilities, enforced by a test. Directional icons mirrored. The footer year goes through next-intl `format.dateTime` (Western digits in both locales). Lint rejects literal `aria-label`/`alt`/`title`/`placeholder`. | ✅ |
| II. Type Safety & Server-Side Validation | `strict` tsconfig, no `any`. The only input is the locale segment, validated on the server with `hasLocale` against a fixed list. There is no form or user input, so Zod is not needed yet. No prices. | ✅ |
| III. Mobile-First, Clear UX | Styles are written mobile-first; the menu collapses below 1024px. A localized 404 page. A skip link, landmarks, and translated accessible names. The language switch (the only async user action) shows a pending state via `useLinkStatus`. There are no data-loading views yet. | ✅ |
| IV. Tested Commerce Logic | No commerce logic in this feature. Unit and e2e tests cover the foundation instead (R12). | ✅ (N/A) |
| V. Extensible Scope, YAGNI | Cart and Login are "coming soon" pages only. No Prisma, auth, or Zod setup. `NAV_ITEMS` and the `[locale]` route group let later features plug in. | ✅ |
| VI. Secure by Default | No secrets. `.env*` is git-ignored from the start, with `.env.example` committed empty. No auth yet. | ✅ |
| Tech stack & naming | Next.js App Router, Tailwind, next-intl, Vercel. kebab-case files, PascalCase components, UPPER_SNAKE constants, camelCase message keys. | ✅ |

**Post-design re-check (after Phase 1)**: ✅ All gates still pass. The design adds Vitest and
Playwright as dev dependencies; research R12 justifies them. No violations, so Complexity Tracking
is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-site-foundation/
├── plan.md              # This file
├── research.md          # Phase 0 decisions (R1–R13)
├── data-model.md        # Locale, LocalePreference cookie, NavItem, Messages
├── quickstart.md        # Run + validation scenarios
├── contracts/
│   ├── routes.md        # URLs, redirects, status codes, cookie
│   └── ui-shell.md      # Header/footer/menu roles, names, behaviour
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks
```

### Source Code (repository root)

```text
messages/
├── en.json
└── ar.json

src/
├── proxy.ts                         # next-intl handler; strips Accept-Language (R3)
├── app/
│   ├── layout.tsx                   # Pass-through root layout (returns children)
│   ├── not-found.tsx                # Fallback 404 outside any locale (own <html>)
│   ├── globals.css                  # Tailwind v4 entry + theme tokens
│   └── [locale]/
│       ├── layout.tsx               # <html lang dir>, fonts, provider, header/footer, metadata
│       ├── page.tsx                 # Home
│       ├── not-found.tsx            # Localized 404
│       ├── [...rest]/page.tsx       # Catch-all → notFound()
│       ├── shop/page.tsx
│       ├── about/page.tsx
│       ├── contact/page.tsx
│       ├── cart/page.tsx            # Coming soon
│       └── login/page.tsx           # Coming soon
├── i18n/
│   ├── routing.ts                   # defineRouting: locales, defaultLocale, prefix, cookie
│   ├── navigation.ts                # createNavigation → Link, usePathname, …
│   ├── request.ts                   # getRequestConfig: load messages
│   └── locale-config.ts             # LOCALE_DIRECTIONS, getDirection()
├── components/
│   ├── layout/
│   │   ├── site-header.tsx
│   │   ├── site-footer.tsx
│   │   ├── main-nav.tsx             # Inline nav (≥ lg)
│   │   ├── mobile-menu.tsx          # Client: disclosure panel (< lg)
│   │   ├── nav-link.tsx             # Client: aria-current
│   │   └── language-switch.tsx      # Client
│   ├── icons/
│   │   ├── cart-icon.tsx
│   │   ├── user-icon.tsx
│   │   ├── menu-icon.tsx
│   │   └── close-icon.tsx
│   └── placeholder-page.tsx         # Shared title + body for placeholder pages
├── lib/
│   └── nav-items.ts                 # NAV_ITEMS
└── types/
    └── next-intl.d.ts               # AppConfig augmentation (typed Messages/Locale)

tests/
├── unit/
│   ├── messages-parity.test.ts
│   ├── no-physical-direction-classes.test.ts
│   └── locale-config.test.ts
└── e2e/
    ├── routing.spec.ts              # Redirects, 404 status, unsupported locale
    ├── language.spec.ts             # Switch, cookie persistence, lang/dir
    ├── layout.spec.ts               # Header/footer on every page, active link, a11y names
    └── responsive.spec.ts           # Menu behaviour, no horizontal scroll at 3 widths × 2 locales

next.config.ts                       # createNextIntlPlugin
eslint.config.mjs
vitest.config.ts
playwright.config.ts
tsconfig.json                        # strict
.env.example
```

**Structure Decision**: A single Next.js project at the repository root with a `src/` directory.
UI routes live under `src/app/[locale]`, i18n configuration under `src/i18n`, and shared UI under
`src/components`. Translation files live in a root `messages/` folder. Unit tests and e2e tests
are separate folders under `tests/`. Later features add `src/lib/` business logic and `prisma/`
when needed.

## Complexity Tracking

No constitution violations to justify.
