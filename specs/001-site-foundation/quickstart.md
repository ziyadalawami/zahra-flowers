# Quickstart & Validation: Site Foundation

**Feature**: [spec.md](./spec.md) | **Date**: 2026-11-13

## Prerequisites

- Node.js 24 LTS and npm
- No database or environment variables are needed for this feature
- Playwright browsers, installed once with `npx playwright install --with-deps chromium`

## Run

```bash
npm install
npm run dev          # http://localhost:3000
```

## Automated checks (must all pass before merge)

```bash
npm run typecheck    # tsc --noEmit (strict)
npm run lint         # includes react/jsx-no-literals
npm run test         # Vitest: translation key parity, no physical-direction classes, getDirection
npm run build
npm run test:e2e     # Playwright against the production build
```

## Manual validation scenarios

Use a fresh private window for each scenario that starts with "no cookie".

| # | Steps | Expected | Spec |
|---|-------|----------|------|
| 1 | No cookie, browser language set to Arabic; open `/` | Redirect to `/en`, English, `dir="ltr"` | FR-011 |
| 2 | On `/en/contact`, click "العربية" | `/ar/contact`, all text in Arabic, layout mirrored | US2 #1, FR-010 |
| 3 | After step 2, close the browser and reopen it; open `/` | Redirect to `/ar` | US3 #2, FR-012 |
| 4 | Remembered `ar`; open `/shop` | Redirect to `/ar/shop` | Q3 |
| 5 | Remembered `ar`; open `/en/about` from a link | English About page; the remembered choice stays `ar` | US3 #4 |
| 6 | Open `/en/does-not-exist` and `/fr/shop` | Not-found page with header and footer, HTTP 404, link back home | FR-008, Q3 |
| 7 | Click the cart icon, then the login link | Translated "coming soon" pages | FR-005 |
| 8 | At 375px width: open the menu, press Escape, reopen it, choose Shop | Menu toggles; focus returns to the button; Shop loads with the menu closed | US4, FR-018 |
| 9 | With the menu open at 900px, widen to 1280px | Inline navigation, no overlay left on screen | Edge case |
| 10 | Tab through the header in both languages | Every control is reachable, with a visible focus outline and translated names | FR-019, SC-008 |
| 11 | Check every page at 320, 768, and 1280px in `en` and `ar` | No horizontal scrollbar | SC-006 |

The full URL and status-code table is in [contracts/routes.md](./contracts/routes.md). The header
structure is in [contracts/ui-shell.md](./contracts/ui-shell.md).
