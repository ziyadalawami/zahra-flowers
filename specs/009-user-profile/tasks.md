---

description: "Task list for 009-user-profile"
---

# Tasks: User Profile, Saved Addresses and Change Password

**Input**: Design documents from `specs/009-user-profile/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes.md](./contracts/routes.md),
[contracts/ui-account.md](./contracts/ui-account.md), [quickstart.md](./quickstart.md)

**Tests**: Included. FR-029 and constitution Principle IV require automated tests for input
validation, the address limit, the default-address rules, the checkout choice of saved address, the
current-password check with its limit, and the ending of other sessions.

**Organization**: Tasks are grouped by user story so each story can be built and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: The user story the task belongs to (US1–US4)

## Conventions for every task

- Follow CLAUDE.md: `Link`/`redirect` from `@/i18n/navigation`; no literal text in JSX; logical
  Tailwind utilities only; no `any`; every new message key goes into **both** `messages/en.json`
  and `messages/ar.json` (Arabic written properly, no letter-spacing).
- Server Actions are passed straight to `useActionState`, receive the locale as a hidden `locale`
  field (`parseActionLocale`), and are **never** bound with `.bind()` (CLAUDE.md "Cart").
- Forms remount with `key={state.nonce}`; every submit button uses `useFormStatus` for its pending
  state; errors sit next to fields with `aria-describedby`; focus moves to the first invalid field
  or the form alert.
- New routes: `export const dynamic = "force-dynamic"`, metadata from `buildPageMetadata` with
  `noIndex: true`, **no `loading.tsx`**, links into them show `PendingLinkIndicator`.
- Logs carry ids only (`userId`, `addressId`, `reason`); never names, phones, addresses, labels,
  emails or passwords (FR-028).
- e2e specs use `tests/e2e/helpers/users.ts` (`uniqueEmail`, `signUpAndVerify`, `logIn`,
  `randomIp`) and run in the default `chromium` project; each checks axe with
  `expectNoSeriousA11yIssues` in `/en` and `/ar`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Database changes every story relies on.

- [ ] T001 Update `prisma/schema.prisma` per data-model.md: add `phone String? @map("phone")` (comment: "Profile phone in normalized form (+ optional, 7–15 Western digits). null = none. Not a Better Auth field (research R1).") and `savedAddresses SavedAddress[]` to `User`; add model `SavedAddress` (`@@map("saved_addresses")`) with `id String @id @default(cuid())`, `userId` → `user_id` (relation to `User`, `onDelete: Cascade`), `label String?` ("Optional, single line, ≤ 40 code points"), `recipientName` ("Required, single line, ≤ 100"), `recipientPhone` ("Normalized phone"), `addressStreet` ("≤ 200"), `addressArea` ("≤ 100"), `addressCity` ("≤ 100"), `addressNotes String?` ("≤ 300, may span lines"), `isDefault Boolean @default(false)` → `is_default`, `createdAt` → `created_at` `@default(now())`, `updatedAt` → `updated_at` `@updatedAt`, and `@@index([userId, createdAt])`; add `PASSWORD_CHANGE_FAILURE` to `enum AuthThrottleKind`
- [ ] T002 Create the migration with `npx prisma migrate dev --create-only --name user_profile`, then append to the generated `prisma/migrations/<timestamp>_user_profile/migration.sql`: `CREATE UNIQUE INDEX "saved_addresses_one_default" ON "saved_addresses" ("user_id") WHERE "is_default";` (at most one default, research R3); apply with `npm run db:migrate` and confirm the client regenerates

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared schema pieces, the account page shell, access, state and logging.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T003 [P] Refactor `src/lib/checkout/checkout-schema.ts` (research R4) without changing behaviour: export the text helpers (`requiredText`, `optionalText`), the phone schema as `requiredPhoneSchema`, a new `optionalPhoneSchema` (empty after trimming → `null`; otherwise `normalizePhone` or issue `invalidPhone`), and `deliveryAddressShape` = `{ recipientName, recipientPhone, addressStreet, addressArea, addressCity, addressNotes }` with the existing limits; rebuild `checkoutDetailsSchema` as `z.object({ ...deliveryAddressShape, recipientIsBuyer, deliveryDate, giftMessage })`; run `npx vitest run tests/unit/checkout-schema.test.ts` and confirm it passes unchanged
- [ ] T004 [P] Add the login reason `account`: append it to `LOGIN_REASONS` in `src/lib/auth/login-reason.ts`, widen `LoginReason` in `src/lib/checkout/access.ts` to `"checkout" | "orders" | "account"`, add `auth.login.reasons.account` ("Please log in to see your account." / Arabic) to both message files, and confirm the login page shows the note for `?reason=account` (it maps reasons generically in `src/components/auth/login-form.tsx`; add the case there if it doesn't)
- [ ] T005 [P] Create `src/lib/account/action-state.ts` with `AccountActionState` exactly as data-model.md "Action state" (`idle` | `success` with optional `notice` | `confirm` | `error` with `formError?: "unexpected" | "limit" | "tooManyAttempts"`, `fieldErrors`, `values` for non-password fields only, `retryAfterSeconds`), `INITIAL_ACCOUNT_ACTION_STATE`, and `withAccountNonce` (adds `crypto.randomUUID()` to any non-idle state)
- [ ] T006 [P] Create `src/lib/account/log.ts`: `logAccountEvent(event, outcome, { userId?, addressId?, reason? })` writing one JSON line `{ scope: "account", event, outcome, … }` (`console.info` / `console.warn` on failure); events typed as the union in research R11 (`profile updated`, `address created`, `address updated`, `address deleted`, `default changed`, `address limit`, `password changed`, `password change refused`, `unexpected error`); reuse `describeError` from `src/lib/auth/log.ts`
- [ ] T007 [P] Create `src/components/account/account-section.tsx` (server): props `id`, `heading`, `description?`, `children`; renders `<section id aria-labelledby>` with an `h2` styled like the checkout fieldset legends (`font-display text-2xl`) and a muted description
- [ ] T008 Create `src/app/[locale]/account/page.tsx` following the CLAUDE.md page pattern: `resolveLocale(params)`, `requireCustomer(locale, "/account", "account")`, `generateMetadata` with `buildPageMetadata({ title, description, href: "/account", noIndex: true })`, `dynamic = "force-dynamic"`, an `h1`, and three empty `AccountSection`s with ids `details`, `addresses`, `password` (filled by the stories); add `account.title`, `account.description`, `account.details.heading`, `account.addresses.heading`, `account.password.heading` (+ descriptions) to both message files (depends on T004, T007)
- [ ] T009 [P] Add "My account" (`/account`) as the **first** item, before "My orders", in `src/components/layout/account-menu.tsx` (move `firstItemRef` to it) and in `AccountPanel` in `src/components/layout/header-account.tsx`, each with `PendingLinkIndicator`; add `accountMenu.account` ("My account" / Arabic) to both message files
- [ ] T010 [P] Move `TextField` and `TextAreaField` out of `src/components/checkout/checkout-details-form.tsx` into an exported `src/components/checkout/address-fields.tsx`, generalising the `name` prop to `string`; import them back into the details form (no visual or behaviour change)

**Checkpoint**: `/account` loads for a logged-in customer (empty sections), redirects guests to
login with the account note, and the account menu links to it. `npm run typecheck` passes.

---

## Phase 3: User Story 1 - Edit my name and phone number (Priority: P1) 🎯 MVP

**Goal**: Customers change their name and optional phone on `/account`; the header shows the new
name straight away; the email is shown read-only.

**Independent Test**: Logged in, in English and Arabic, change the name to an Arabic name and add a
phone with Arabic-Indic digits; see the success message, the new name in the account menu, and the
phone stored in Western digits. Submit an empty name and a too-short phone: both refused next to
the fields.

### Tests for User Story 1

- [ ] T011 [P] [US1] Write the `profileSchema` cases in `tests/unit/account-schemas.test.ts`: name trimmed, "1–100 code points after trimming, any script" (Arabic and emoji counted once), empty → `nameRequired`, 101 → `nameTooLong`; phone empty → `null`, Arabic-Indic digits with spaces/dashes → Western digits, `+` kept, fewer than 7 or more than 15 digits → `invalidPhone`
- [ ] T012 [P] [US1] Write `tests/e2e/account-profile.spec.ts`: menu → "My account" in `/en` and `/ar`; three sections; email shown and not an input; save an Arabic name and `٠٥٠ ١٢٣ ٤٥٦٧` → success status, account menu label shows the new name without reload, `users.phone` = `0501234567` (via `sql`); clear the phone → `null`; empty name + phone `12` → both errors, focus on name, values kept; logged out `/en/account` → login with the account note, then back on `/en/account`; the page's `<meta name="robots">` contains `noindex` (FR-003); axe in both locales (US1-1–US1-6)

### Implementation for User Story 1

- [ ] T013 [P] [US1] Create `src/lib/account/profile-schema.ts`: `profileSchema = z.object({ name: nameSchema, phone: optionalPhoneSchema })` (002's `nameSchema` from `src/lib/auth/schemas.ts`, `optionalPhoneSchema` from T003), plus `toProfileFieldErrors` returning `{ name?: "nameRequired" | "nameTooLong"; phone?: "invalidPhone" }`
- [ ] T014 [P] [US1] Create `src/lib/account/profile-store.ts` (`import "server-only"`): `readProfile(userId)` → `{ name, email, phone }` and `updateProfile(userId, { name, phone })` as one `prisma.user.update` (research R1; never touches `email`)
- [ ] T015 [US1] Create `src/app/[locale]/account/actions.ts` (`"use server"`) with a shared `requireAccountSession(locale, returnPath)` helper (no session → `redirect` to `loginHref(locale, returnPath, "account")`) and `updateProfileAction(previous, formData)`: locale → session → `profileSchema.safeParse` → on errors return `error` with `fieldErrors` and `values: { name, phone }` → `updateProfile` → log `profile updated` → return `withAccountNonce({ status: "success" })`; unexpected errors log and return `formError: "unexpected"` with values (depends on T005, T006, T013, T014)
- [ ] T016 [US1] Create `src/components/account/profile-form.tsx` (client) per contracts/ui-account.md "ProfileForm": name input (`autoComplete="name"`, `dir="auto"`), the email as read-only text with `dir="ltr"` and `account.details.emailHint` ("Your email can't be changed."), phone (`type="tel"`, `inputMode="tel"`, `autoComplete="tel"`, `dir="ltr"`, optional, hint), submit with pending label; on `success` show a `role="status"` message and call `useSession().refetch()` (research R2); errors from `auth.errors.name*` and `checkout.errors.invalidPhone`; reuse `TextField` from `address-fields.tsx` where it fits (depends on T010, T015)
- [ ] T017 [US1] Render `ProfileForm` in the `#details` section of `src/app/[locale]/account/page.tsx` with defaults from `readProfile(session.user.id)`; add `account.details.{description, name, email, emailHint, phone, phoneHint, submit, submitting, saved}` and `account.errors.unexpected` to both message files (depends on T008, T016)

