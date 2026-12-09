# Data Model: Offline Form Handling

**Feature**: 023-offline-forms | **Date**: 2026-12-09

No database tables, columns or migrations. Nothing new is stored on the server or in cookies. The
feature only reads the browser's connection state and changes what a person sees.

## Browser-side state

| State | Where | Values | Changes when |
|-------|-------|--------|--------------|
| Connection | `navigator.onLine`, read through `useSyncExternalStore` | online / offline; the server and no-JS render count as online | the browser fires `online` or `offline` |
| A form's offline message | `FormConnectionMessage`, local React state | hidden / shown | shown on `zahra:offline-submit` for its form; hidden on that form's next real submit |
| The offline notice | `OfflineNotice` | hidden / shown | follows Connection |

## Pure rules (unit-tested, `src/lib/connection/connection-rules.ts`)

- `shouldHoldSubmit(online: boolean): boolean`: a submit is held (not sent) exactly when the device
  reports it is offline (research R2).
- `isConnectionError(error: unknown, online: boolean): boolean`: true for a `TypeError` that carries no
  server `digest`, or for any error while the device reports it is offline; false for server errors,
  which always carry a `digest` (research R3).

## Existing data this feature relies on (unchanged)

- `orders.checkout_key` (unique): a repeated Place order returns the existing order (research R5).
- `payment_attempts` with one open session per order: a repeated card payment reuses it or answers
  "already paid" (research R5).
