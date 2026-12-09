# Research: Offline Form Handling

**Feature**: 023-offline-forms | **Date**: 2026-12-09

## R1. Why one press offline replaces the page today

- **Finding**: every action form passes a Server Action to `useActionState` (28 files) or to a form
  `action` (auth forms). With JavaScript, React sends the form with `fetch`. When the device is offline
  the `fetch` rejects (`TypeError`, "Failed to fetch" in Chromium), the action's promise rejects, React
  throws it during render, and the nearest error boundary, `src/app/[locale]/error.tsx`, replaces the
  page ("We couldn't load this page"). Reproduced on 2026-12-09 with Add to cart on a product page.
- Without JavaScript the browser posts the form itself and, offline, shows its own "no internet" page;
  nothing reaches the store. This stays as it is (spec Edge Cases).

## R2. Stopping a send while the device is offline, without touching no-JS forms

- **Decision**: one `submit` listener on `window` in the capture phase. When `navigator.onLine` is
  `false` it calls `preventDefault()` and `stopPropagation()` and dispatches a `zahra:offline-submit`
  event on the form. Nothing is sent, so the page, every typed value and every chosen file stay.
- **Rationale**: React's form action plugin (`react-dom-client`, `extractEvents$1`) only runs the action
  when `nativeEvent.defaultPrevented` is false; `stopPropagation()` at `window` capture also keeps
  React's own `onSubmit` handlers (search box) from running. One listener covers every form, including
  ones added later. With no JavaScript the listener doesn't exist, so progressive enhancement is
  untouched, and no Server Action is wrapped or bound (CLAUDE.md "Don't .bind() Server Actions").
- **Alternatives considered**:
  - *Wrap each action in a client function that catches the rejection*: React then renders the form's
    `action` as a JavaScript URL, so no-JS posts break (constitution III, every form works without JS).
    Rejected.
  - *Patch `window.fetch` and return a fake answer*: the answer must be a React Server Components
    payload shaped like each action's state. Fragile across 30+ forms. Rejected.
  - *`onSubmit` in every form*: same effect as the single listener, but 39 places to keep in step.
    Rejected.

## R3. When the device thinks it is online but the request fails on the way

- **Decision**: these failures still reach the error boundary (R1). `error.tsx` recognises a connection
  failure with a pure, tested rule (`isConnectionError` in `src/lib/connection/connection-rules.ts`):
  a `TypeError` without a server `digest`, or `navigator.onLine === false`. It then shows a dedicated
  message: the store couldn't be reached, so the last action can't be confirmed; check "My orders"
  before trying again. Other errors keep today's page (FR-012).
- **Rationale**: once a request has left the phone it may have been saved (spec User Story 2). React
  has already unmounted the form when the boundary renders, so typed values can't be kept in this case
  without wrapping each action (rejected in R2). The common case, no signal at all, is caught by R2
  before anything is sent and keeps everything (FR-002). The spec's FR-002 and FR-004 are worded for
  these two cases (updated with this plan).
- **Browsers' wording** of the rejection differs (Chromium "Failed to fetch", Firefox "NetworkError when
  attempting to fetch resource.", Safari "Load failed"), so the rule checks the type and the missing
  digest rather than the text. A server error always carries a `digest`.
- **Alternatives considered**: a per-form error boundary: still unmounts the inputs. Saving every form
  to session storage before sending and restoring it: large, touches every form, and risky for
  passwords and card pages. Rejected.

## R4. No time limit of the site's own

- **Decision** (Clarifications Q2): no timer. A slow request keeps the button pending (`useFormStatus`)
  until the browser either answers or fails; the failure then follows R3.

## R5. Double orders and charges after a lost answer (FR-006)

- **Finding: already protected; tests only.**
  - *Place order*: every checkout draft has a unique `checkoutKey` (`orders.checkout_key` is unique).
    `placeOrder` (`src/lib/checkout/order-store.ts`) first looks for an order with that key and, if it
    belongs to the customer, returns it with `repeated: true`; the action then redirects to that order.
    A second press can't create a second order.
  - *Card payment*: `startPaymentAttempt` (`src/lib/payments/payment-store.ts`) answers `alreadyPaid`
    for a paid order and reuses an open session otherwise ("at most one session can take money at a
    time").
  - *Cancel*: a second cancel answers `alreadyCancelled`.
- **Plan**: E2E tests cut the answer on purpose (Playwright `page.route` lets the request reach the
  store, then aborts the response) and check one order, one payment, and the messages (SC-004).

## R6. Where the message shows (FR-004)

> **Revised 2026-12-09 after the user's review:** the per-form message below pushed the page down and
> stayed after the connection returned. It was replaced by one amber toast for every form
> (contracts/ui.md §2), which needs nothing in the forms and closes on `online`. The text below is
> the first decision, kept for the record.

- **Decision**: a small client component, `FormConnectionMessage`, placed in each form next to its
  button. It finds its form with `closest("form")`, shows the translated offline message when the guard
  dispatches `zahra:offline-submit` on that form, and hides it on the form's next real submit (FR-007).
  A visually hidden `aria-live="polite"` region reads it (FR-010); no `status` role, since one per form would leave pages with many status regions.
- **Coverage**: a guard unit test, like `no-bound-actions.test.ts`, checks that every `src/**/*.tsx` file
  with a `<form` renders `FormConnectionMessage` (style-guide samples excepted), so new forms can't miss
  it (SC-001).
- **Alternatives considered**: inside the shared submit buttons (`SubmitButton`, `AccountSubmitButton`,
  auth `SubmitButton`): 8 action forms and the GET forms don't use them, and a message inside a button
  group's flex row breaks some layouts. Inserting the message from the listener with plain DOM: React
  owns those nodes. Rejected.

## R7. GET forms and auto-applied controls

- **Decision**: search box, admin product search and the saved-address picker submit as forms, so the
  guard covers them too (they get `FormConnectionMessage`). The shop's sort select and filter
  checkboxes apply themselves without a submit; offline they behave like following a link (browser
  page), which the spec leaves out of scope.

## R8. The offline notice (User Story 3, FR-009)

- **Decision**: `OfflineNotice`, a client component at the top of the sticky header (first placed above
  the header, but then it scrolled away; moved after the user's review).
  It reads `navigator.onLine` with `useSyncExternalStore` and the `online`/`offline` events (server
  snapshot: online, so nothing renders on the server or for no-JS visitors). In the page flow (not
  floating), so it covers nothing; a hidden `aria-live="polite"` region announces it once.
- **Design**: the alert colours and `label-text` scale already on `/style-guide`; a short fade and rise
  in and out under the animate skill's rules, with reduced motion keeping only the fade (CLAUDE.md
  design system). Shown on `/style-guide` in both languages.

## R9. Testing offline in Playwright

- `context.setOffline(true)` sets `navigator.onLine` to `false` and fires `offline` in Chromium, so
  User Stories 1 and 3 test directly. User Story 2 uses `page.route` on the action `POST` (header
  `next-action`): `route.fetch()` lets the store process it, then `route.abort("internetdisconnected")`
  drops the answer.
