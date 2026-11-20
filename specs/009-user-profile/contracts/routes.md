# Contract: Routes, Server Actions and Access

**Feature**: `009-user-profile` | [research.md](../research.md) | [data-model.md](../data-model.md)

Paths are shown without the locale prefix; every one exists under `/en` and `/ar`.

## Access matrix

| Request | Logged out | Logged in (any customer, including admins) |
|---------|-----------|--------------------------------------------|
| `GET /account` | 307 → `/login?next=/{locale}/account&reason=account` | 200 |
| `GET /account/addresses/new` | 307 → login, `next` = this path | 200 (with 10 addresses: the limit notice instead of the form) |
| `GET /account/addresses/{id}` | 307 → login, `next` = this path | 200 for an own address; **404** (translated page) for unknown, malformed or another customer's id |
| Any account Server Action | redirect → login with `next` = the form's page | runs, scoped to `session.user.id` |
| `GET /checkout?address=…` | unchanged (007: login with `reason=checkout`) | 200; a foreign/unknown id is ignored |

All account pages: `dynamic = "force-dynamic"`, metadata `noindex` (FR-003), built with
`buildPageMetadata`, no `loading.tsx` (R5). The login page accepts the new reason `account`
(`LOGIN_REASONS`) and shows its note.

## Pages

### `/account`

- Query: `notice` (see data-model.md `accountNoticeParam`). For `addressDeletedNewDefault` the
  notice names the new default, which is the first address in the list.
- Sections, in order, each a `<section aria-labelledby>` with an `id` for in-page links:
  1. `#details`: `ProfileForm` (name, read-only email, phone).
  2. `#addresses`: notice (if any), `SavedAddressList`, "Add address" link (or the limit text).
  3. `#password`: `ChangePasswordForm`.

### `/account/addresses/new` and `/account/addresses/{id}`

- `SavedAddressForm` in add or edit mode, with a "Back to my account" link.
- Edit loads the address with `readSavedAddress(userId, id)`; `null` → `notFound()`.

### `/checkout` (changed)

- New query `address` (`<id>` | `new`), read only by this page (R6 precedence).
- Loads `listSavedAddresses(userId)` and `readProfile(userId).phone`.
- Renders `SavedAddressPicker` above `CheckoutDetailsForm` when the customer has ≥ 1 address.

### `/checkout/review` (changed)

- New query `address` (`saved` | `notSaved` | `saveFailed`): shows the matching notice above the
  summary. Anything else is ignored.

## Server Actions

All in `src/app/[locale]/account/actions.ts` unless noted. Every one: parses the hidden `locale`
(`parseActionLocale`), reads the session (logged out → login redirect), validates with Zod, never
accepts a user id from the form, logs ids only, and returns `AccountActionState`.

| Action | Form fields | Success | Errors |
|--------|-------------|---------|--------|
| `updateProfileAction` | `locale`, `name`, `phone` | `success` (form calls `refetch()`) | field errors; `unexpected` |
| `createAddressAction` | `locale`, `label`, address fields | redirect `/account?notice=addressAdded#addresses` | field errors; `limit`; `unexpected` |
| `updateAddressAction` | `locale`, `addressId`, `label`, address fields | redirect `/account?notice=addressUpdated#addresses` | field errors; gone → redirect `/account?notice=missing#addresses`; `unexpected` |
| `setDefaultAddressAction` | `locale`, `addressId` | redirect `/account#addresses` (list shows the new default) | gone → redirect `/account?notice=missing#addresses`; `unexpected` |
| `deleteAddressAction` | `locale`, `addressId`, `intent` = `review` \| `confirm` | `review` → `confirm`; `confirm` → redirect `/account?notice=addressDeleted…#addresses` (`addressDeletedNewDefault` when a new default was chosen) | gone → redirect `/account?notice=missing#addresses`; `unexpected` |
| `changePasswordAction` | `locale`, `currentPassword`, `newPassword` | `success`; new session cookie set; other sessions ended; email sent | field errors incl. `currentPasswordWrong`, `passwordUnchanged`; `tooManyAttempts` + `retryAfterSeconds`; `unexpected` |
| `saveCheckoutDetailsAction` (007, changed; `checkout/actions.ts`) | + `addressSource`, `saveAddress` | redirect `/checkout/review`, with `?address=saved\|notSaved\|saveFailed` when a save was asked for | unchanged |

"Gone" covers a malformed id, an address deleted elsewhere and another customer's id alike (I3,
SC-004); the redirect refreshes the list (spec Edge Cases "Two tabs").

Order inside `changePasswordAction`: session → Zod → throttle check → `auth.api.changePassword`
(`revokeOtherSessions: true`, inside `runWithEmailLocale`) → on `INVALID_PASSWORD` record a failure
→ on success send the email and log. Passwords never appear in the returned state or in logs.

## Better Auth surface

Unchanged: `src/app/api/auth/[...all]/route.ts` still serves only `GET get-session` and
`POST sign-out`. `changePassword` is called on the server (`auth.api.*`), never over HTTP.

## Logging

`src/lib/account/log.ts`, JSON lines `{ scope: "account", event, outcome, userId?, addressId?,
reason? }`. Events in research R11. Never names, phones, addresses, labels, emails or passwords.
