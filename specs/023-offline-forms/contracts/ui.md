# UI Contract: Offline Form Handling

**Feature**: 023-offline-forms | **Date**: 2026-12-09

## 1. Submit guard (`src/components/connection/offline-submit-guard.tsx`)

- Mounted once in `src/app/[locale]/layout.tsx`; renders nothing.
- Adds one `submit` listener on `window`, capture phase. When `shouldHoldSubmit(navigator.onLine)`:
  `event.preventDefault()`, `event.stopPropagation()`, then dispatches
  `new CustomEvent("zahra:offline-submit")` on the form (`event.target`).
- Online: does nothing, so every form behaves exactly as today.
- Applies to every form: Server Action forms, auth forms, and GET forms (search, admin product search,
  saved-address picker).

## 2. Form message (`src/components/connection/form-connection-message.tsx`)

- Client component, no props except an optional `className`; placed in each form, right after the
  form's main button or button row.
- Finds its form with `closest("form")` on mount. Listens on that form for:
  - `zahra:offline-submit` → shows the message;
  - `submit` → hides it (the next real send, FR-007).
- Markup: `<p role="status" aria-live="polite">` holding `connection.formOffline`; empty and
  `hidden` while not shown, so it takes no space. Text in the destructive alert colour, small size,
  start-aligned, an icon from Lucide at stroke 1.25 (`WifiOffIcon`).
- Every `src/**/*.tsx` file with a `<form` renders it (unit test `form-connection-message.test.ts`;
  `src/components/style-guide/` excepted).

## 3. Connection error page (`src/app/[locale]/error.tsx`)

- When `isConnectionError(error, navigator.onLine)`: title `errorPage.connectionTitle`, body
  `errorPage.connectionBody`, buttons "Try again" (`errorPage.retry`, calls `retry()`) and "My orders"
  (`errorPage.myOrders`, link to `/orders`). Logged as today with only the digest, plus
  `kind: "connection"` (no personal data, FR-013).
- Otherwise: today's page unchanged (FR-012).

## 4. Offline notice (`src/components/connection/offline-notice.tsx`)

- Mounted in `src/app/[locale]/layout.tsx` above the site header, in the page flow (pushes the page
  down, covers nothing).
- Shown while `navigator.onLine` is false; the server and no-JS render show nothing.
- `role="status"`; text `connection.notice`, `WifiOffIcon`, centred, `label-text` size, on the muted
  surface with the destructive text colour. Enters with a short fade and drop (150–200 ms), leaves with
  a fade; reduced motion keeps only the fade.
- On `/style-guide` (both languages) as a static sample.

## 5. Messages (both `messages/en.json` and `messages/ar.json`)

| Key | English |
|-----|---------|
| `connection.formOffline` | You're offline, so nothing was sent. Try again once you're connected. |
| `connection.notice` | You're offline. Forms won't send until you're connected again. |
| `errorPage.connectionTitle` | We couldn't reach the store |
| `errorPage.connectionBody` | The connection dropped, so we can't confirm whether your last action went through. Check your connection, then look at My orders before trying again. |
| `errorPage.myOrders` | My orders |

Arabic is written with the same meaning and the site's Arabic voice, not word for word.
