# Research: User Profile, Saved Addresses and Change Password

**Feature**: `009-user-profile` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

Each decision lists what was chosen, why, and what was rejected. Spec references are to
`specs/009-user-profile/spec.md` unless another feature is named. Better Auth behaviour was read
from `node_modules/better-auth/dist/api/routes/update-user.mjs` (version 1.7.23, pinned).

---

## R1. Where the profile phone lives, and how name and phone are saved

**Decision**: A nullable `users.phone` column (stored in the normalized form of 007's
`normalizePhone`). It is **not** declared to Better Auth. The personal details action validates
with Zod and writes name and phone in one `prisma.user.update({ where: { id: session.user.id } })`
(`src/lib/account/profile-store.ts`).

**Rationale**:
- Better Auth has no cookie cache in this project, so `auth.api.getSession` reads the user row on
  every call: the new name is in the next session read, on the server and in the browser's
  `get-session` (FR-007). No session data needs rewriting.
- One write for both fields, under our Zod rules (002's `nameSchema`, 007's phone rule).
- `auth.api.updateUser` would also work for the name, but it rewrites the session cookie and
  cannot take the phone unless the phone becomes an additional field. Name and phone are profile
  data, not session handling, so constitution VI ("no custom session handling") is not touched.
- Undeclared columns are ignored by Better Auth's Prisma adapter on create (the column is
  nullable), and `toPublicSession` never forwards it to the browser.

**Alternatives considered**:
- *Phone as a Better Auth `additionalFields` entry*: it would appear in every session object for
  no benefit; only the account page and checkout need it, and they read it from the database.
- *A separate `profiles` table*: one nullable column doesn't justify a join (constitution V).

---

## R2. Showing the new name in the header

**Decision**: The personal details form calls `useSession().refetch()` when its state becomes
`success`, the same way `login-form.tsx` and `reset-password-form.tsx` do. Without JavaScript, the
form post renders a whole new page, whose header reads the session afresh.

**Rationale**: The header reads the session in the browser (`header-account.tsx`), so a server
write alone would leave the menu label stale until the next navigation.

**Alternatives considered**: *`router.refresh()`*: doesn't touch the client-side session store
that the header reads.

---

## R3. Saved addresses: one table, one default