**Checkpoint**: US1 works end to end; T011 and T012 pass.

---

## Phase 4: User Story 2 - Manage saved addresses (Priority: P1)

**Goal**: Customers add, edit, delete (with confirmation) and set a default among up to 10 saved
addresses, each with a recipient, an address and an optional label.

**Independent Test**: Add three addresses (one in Arabic), set the second as default, edit the
third, delete the default; after each step the list shows the right order with exactly one default.

### Tests for User Story 2

- [ ] T018 [P] [US2] Write `tests/unit/address-rules.test.ts` for `SAVED_ADDRESS_LIMIT` (10), `canAddAddress` (9 → true, 10 → false), `isDefaultForNew` (0 → true, otherwise false), `sortSavedAddresses` ("default first, then `createdAt` desc, then `id` desc"), `nextDefaultAfterDelete` (`[]` → `null`; newest by `createdAt`, ties by `id`)
- [ ] T019 [P] [US2] Add `savedAddressSchema` and `addressIdSchema` cases to `tests/unit/account-schemas.test.ts`: every 007 field rule still applies (required, `singleLine`, lengths 100/200/100/100/300, phone); `label` optional, "single line, ≤ 40 code points" (41 → `tooLong`, a line break → `singleLine`, blank → `null`); `addressIdSchema` rejects empty, over 64 characters and non-cuid strings
- [ ] T020 [P] [US2] Create `tests/e2e/helpers/account.ts`: `addAddressViaUi(page, overrides)`, `insertAddresses(email, count)` (SQL, for the limit), `listAddresses(email)` (rows with `isDefault`), `readPhone(email)`
- [ ] T021 [US2] Write `tests/e2e/account-addresses.spec.ts`: empty state; first address becomes default; list order; set default; edit; delete asks first, "Keep" cancels, confirming deletes the default and the notice names the newest remaining one as the new default; exactly one default after each step (SQL); 10 addresses → "Add address" replaced by the limit text and `/en/account/addresses/new` shows the limit; invalid fields show checkout's messages with values kept; a second account opening the first account's `/en/account/addresses/{id}` gets the 404 page and posting its id redirects to `/account` with the "no longer exists" notice; the add and edit pages have `noindex` robots meta (FR-003); axe on `/account` (with addresses and during a delete confirmation) and the add form in both locales (US2-1–US2-9, SC-003, SC-004) (depends on T020)

