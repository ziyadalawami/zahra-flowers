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

## 2. Offline toast (`src/components/connection/offline-submit-toast.tsx`)

Revised after the user's review (2026-12-09): the first version put a message under each form's
button; it pushed the page down and stayed after the connection returned.

- One toast for every form, mounted once in `src/app/[locale]/layout.tsx` inside `CartProvider`, so
  it uses the cart's `ToastProvider` and corner and stacks with the cart's notices.
- Opens on `zahra:offline-submit` (the guard's event bubbles to `document`); stays while offline
  (`duration` infinite); closes on the window's `online` event, so it never outlasts the outage; the
  close button and swipe dismiss it. A second held press while it shows doesn't stack: the icon
  circle glows once (`data-nudge`, `globals.css` `.offline-toast-chip`, a shadow only, so it stays
  with reduced motion).
- Look: the toast's new `warning` variant (`src/components/ui/toast.tsx`): the theme's amber
  (`--warning`) at 10% on the card with a 32% border, foreground text, the `WifiOffIcon` in a small
  amber circle, title `connection.toastTitle`, body `connection.toastBody` in muted text. Amber
  because nothing failed; rose is kept for errors. The offline notice (§4) uses the same amber.
- Radix announces it, pauses on hover and focus, and moves focus to the corner with F8.
- `data-slot="offline-toast"`; on `/style-guide` as a sample in its own provider.

## 3. Connection error page (`src/app/[locale]/error.tsx`)

- When `isConnectionError(error, navigator.onLine)`: title `errorPage.connectionTitle`, body
  `errorPage.connectionBody`, buttons "Try again" (`errorPage.retry`, calls `retry()`) and "My orders"
  (`errorPage.myOrders`, link to `/orders`). Logged as today with only the digest, plus
  `kind: "connection"` (no personal data, FR-013).
- Otherwise: today's page unchanged (FR-012).

## 4. Offline notice (`src/components/connection/offline-notice.tsx`)

- Rendered at the top of the sticky site header (`src/components/layout/site-header.tsx`), so it
  stays in view wherever the page is scrolled; it hides nothing the header doesn't. While open it
  writes its height to `--offline-notice-height` on `<html>`, and what sits under the header adds it:
  the mobile menu panel, the sticky cart/checkout/account columns, the About note stage and the
  focus scroll margin (`globals.css`).
- Shown while `navigator.onLine` is false; the server and no-JS render show nothing.
- Always mounted. Closed is a zero-height grid row with `visibility: hidden` (`data-state`). Read by a
  visually hidden `aria-live="polite"` span (`data-slot="offline-notice-live"`); the bar is
  `aria-hidden`. Text `connection.notice`, `WifiOffIcon`, centred, `label-text`, on the muted surface
  in the same amber look as the toast (§2).
- Motion (animate skill, collapse recipe): the row grows 0fr → 1fr while the bar slides down from
  behind the top edge and fades in, all 200 ms `--ease-out`, so the page moves down with it instead of
  jumping; it leaves the same way. `visibility` (not `display`, which Firefox can't delay) hides it
  after the exit. Reduced motion: the space changes at once and only the fade plays.
- On `/style-guide` (both languages) as a static sample.

## 5. Messages (both `messages/en.json` and `messages/ar.json`)

| Key | English |
|-----|---------|
| `connection.toastTitle` | You're offline |
| `connection.toastBody` | Nothing was sent. Press again once you're connected. |
| `connection.toastClose` | Close |
| `connection.notice` | You're offline. Forms won't send until you're connected again. |
| `errorPage.connectionTitle` | We couldn't reach the store |
| `errorPage.connectionBody` | The connection dropped, so we can't confirm whether your last action went through. Check your connection, then look at My orders before trying again. |
| `errorPage.myOrders` | My orders |

Arabic is written with the same meaning and the site's Arabic voice, not word for word.