**Decision**: A `saved_addresses` table (data-model.md) with the recipient and address fields of
007's checkout plus an optional `label`, `is_default`, timestamps, and a cascade foreign key to
`users`.
- **At most one default** per user is enforced by a partial unique index
  `ON saved_addresses (user_id) WHERE is_default` (raw SQL in the migration, like 007's CHECKs).
- **At least one default when any address exists** (FR-012) and **at most 10 per account**
  (FR-011) are kept by doing every write in one transaction that first locks the owner's user row
  (`SELECT id FROM users WHERE id = $1 FOR UPDATE`, parameterized), as 007's `placeOrder` does.
  Two tabs adding at once queue on the lock, so the count check is exact.
- The pure rules (`address-rules.ts`) decide: list order (default first, then newest first by
  `createdAt`, ties by `id`), whether a new address becomes the default (it does when the account
  has none), which address becomes the default after the default is deleted (the newest remaining
  one), and whether the limit is reached.

**Rationale**: The index makes "two defaults" impossible even if a bug slips through; the lock
makes the limit and "at least one default" exact without retries. Both rules are unit-tested as
plain functions (FR-029).

**Alternatives considered**:
- *`users.default_address_id` pointer*: rules out two defaults, but a deleted default then needs
  the same transaction to pick a new one, and the pointer adds a circular foreign key between
  `users` and `saved_addresses`. No simpler.
- *Serializable transactions with retries*: more moving parts than one row lock.

---

## R4. Sharing the address rules with checkout

**Decision**: Move 007's field helpers (`requiredText`, `optionalText`, the phone schema) and the
recipient/address part of `checkoutDetailsSchema` into an exported `deliveryAddressShape` in
`src/lib/checkout/checkout-schema.ts`. `checkoutDetailsSchema` spreads it (no behaviour change);
`savedAddressSchema` (`src/lib/account/address-schema.ts`) spreads it and adds `label` (optional,
single line, at most 40 code points). Errors keep 007's translation keys (`checkout.errors.*`), so
the account and checkout forms show the same messages (US2-9).

The profile phone uses an **optional** variant of the same phone schema: empty means "no phone"
(`null`), anything else must pass `normalizePhone`.

**Rationale**: FR-009 requires the same rules as checkout; one definition guarantees a saved
address is always valid when it fills the checkout form, and a profile phone is always a valid
recipient phone.

**Alternatives considered**: *A copy of the rules in `src/lib/account/`*: two lists of limits to
keep in step.

---

## R5. Account routes and forms that work without JavaScript

**Decision**:
- `/account`: one dynamic, `noindex` page with three sections (FR-001): personal details form,
  saved address list, change password form. It reads `?notice=` for the result of an address
  add/edit/delete (a fixed list, anything else ignored).
- `/account/addresses/new` and `/account/addresses/{addressId}`: the add and edit forms on their
  own pages (they have 7 fields; a page of their own is clearer on a phone and needs no dialog
  without JavaScript). Saving redirects to `/account?notice=…#addresses`.
- **Set as default** is a one-button form per list item. **Delete** is a two-step form per list
  item: `intent=review` returns `confirm`, the item shows the question with "Delete" and "Keep",
  then `intent=confirm` deletes and redirects with a notice naming the new default (US2-4, US2-6).
  This is the admin panel's pattern (008 R11).
- Every action is passed straight to `useActionState` with a hidden `locale` field; **no
  `.bind()`** (CLAUDE.md "Cart": a bound action hangs a no-JavaScript post). Forms remount with
  `key={state.nonce}` so typed values come back after an error.
- Access: every page calls `requireCustomer(locale, returnPath, "account")` (007's helper, with a
  new login reason `account`); every action reads the session first and redirects to the same login
  URL when it's gone (spec Edge Cases "Session expires"). Address ids come only from the form or the
  URL and every query is scoped by `userId`, so another customer's id behaves exactly like an
  unknown id: a 404 page, or a `missing` result for an action (SC-004).
- No `loading.tsx` in these routes; links into them use `PendingLinkIndicator` (007 R11).

**Rationale**: Mirrors the checkout and admin panel patterns that already pass the no-JavaScript
e2e tests.

**Alternatives considered**:
- *Inline edit dialogs on `/account`*: need JavaScript, or a second no-JS path.
- *Separate `/account/password` and `/account/addresses` pages*: FR-001 asks for one account page.

---

## R6. Choosing a saved address at checkout

**Decision**:
- The checkout page loads the customer's saved addresses (ordered by R3) and profile phone.
- Above the details form, a **`SavedAddressPicker`** is its own small `GET` form on `/checkout`
  with native radios `address` = each saved address id, or `new`, and a "Use this address" button.
  - **Without JavaScript**, choosing a radio and pressing the button reloads `/checkout?address=…`
    with the form filled from that address (US3-10).
  - **With JavaScript**, the button is hidden after hydration; changing the radio writes the
    address's values straight into the details form's inputs (by their existing ids,
    `checkoutFieldId`), or clears the recipient and address inputs for `new`. The delivery date and
    gift message are never touched.
- **Initial values** of the details form, in order of precedence:
  1. `?address=<id>` (no-JS choice): that address's recipient and address fields, plus the draft's
     date and gift message if there is a draft. An unknown or foreign id is ignored.
  2. `?address=new`: empty recipient and address fields, plus the draft's date and gift message.
  3. The checkout draft (returning from the summary, FR-018): exactly as saved.
  4. The default address (first visit, US3-1).
  5. Empty.
- **Which radio is selected** is derived, not stored: the explicit `?address=` choice; otherwise the
  saved address whose seven fields equal the initial values (`matchSavedAddress`, pure); otherwise
  `new`. So a draft built from a saved address and then edited shows "A new address", which is
  true: the order will not use the saved address as it is.
- The details form carries a hidden `addressSource` (`saved` | `new`, kept in step by the picker)
  and a **"Save to my addresses"** checkbox (unticked, FR-017) that is shown only when the source
  is `new`. Without JavaScript the source is fixed by the page load, which also fixes whether the
  box is shown.
- **Saving**: `saveCheckoutDetailsAction` first validates and saves the draft as today. Then, only
  when `addressSource === "new"` and the box is ticked, it calls `createSavedAddress` (the same
  locked transaction as the account page). The limit or an unexpected failure never blocks
  checkout: the action redirects to `/checkout/review?address=notSaved` (limit) or
  `?address=saveFailed`, and the summary shows a notice. Success redirects to
  `/checkout/review?address=saved`.
- Orders and drafts keep their own copies of the fields; nothing links them to a saved address
  (FR-014, US3-9).

**Rationale**: Two forms can't be nested, and the details form must keep working before
hydration. A GET picker is the smallest no-JS path; the JavaScript path is instant and keeps
whatever date and gift message the customer has typed.

**Alternatives considered**:
- *Radios inside the details form with a second submit button (`intent=useAddress`)*: the action
  would have to re-render the form instead of saving, mixing two jobs in one action and losing the
  "Edit details keeps the draft" rule.
- *Storing the chosen address id on the draft*: adds a link that FR-014 says must not affect the
  order, and goes stale when the address is edited.

---

## R7. "I'm the recipient" with the profile phone

**Decision**: The checkout page passes `accountPhone` (or `null`) to the details form next to
`accountName`. Ticking "I'm the recipient" fills the name **and** the phone when each input is
empty (FR-008). For parity without JavaScript, `saveCheckoutDetailsAction` also fills an empty
phone from the profile when the box is ticked, as it already does for the name.

---

## R8. Changing the password through Better Auth

**Decision**: `changePasswordAction` (`src/app/[locale]/account/actions.ts`) does, in order:
1. Session check (redirect to log in if gone).
2. Zod: `currentPassword` (present, at most 128) and `newPassword` (002's `newPasswordSchema`),
   and the new one must differ from the current one (`passwordUnchanged`, compared as typed).
3. Throttle check (R9). Refused attempts are not recorded.
4. `auth.api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true },
   headers })` inside `runWithEmailLocale(locale, …)`.
5. On Better Auth error code `INVALID_PASSWORD`: record a failure (R9) and return
   `fieldErrors.currentPassword = "currentPasswordWrong"`. Any other error: `unexpected`.
6. On success: send the "password changed" email (R10), log `password changed`, and return
   `success`. The form calls `useSession().refetch()`.

What Better Auth 1.7.23 does with `revokeOtherSessions: true` (read from the source): it verifies
the current password, then **in one transaction** deletes **all** of the user's sessions, stores the
new hash and creates a **new** session, and sets the new session cookie (written by the
`nextCookies` plugin in a Server Action). Consequences, all acceptable and recorded here:
- The customer stays logged in on this browser with a new session (FR-022) and every other session
  ends, including the old one on this browser.
- The new session's 30 days start now, like a fresh login: the customer has just proved the
  password, so this matches 002 FR-017's "from login".
- For an admin, the 12-hour admin window (008 FR-003a) also restarts, for the same reason.
- Carts, checkout drafts and orders belong to the user, not the session, so nothing is lost on the
  other devices (spec Edge Cases).
- The endpoint uses `sensitiveSessionMiddleware`, which needs a valid session but **not** a fresh
  one (unlike `freshSessionMiddleware`, which refuses sessions older than `freshAge`, one day by
  default). A customer who logged in weeks ago can change the password. Re-check this on any
  Better Auth upgrade.

**Rationale**: The constitution (VI) forbids custom password hashing and session handling; this
endpoint does the check, hash and session swap atomically. It is called from the server only, so
the HTTP allowlist in `src/app/api/auth/[...all]/route.ts` stays unchanged.

**Alternatives considered**:
- *`revokeOtherSessions: false` plus `auth.api.revokeOtherSessions`*: two calls, not atomic, and a
  failure in between would leave other sessions alive after the password changed.
- *Hashing with `ctx.password.hash` ourselves*: custom password handling (constitution VI).
- *A "confirm new password" field, like the reset form*: the spec (US4-1) asks for two fields,
  current and new, with show/hide controls; the visible-password toggle covers typos.

---

## R9. Limiting wrong current passwords

**Decision**: A new `AuthThrottleKind` value `PASSWORD_CHANGE_FAILURE`, stored in the existing
`auth_throttle_events` table with `emailKey` = the account email's HMAC key (the email can't change
in this feature, so the key is stable per account). A pure `decidePasswordChange({ failures, now })`
in `throttle.ts` reuses the login rule's shape: 5 failures in 15 minutes block further attempts
until 15 minutes after the newest failure (FR-021). The store gets
`checkPasswordChange(email)` and `recordPasswordChangeFailure(email)`. Refusals return
`formError: "tooManyAttempts"` with `retryAfterSeconds`, shown with the existing `Cooldown` text.
It never affects login or reset (spec Assumptions).

**Rationale**: Same table, same keyed hashing and 24-hour clean-up as the login limits; one more
pure function with unit tests.

**Alternatives considered**: *Better Auth's built-in rate limiter*: it applies to its HTTP
endpoints, which are not exposed; server calls bypass it.

---

## R10. The "password changed" email

**Decision**: Reuse `buildPasswordChangedEmail` (sent today after a reset). It gains a required
`changedAt: Date` and `timeZone: string` and adds one line, `emails.passwordChanged.when`
("This happened on {time}."). The time is formatted with next-intl's `createFormatter` in the
email's language and the **store's** time zone (`STORE_TIME_ZONE`), with the zone name shown, since
the customer's own time zone is unknown on the server. The reset flow's `onPasswordReset` passes
the same values, so both emails match.

The language is the page the change was made from (002 FR-031). `changePasswordAction` sends the
email itself after `auth.api.changePassword` returns, outside `runWithEmailLocale`, so it passes the
action's `locale` directly instead of calling `getEmailLocale` (which would fall back to the
sign-up language there). The spec's FR-023 wording was aligned to this.
A failed send is logged and does not undo the change (as for resets).