### Implementation for User Story 2

- [ ] T022 [P] [US2] Create `src/lib/account/address-rules.ts` (pure) with `SAVED_ADDRESS_LIMIT = 10`, `canAddAddress`, `isDefaultForNew`, `sortSavedAddresses`, `nextDefaultAfterDelete` exactly as data-model.md "Pure rules"
- [ ] T023 [P] [US2] Create `src/lib/account/address-schema.ts`: `ADDRESS_LABEL_MAX = 40`, `savedAddressSchema = z.object({ label: <optional single-line text ≤ 40, blank → null>, ...deliveryAddressShape })`, `addressIdSchema` (cuid shape, ≤ 64 chars), and `toAddressFieldErrors` (field → `CheckoutErrorKey`)
- [ ] T024 [P] [US2] Create `src/lib/account/notices.ts`: `ACCOUNT_NOTICES = ["addressAdded", "addressUpdated", "addressDeleted", "addressDeletedNewDefault", "missing"]` and `parseAccountNotice(value)` returning one of them or `undefined` (anything else ignored)
- [ ] T025 [US2] Create `src/lib/account/address-store.ts` (`import "server-only"`) with `listSavedAddresses`, `readSavedAddress(userId, id)`, `createSavedAddress`, `updateSavedAddress`, `setDefaultAddress`, `deleteSavedAddress` exactly as data-model.md "Store operations": every write is one `prisma.$transaction` starting with the parameterized `SELECT id FROM users WHERE id = $1 FOR UPDATE`; every query is scoped `where: { id, userId }`; `createSavedAddress` returns `{ ok: false, error: "limit" }` when `!canAddAddress(count)` and sets `isDefault: isDefaultForNew(count)`; `setDefaultAddress` clears the old default before setting the new one; `deleteSavedAddress` promotes `nextDefaultAfterDelete(remaining)` when the deleted one was default and returns `newDefault` (depends on T022)
- [ ] T026 [US2] Add `createAddressAction`, `updateAddressAction`, `setDefaultAddressAction` and `deleteAddressAction` to `src/app/[locale]/account/actions.ts` per contracts/routes.md "Server Actions": validate with `savedAddressSchema` / `addressIdSchema`; an invalid id or a store result `missing` (deleted elsewhere, or another customer's) redirects to `/account?notice=missing#addresses` so the list is refreshed (spec Edge Cases "Two tabs"); return `values` on field errors, log ids only (`address created/updated/deleted`, `default changed`, `address limit`); redirects: `/account?notice=addressAdded#addresses`, `?notice=addressUpdated#addresses`, `/account#addresses`, and for delete `intent=review` → `{ status: "confirm" }`, `intent=confirm` → `?notice=addressDeleted#addresses` or `?notice=addressDeletedNewDefault#addresses` (depends on T023, T025)
- [ ] T027 [P] [US2] Create `src/components/account/saved-address-form.tsx` (client) for add and edit modes: hidden `locale` (and `addressId` in edit mode), fields `label` (hint `account.addressForm.labelHint`), recipient name, phone (`dir="ltr"`), street, area, city, notes, using `TextField`/`TextAreaField` from `address-fields.tsx` with `dir="auto"` for text, `checkout.recipient.*`/`checkout.address.*` labels and `checkout.errors.*` messages (`tooLong` with the field's max); a form alert for `limit` (`missing` arrives as a redirect, T026); submit "Save address" and a "Cancel" link to `/account#addresses` (depends on T010, T026)
- [ ] T028 [P] [US2] Create `src/components/account/set-default-form.tsx` and `src/components/account/delete-address-form.tsx` (client): set-default is one button whose accessible name is `account.addresses.setDefaultLabel` with the address's label or recipient name; delete is two-step per contracts/ui-account.md "DeleteAddressForm" (`intent=review` → confirm question naming the address with "Delete" `intent=confirm` and "Keep", focus moves to the question) (depends on T026)
- [ ] T029 [US2] Create `src/components/account/saved-address-card.tsx`, `saved-address-list.tsx`, `address-limit-notice.tsx` and `account-notice.tsx` (server) per contracts/ui-account.md: card heading = label or recipient name, "Default" badge, recipient, phone (`dir="ltr"`), street, area, city, notes (`dir="auto"`, line breaks kept), "Edit" link (`editLabel`) with `PendingLinkIndicator`, `SetDefaultForm` (not on the default) and `DeleteAddressForm`; list = empty state or `<ul>` in `sortSavedAddresses` order; limit notice with `{max}`; notice as `role="status"` (depends on T028)
- [ ] T030 [US2] Create `src/app/[locale]/account/addresses/new/page.tsx` and `src/app/[locale]/account/addresses/[addressId]/page.tsx` (page pattern, `requireCustomer(locale, <this path>, "account")`, `noIndex`, `dynamic`): new shows `SavedAddressForm` or `AddressLimitNotice` at 10; edit parses the id with `addressIdSchema` and calls `readSavedAddress(userId, id)`, `notFound()` when either fails; both have a "Back to my account" link (depends on T025, T027, T029)
- [ ] T031 [US2] Fill the `#addresses` section of `src/app/[locale]/account/page.tsx`: read `searchParams.notice` with `parseAccountNotice` (for `addressDeletedNewDefault`, name the first address in the list, which is the new default), render `AccountNotice`, `SavedAddressList` from `listSavedAddresses`, and the "Add address" link or `AddressLimitNotice`; add the remaining `account.addresses.*` keys (T008 added the heading and description) and every `account.addressForm.*` and `account.notices.*` key from contracts/ui-account.md to both message files (depends on T024, T029, T030)

**Checkpoint**: US1 and US2 work independently; T018–T021 pass.

---

## Phase 5: User Story 3 - Use a saved address at checkout (Priority: P1)

**Goal**: Checkout shows saved addresses as choices (default pre-selected), fills the form from
them, keeps edits to this order only, and can save a new address.

**Independent Test**: With two saved addresses, checkout shows the default selected and filled;
switch to the other and place the order; check out again with "A new address" and "Save to my
addresses" ticked: the address is saved and the order has the typed details.

**Depends on**: US2's `address-store.ts` (T025) and US1's `profile-store.ts` (T014).

### Tests for User Story 3

- [ ] T032 [P] [US3] Add `matchSavedAddress` and `addressFormValues` cases to `tests/unit/address-rules.test.ts` (equal after normalization → that address, label ignored, one field different → `null`, notes `null` vs empty string equal) and `checkoutAddressParam` cases to `tests/unit/checkout-schema.test.ts` (`new`, a cuid, anything else → `undefined`)
- [ ] T033 [P] [US3] Write `tests/e2e/checkout-saved-address.spec.ts` using `customerWithCart` and `tests/e2e/helpers/account.ts`: default pre-selected and fields filled; switching radios changes recipient/address fields but keeps date and gift message; editing a filled field changes the order only (saved row unchanged, SQL); after placing an order from a saved address, editing and then deleting that address leaves the order page and the `orders` row with the original recipient and address (SC-006, FR-014); "A new address" + "Save to my addresses" → review notice "saved" and a new row, default if it was the first; at 10 addresses → notice "not saved", checkout continues; "Edit details" from the summary keeps the entered details; "I'm the recipient" fills name and profile phone; a customer with no addresses sees no picker; `/en/checkout?address=<other customer's id>` is ignored; axe on `/checkout` with the picker in both locales (US3-1–US3-9)

### Implementation for User Story 3

- [ ] T034 [P] [US3] Add `matchSavedAddress(values, list)` and `addressFormValues(address)` to `src/lib/account/address-rules.ts` (data-model.md "Pure rules"; compare the six recipient/address fields after the same normalization as `deliveryAddressShape`, ignoring `label`)
- [ ] T035 [P] [US3] Add `checkoutAddressParam` (an address id via `addressIdSchema`, or `"new"`, else `undefined`) and `CHECKOUT_ADDRESS_NOTICES = ["saved", "notSaved", "saveFailed"]` with a parser to `src/lib/checkout/checkout-schema.ts`
- [ ] T036 [P] [US3] Create `src/components/checkout/saved-address-picker.tsx` (client) per contracts/ui-account.md "SavedAddressPicker": `<form method="get">` to the current locale's `/checkout`, `<fieldset>` + legend `checkout.savedAddresses.legend`, native radios `name="address"` (one per address with label/recipient/short address and a "Default" badge, plus `new`), styled `size-5 accent-primary`; the "Use this address" submit is shown until hydrated (`use-hydrated` pattern from `src/components/admin/use-hydrated.ts`); with JavaScript `onChange` writes the chosen address's values into the inputs with ids from `checkoutFieldId` (or clears recipient/address inputs for `new`), sets the hidden `addressSource` input, and shows/hides the "Save to my addresses" row; it never touches the date or gift message (research R6)
- [ ] T037 [US3] Update `src/components/checkout/checkout-details-form.tsx`: props `accountPhone: string | null` and `addressSource: "saved" | "new"`; hidden `<input name="addressSource">` with a stable id the picker updates; a native "Save to my addresses" checkbox (`name="saveAddress"`, **unticked**, wrapped in an element the picker can hide) rendered only when `addressSource === "new"`; ticking "I'm the recipient" also fills an empty phone input with `accountPhone` (research R7)
- [ ] T038 [US3] Update `src/app/[locale]/checkout/page.tsx`: read `searchParams.address` with `checkoutAddressParam`; load `listSavedAddresses(userId)` and `readProfile(userId).phone`; build the initial values with the precedence of research R6 (explicit `?address=<own id>` + draft date/gift → `?address=new` + draft date/gift → draft → default address → empty; a foreign or unknown id is ignored); derive the selected radio (explicit choice, else `matchSavedAddress`, else `new`) and `addressSource`; render `SavedAddressPicker` above the form when the customer has ≥ 1 address (depends on T034–T037)
- [ ] T039 [US3] Update `saveCheckoutDetailsAction` in `src/app/[locale]/checkout/actions.ts`: when "I'm the recipient" is ticked and the phone is empty, fill it from `readProfile(userId).phone` (as for the name); after `saveDraft` succeeds, only when `formData.get("addressSource") === "new"` and `saveAddress === "on"`, call `createSavedAddress(userId, <recipient/address fields>)`: `ok` → redirect `/checkout/review?address=saved`, `limit` → `?address=notSaved` (log `address limit`), a thrown error → log and `?address=saveFailed`; any other `addressSource` value never saves (depends on T025, T035)
- [ ] T040 [US3] Create `src/components/checkout/checkout-address-notice.tsx` (server) and render it above the summary in `src/app/[locale]/checkout/review/page.tsx` from `searchParams.address`: `saved` (status), `notSaved` (with `{max}` and a link to `/account#addresses`), `saveFailed`; add `checkout.savedAddresses.{legend, newAddress, useThis, default}`, `checkout.saveAddress` and `checkout.addressNotice.{saved, notSaved, saveFailed, manageLink}` to both message files (depends on T035)

**Checkpoint**: US1–US3 work; T032 and T033 pass; the existing checkout e2e specs still pass.

---

## Phase 6: User Story 4 - Change my password (Priority: P2)

**Goal**: Customers change their password with the current one; this browser stays logged in,
every other session ends, wrong attempts are limited, and a "password changed" email is sent.

**Independent Test**: Logged in on two browsers, change the password on one: it stays logged in,
the other is logged out, the old password fails, the new one works, and the email arrives with the
time. A wrong current password is refused; the 6th wrong attempt in 15 minutes is blocked.

### Tests for User Story 4

- [ ] T041 [P] [US4] Add `decidePasswordChange` cases to `tests/unit/throttle.test.ts`: 4 failures → allowed; 5 within 15 minutes → refused with `retryAfterSeconds` counted from the newest failure + 15 minutes; allowed again once that has passed
- [ ] T042 [P] [US4] Add `passwordChangeSchema` cases to `tests/unit/account-schemas.test.ts`: current empty → `passwordRequired`, over 128 → `passwordTooLong`, never trimmed; new under 8 → `passwordTooShort`, over 128 → `passwordTooLong`; new equal to current → `passwordUnchanged` on `newPassword`
- [ ] T043 [P] [US4] Extend `tests/unit/email-templates.test.ts`: `buildPasswordChangedEmail` with `changedAt` and `timeZone` includes the formatted time (in the given zone, with its name) in the text and HTML in `en` and `ar`, and still links only to the forgot-password URL
- [ ] T044 [P] [US4] Write `tests/e2e/account-password.spec.ts` (server must use `EMAIL_TRANSPORT=file`): two browser contexts logged in as the same account; change in the first → success status, first still logged in after reload, second shows the logged-out header on its next navigation, `countSessions(email)` = 1; old password fails at login, new works; outbox has a "password changed" email in the page's language with the time line and the forgot-password link and no password; an account signed up in `/ar` that changes its password from `/en` gets the email in English (FR-023); an admin account (`tests/e2e/helpers/admin.ts`) that changes its password stays in the admin panel on this browser and is logged out in the other; wrong current password → field error and both fields empty; new = current → `passwordUnchanged`; 5 wrong attempts then a 6th → "try again in" message, and login still works; axe on the `#password` section in both locales (US4-1–US4-7, SC-005)

### Implementation for User Story 4

- [ ] T045 [P] [US4] Add `PASSWORD_CHANGE_LIMIT = 5`, `PASSWORD_CHANGE_WINDOW_MS = 15 * MINUTE_MS` and `decidePasswordChange({ failures, now })` to `src/lib/auth/throttle.ts` (reuse `remainingBlockMs` with `LOGIN_BLOCK_MS`); add `checkPasswordChange(email)` (counts `PASSWORD_CHANGE_FAILURE` rows for `emailKey(email)` in the window) and `recordPasswordChangeFailure(email)` (creates the row, then `deleteExpiredEvents()`) to `src/lib/auth/throttle-store.ts` (research R9)
- [ ] T046 [P] [US4] Create `src/lib/account/password-schema.ts`: `passwordChangeSchema = z.object({ currentPassword: loginPasswordSchema, newPassword: newPasswordSchema }).superRefine(...)` issuing `passwordUnchanged` on `newPassword` when the two are equal; `toPasswordFieldErrors` → `{ currentPassword?, newPassword? }` keys
- [ ] T047 [P] [US4] Update `src/lib/email/templates/password-changed.ts` to take `changedAt: Date` and `timeZone: string` and add the line `emails.passwordChanged.when` ("This happened on {time}." / Arabic) formatted with next-intl `createFormatter({ locale, timeZone })` (year, long month, day, hour, minute, `timeZoneName: "short"`); pass `changedAt: new Date()` and `timeZone: env.STORE_TIME_ZONE` from `onPasswordReset` in `src/lib/auth/auth.ts`; add the key to both message files (research R10)
- [ ] T048 [US4] Add `changePasswordAction` to `src/app/[locale]/account/actions.ts` in the order of contracts/routes.md: session → `passwordChangeSchema` → `checkPasswordChange(session.user.email)` (refused → `formError: "tooManyAttempts"`, `retryAfterSeconds`, log `password change refused` reason `throttled`) → `runWithEmailLocale(locale, () => auth.api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true }, headers: await headers() }))` → on `getAuthErrorCode(error) === "INVALID_PASSWORD"` call `recordPasswordChangeFailure`, log reason `wrongPassword`, return `fieldErrors.currentPassword = "currentPasswordWrong"` → on success send `buildPasswordChangedEmail({ locale, name, forgotPasswordUrl: buildEmailLink(env.BETTER_AUTH_URL, locale, "/forgot-password"), changedAt: new Date(), timeZone: env.STORE_TIME_ZONE })` with the action's page `locale` passed directly, **not** `getEmailLocale` (the email is sent after `runWithEmailLocale` has returned, where `getEmailLocale` would fall back to the sign-up language; FR-023), via `sendEmail` (type `passwordChanged`; a send failure is logged and does not fail the action), log `password changed`, return `success`; never put either password in `values` or logs (research R8, FR-024) (depends on T045, T046, T047)
- [ ] T049 [US4] Create `src/components/account/change-password-form.tsx` (client) per contracts/ui-account.md "ChangePasswordForm": two `PasswordField`s (`autoComplete="current-password"` / `"new-password"`, `maxLength` 128), the 002 rules hint, a "Forgot your password?" link to `/forgot-password`, submit with pending label; `tooManyAttempts` shows the minutes via `retryAfterMinutes`; success shows a `role="status"` message that other devices were logged out and calls `useSession().refetch()` (depends on T048)
- [ ] T050 [US4] Render `ChangePasswordForm` in the `#password` section of `src/app/[locale]/account/page.tsx`; add `account.password.{description, current, new, rules, forgotLink, submit, submitting, changed}` and `account.errors.{passwordUnchanged, currentPasswordWrong, tooManyAttempts}` to both message files (depends on T049)

**Checkpoint**: All four stories work independently; T041–T044 pass.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: No-JavaScript coverage, documentation and the full check.

- [ ] T051 [P] Write `tests/e2e/account-no-js.spec.ts` with `javaScriptEnabled: false`: save details; add, edit, set default and delete (incl. the confirmation step) an address; pick a saved address at checkout with "Use this address" and continue; save a new address from checkout; change the password; each ends on the expected page and data (FR-027, quickstart #16)
- [ ] T052 [P] Update `CLAUDE.md`: add "User profile" (`specs/009-user-profile/`) to the Project Overview list; add an "Account" architecture entry (routes `/account`, `/account/addresses/new`, `/account/addresses/{id}`; `users.phone` outside Better Auth; `saved_addresses` with the partial unique index and the locked-transaction rules; checkout picker and `?address=`; `changePassword` with `revokeOtherSessions` and its session restart; `PASSWORD_CHANGE_FAILURE` throttle; ids-only `src/lib/account/log.ts`); add `src/lib/account/` and `src/components/account/` to the folder list
- [ ] T053 Run `npx vitest run tests/unit/messages-parity.test.ts tests/unit/no-physical-direction-classes.test.ts tests/unit/content-rules.test.ts` and fix any missing Arabic keys, physical direction classes or flagged text
- [ ] T054 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; all must pass (CLAUDE.md "Do"); then stop any server left on port 3000
- [ ] T055 Walk through `specs/009-user-profile/quickstart.md` scenarios 1–17 in both locales and check the server log for scenario 17 (ids only)

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none. T002 depends on T001.
- **Foundational (Phase 2)**: depends on Setup; blocks every story. T008 depends on T004 and T007.
- **US1 (Phase 3)** and **US2 (Phase 4)**: depend only on Foundational; independent of each other.
- **US3 (Phase 5)**: depends on Foundational, T025 (US2 store) and T014 (US1 store).
- **US4 (Phase 6)**: depends only on Foundational.
- **Polish (Phase 7)**: after the stories it covers; T051 needs US1–US4.

### Shared files (do these in sequence)

- `src/app/[locale]/account/actions.ts`: T015 → T026 → T048
- `src/app/[locale]/account/page.tsx`: T008 → T017 → T031 → T050
- `messages/en.json` / `messages/ar.json`: edited by many tasks; never edit them in two parallel tasks
- `src/lib/account/address-rules.ts`: T022 → T034
- `src/lib/checkout/checkout-schema.ts`: T003 → T035
- `tests/unit/account-schemas.test.ts`: T011 → T019 → T042
- `tests/unit/address-rules.test.ts`: T018 → T032

### Within each story

Tests are written first and fail; pure modules → stores → actions → components → page wiring.

## Parallel Examples

```text
# Phase 2, after T001–T002:
T003 checkout-schema refactor | T004 login reason | T005 action state | T006 log
T007 account section          | T009 account menu | T010 address-fields move

# US1:
T011 unit tests | T012 e2e spec | T013 profile-schema | T014 profile-store

# US2 (after T020):
T018 address-rules tests | T019 schema tests | T022 address-rules | T023 address-schema | T024 notices
# then, after T026:
T027 saved-address-form | T028 set-default + delete forms

# US3:
T032 unit tests | T033 e2e spec | T034 match rules | T035 address param | T036 picker

# US4:
T041 throttle tests | T042 schema tests | T043 email test | T044 e2e spec
T045 throttle | T046 password-schema | T047 email template
```

US1, US2 and US4 can be built in parallel by different people once Phase 2 is done; US3 starts
when T014 and T025 exist.

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1 (Setup) and Phase 2 (Foundational).
2. Phase 3 (US1): the account page with editable name and phone.
3. Stop and validate with T011, T012 and quickstart #1–#4.

### Incremental delivery

1. Setup + Foundational → the account page shell and menu link.
2. US1 → profile editing (MVP).
3. US2 → address book on the account page.
4. US3 → saved addresses at checkout: the main time saving for customers.
5. US4 → change password.
6. Polish → no-JS spec, CLAUDE.md, full test run.

Commit after each task or logical group with Conventional Commits (`feat:`, `test:`, `docs:`).

## Notes

- [P] tasks touch different files and depend on no unfinished task.
- Verify each story's tests fail before implementing it.
- Keep `checkout-schema.test.ts` and the existing checkout e2e specs green throughout; US3 changes
  shared checkout files.
