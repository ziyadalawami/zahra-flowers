# Zahra Flowers

A bilingual (English / Arabic, full right-to-left) flower store built with Next.js App Router,
TypeScript, Tailwind CSS v4, and next-intl. Project rules live in
[`.specify/memory/constitution.md`](.specify/memory/constitution.md); feature specs live in
[`specs/`](specs/).

## Prerequisites

- Node.js 24 LTS and npm
- Playwright's Chromium for e2e tests: `npx playwright install chromium`
- No environment variables are needed yet (see `.env.example`)

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Development server at http://localhost:3000 |
| `npm run build` / `npm run start` | Production build / server |
| `npm run typecheck` | TypeScript (strict) |
| `npm run lint` | ESLint, including the no-hardcoded-text rules |
| `npm run test` | Vitest unit tests (`tests/unit`) |
| `npm run test:e2e` | Playwright e2e tests (`tests/e2e`) against a production build |

All of these must pass before merging.

## Project structure

```text
messages/              en.json, ar.json — every user-facing string
src/proxy.ts           locale redirects (ignores browser language, keeps the remembered choice)
src/i18n/              routing, navigation helpers, request config, direction helpers
src/app/[locale]/      pages; layout.tsx sets <html lang dir>, header, footer
src/components/        layout (header, footer, menu, language switch), icons, placeholder page
src/lib/               shared constants and helpers (NAV_ITEMS, page metadata)
tests/unit/            translation parity, RTL class scan, locale helpers
tests/e2e/             layout, language, responsive, routing
```

## Internationalization rules

- **No hardcoded text.** Add every string to **both** `messages/en.json` and `messages/ar.json`
  (camelCase keys grouped by feature, e.g. `cart.emptyMessage`). Lint rejects JSX text and literal
  `aria-label`/`alt`/`title`/`placeholder`; a unit test fails if the two files have different keys.
- **RTL-safe styles only.** Use logical Tailwind utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`,
  `end-`, `text-start`, `border-s`, `rounded-e`, …). A unit test fails on `ml-`, `pr-`, `left-`,
  `text-right`, etc. Mirror directional icons with `rtl:-scale-x-100`.
- **Format numbers and dates** with next-intl's formatter (`getFormatter` / `useFormatter`), never
  by concatenation.
- **Adding a page:** create `src/app/[locale]/<name>/page.tsx`, call `resolveLocale(params)`, read
  text with `getTranslations`, and export `generateMetadata` using `buildPageMetadata`. Add it to
  `NAV_ITEMS` in `src/lib/nav-items.ts` if it belongs in the navigation.

## How language selection works

- Every URL starts with `/en` or `/ar`. Addresses without a prefix (`/`, `/shop`) redirect to the
  remembered language, or English if none (the browser's language is ignored).
- The language switch remembers the choice in the `NEXT_LOCALE` cookie for one year. Opening a
  shared `/en/...` or `/ar/...` link shows that language without changing the remembered choice.