**Alternatives considered**: *A new template*: the existing one already says the right thing and
links to "Forgot password".

---

## R11. Logging

**Decision**: `src/lib/account/log.ts`, one JSON line per event, scope `account`: `profile updated`,
`address created`, `address updated`, `address deleted`, `default changed`, `address limit`,
`password changed`, `password change refused` (reason `wrongPassword` | `throttled`),
`unexpected error`. Details are `userId`, `addressId` and a short `reason` only (FR-028); no names,
phones, addresses, labels or passwords.

---

## R12. Tests

**Decision**:
- **Vitest**: `address-rules.test.ts` (order, default on add, default after delete, limit,
  `matchSavedAddress`), `account-schemas.test.ts` (name, optional phone, saved address with label,
  password change incl. `passwordUnchanged`), additions to `throttle.test.ts`
  (`decidePasswordChange`), `checkout-schema.test.ts` (unchanged behaviour after the refactor) and
  `email-templates.test.ts` (the time line in both languages).
- **Playwright** (default project; nothing touches the catalog): `account-profile.spec.ts`,
  `account-addresses.spec.ts`, `account-password.spec.ts` (two browser contexts, outbox email,
  throttle), `checkout-saved-address.spec.ts`, and `account-no-js.spec.ts`, with axe on `/account`,
  the address form and checkout in both locales (SC-007).

**Rationale**: FR-029 lists exactly these rules; the pure parts are unit-tested and the
database-level guarantees (one default, limit, session ending, ownership) end to end.
