# Quickstart: Offline Form Handling

**Feature**: 023-offline-forms | **Date**: 2026-12-09

## Prerequisites

- `docker compose up -d db`, then `npm run db:migrate` and `npm run db:seed`.
- For E2E: nothing on port 3000 (Playwright builds and starts its own server), or a server started with
  the E2E settings (CLAUDE.md "E2E tests").

## Automated checks

```bash
npm run typecheck
npm run lint
npx vitest run tests/unit/connection-rules.test.ts tests/unit/messages-parity.test.ts
npx playwright test tests/e2e/offline-forms.spec.ts --no-deps
```

Expected: all pass. The E2E spec covers:

1. **Offline add to cart (US1)**: product page, `setOffline(true)`, press Add to cart → product page
   still there, the amber offline toast, cart count unchanged; a second press doesn't stack; back
   online, the toast closes by itself, press again → added.
2. **Offline checkout details (US1)**: fill every field, go offline, continue → all values kept,
   toast shown; online → review step.
3. **Admin product edit (US1)**: same for Save.
4. **Arabic (US1)**: the message in Arabic, inside the form, read as a status.
5. **Lost answer on Place order (US2)**: the route lets the order through, drops the answer → "We
   couldn't reach the store" page with My orders; press Place order again from the review page →
   the existing order opens; exactly one order in the database.
6. **Lost answer on card payment (US2)**: one payment session; the order is never paid twice.
7. **Offline notice (US3)**: appears on going offline, disappears on coming back, without reload,
   in both languages; nothing on the page is covered.
8. **No-JS forms**: unchanged (existing `*-no-js.spec.ts` keep passing).

## By hand

1. `npm run dev`, open `http://localhost:3000/en` on a phone-sized window.
2. DevTools → Network → Offline. The notice appears at the top.
3. Open a product, press Add to cart: the page stays, the message appears under the button.
4. Fill the checkout details, press Continue: every value stays.
5. Network → Online: the notice goes; press again and it sends.
6. Repeat in `/ar`.
7. `/en/style-guide` and `/ar/style-guide`: the notice and the form message samples.
