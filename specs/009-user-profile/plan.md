# Implementation Plan: User Profile, Saved Addresses and Change Password

**Branch**: `009-user-profile` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/009-user-profile/spec.md`

## Summary

Logged-in customers get a bilingual "My account" page (`/{locale}/account`) with three sections:
- personal details: edit name and an optional phone; the email is shown read-only;
- saved addresses: up to 10, each with recipient and address and an optional label; add, edit,
  delete (with confirmation), and exactly one default;
- change password: current + new password, other sessions logged out, a "password changed" email.

At checkout, saved addresses appear as choices above the details form, the default pre-selected,
and a new address can be saved with "Save to my addresses".

Technical approach:
- **Profile** (R1, R2): a nullable `users.phone`; name and phone written in one Prisma update; the
  header picks up the new name through `useSession().refetch()`.
- **Saved addresses** (R3, R4): a `saved_addresses` table; a partial unique index allows at most
  one default; every write runs in one transaction that locks the user row, so the 10-address limit
  and "one default" are exact. Field rules are 007's, extracted into a shared `deliveryAddressShape`.
- **Pages and forms** (R5): `/account`, `/account/addresses/new`, `/account/addresses/{id}`; all
  forms are Server Actions passed straight to `useActionState`, so they work without JavaScript;
  delete is two-step like the admin panel.
- **Checkout** (R6, R7): a separate GET picker form (instant fill with JavaScript, "Use this
  address" reload without); fixed precedence for the initial values; saving a new address is
  best-effort and never blocks checkout; "I'm the recipient" also fills the profile phone.
- **Password** (R8–R10): `auth.api.changePassword` with `revokeOtherSessions: true` (atomic in
  Better Auth 1.7.23: verify, re-hash, delete all sessions, create a new one); wrong current
  passwords limited to 5 per 15 minutes through the existing throttle table; the existing
  "password changed" email gains the time.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: all existing. Next.js 16.4.6 (App Router, Server Actions), React 19.3.0
(`useActionState`, `useFormStatus`), next-intl 4 (`createFormatter` for the email time), Prisma
7.10, Better Auth 1.7.23 (`auth.api.changePassword`, server-side only), Zod 4, Tailwind CSS 4.3.3,
shadcn/ui on `radix-ui`, lucide-react. **No new runtime dependency.**

**Storage**: PostgreSQL 17 through Prisma. One migration, `user_profile`
([data-model.md](./data-model.md)): `users.phone`, the `saved_addresses` table with its index and
partial unique index, and the `PASSWORD_CHANGE_FAILURE` value of `AuthThrottleKind`.

**Testing**:
- Vitest: new `address-rules`, `account-schemas`; extended `throttle`, `checkout-schema`,
  `email-templates`.
- Playwright: `account-profile`, `account-addresses`, `account-password`,
  `checkout-saved-address`, `account-no-js`, with axe in both locales. All in the default project
  (no catalog changes).

**Target Platform**: Modern evergreen browsers (e2e on Chromium), phones from 360 px up, a Node
server on Vercel.

**Project Type**: Web application (one Next.js app).

**Performance Goals**: from "Checkout" to the summary in under 1 minute with a default address
(SC-001), meaning one page load and one submit; account saves under 1 minute on a phone (SC-002).
Each action is one short transaction; no extra queries on static pages.

**Constraints**:
- Every action works without JavaScript (FR-027); no `.bind()` on Server Actions.
- No `loading.tsx` in the new routes; links into them use `PendingLinkIndicator`.
- The Better Auth HTTP allowlist is unchanged.
- Logs carry ids only (FR-028); passwords are never echoed (FR-024).
- Arabic is right to left with no letter-spacing; data text uses `dir="auto"`, phones `dir="ltr"`.

**Scale/Scope**:
- At most 10 addresses per customer; lists need no paging.
- New pages: 3. Changed pages: checkout, checkout review, login (reason note).
- 6 new Server Actions, 1 changed (`saveCheckoutDetailsAction`).
- About 11 new components and about 9 new modules in `src/lib/account/`, plus changes in
  `checkout-schema.ts`, `throttle(.ts|-store.ts)`, `login-reason.ts`, the password-changed email and
  the account menus.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | All new text under `account.*`, `checkout.savedAddresses/saveAddress/addressNotice`, `accountMenu.account`, `auth.login.reasons.account`, `emails.passwordChanged.when`, in both files (contracts/ui-account.md). Field labels and errors reuse existing keys. Customer-typed names, labels and addresses are kept as typed and shown with `dir="auto"`; phones `dir="ltr"`. The email time uses a locale-aware formatter. Pages are reviewed and axe-checked in both locales. | ✅ |
| II. Type safety & validation | No `any`. Every action validates with Zod (`profileSchema`, `savedAddressSchema`, `passwordChangeSchema`, `addressIdSchema`, query params). Address rules are shared with checkout (R4). User ids come only from the session; address ids are always scoped by `userId`. No money is involved. | ✅ |
| III. Mobile-first UX | Phone layout first: address add/edit on their own pages, cards in the list. Pending states on every submit and on links into the new routes. Field-level translated errors, focus to the first one, typed values kept (except passwords). Empty, limit, missing, throttled and "not saved" outcomes have actionable messages. Native, keyboard-usable controls with translated, distinguishable accessible names. | ✅ |
| IV. Tested commerce logic | Address order, default rules, limit and the checkout match are pure functions with unit tests; so are the input schemas and the password-change throttle (FR-029). Checkout keeps its existing tests, and the schema refactor is covered by `checkout-schema.test.ts`. Ownership, one default under concurrent writes, and session ending are covered end to end. | ✅ |
| V. Built only when needed | No email change, account deletion, social login, 2FA, address validation, maps or country field. Orders keep copies, with no link to saved addresses. One table and one column; nothing speculative. | ✅ |
| VI. Secure by default | No new secrets. Authorization on the server in every page and action. Password checking, hashing and session swapping are done by Better Auth (`changePassword`, R8), never by our code; the HTTP surface stays an allowlist. Wrong current passwords are rate-limited with keyed hashes (R9). Other sessions end on change and the owner is emailed. Prisma only; the one raw query (row lock) is parameterized. Logs carry ids only. | ✅ |
| VII. Garden design & content | New UI uses shadcn/ui pieces and theme tokens; no new imagery. Radios and checkboxes are native, styled with tokens (see Complexity Tracking, same as 007/008). No religious-occasion text. | ✅ |
| VIII. Single currency & integer prices | Not touched: no amounts are created or shown by the new pages; checkout's prices are unchanged. | ✅ |
| Tech stack | Existing stack only; the schema change is a committed migration; env-only configuration (`STORE_TIME_ZONE` already exists). | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations. Points to carry into tasks and review:
- **Session swap (R8)**: Better Auth deletes **all** sessions and creates a new one for the current
  browser. The 30-day session and an admin's 12-hour panel window restart from the change; carts,
  drafts and orders are per user, so nothing is lost on other devices.
- **Spec wording (R10)**: FR-023 and US4-6 now say the email uses the language of the page the
  change was made from (as every 002 email, `getEmailLocale`), instead of "the account's language".
- **Shared email (R10)**: the reset flow's "password changed" email gains the same time line.
- **Checkout refactor (R4)**: `checkoutDetailsSchema` is rebuilt from `deliveryAddressShape` with
  no change in behaviour; `checkout-schema.test.ts` must still pass unchanged.
- **CLAUDE.md**: add the feature to the overview and an "Account" architecture entry; mention
  `?address=` in the checkout entry.

## Project Structure

### Documentation (this feature)

```text
specs/009-user-profile/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R12
├── data-model.md        # Phase 1: schema, invariants, schemas, pure rules, store, action state
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes.md        # Access matrix, pages, actions, Better Auth surface, logging
│   └── ui-account.md    # Components, message keys, accessibility checks
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                              # + User.phone, User.savedAddresses, SavedAddress,
│                                              #   AuthThrottleKind.PASSWORD_CHANGE_FAILURE
└── migrations/<timestamp>_user_profile/       # new, + partial unique index (one default)

src/
├── app/[locale]/
│   ├── account/
│   │   ├── page.tsx                           # new: details, addresses, password
│   │   ├── actions.ts                         # new: 6 Server Actions
│   │   └── addresses/
│   │       ├── new/page.tsx                   # new
│   │       └── [addressId]/page.tsx           # new
│   ├── checkout/{page.tsx, actions.ts}        # + picker, ?address=, saveAddress, profile phone
│   ├── checkout/review/page.tsx               # + address notice
│   └── (auth)/login/page.tsx                  # + "account" reason note (via LOGIN_REASONS)
├── components/
│   ├── account/                               # new: account-section, profile-form, saved-address-list,
│   │                                          #      saved-address-card, set-default-form,
│   │                                          #      delete-address-form, saved-address-form,
│   │                                          #      address-limit-notice, account-notice,
│   │                                          #      change-password-form
│   ├── checkout/
│   │   ├── address-fields.tsx                 # new: TextField/TextAreaField moved out of the details form
│   │   ├── saved-address-picker.tsx           # new
│   │   ├── checkout-address-notice.tsx        # new
│   │   └── checkout-details-form.tsx          # + addressSource, saveAddress, accountPhone
│   └── layout/{account-menu,header-account}.tsx # + "My account" item
├── lib/
│   ├── account/                               # new
│   │   ├── address-rules.ts                   # pure: limit, order, defaults, match
│   │   ├── address-schema.ts                  # pure: savedAddressSchema, addressIdSchema
│   │   ├── profile-schema.ts                  # pure: profileSchema
│   │   ├── password-schema.ts                 # pure: passwordChangeSchema
│   │   ├── notices.ts                         # pure: ?notice= parsing
│   │   ├── address-store.ts                   # server-only: locked transactions
│   │   ├── profile-store.ts                   # server-only
│   │   ├── action-state.ts                    # AccountActionState
│   │   └── log.ts                             # ids-only logging
│   ├── auth/
│   │   ├── login-reason.ts                    # + "account"
│   │   ├── throttle.ts                        # + decidePasswordChange
│   │   ├── throttle-store.ts                  # + checkPasswordChange, recordPasswordChangeFailure
│   │   └── auth.ts                            # onPasswordReset passes changedAt/timeZone
│   ├── checkout/checkout-schema.ts            # + deliveryAddressShape, optional phone, checkoutAddressParam
│   └── email/templates/password-changed.ts    # + changedAt, timeZone, "when" line
messages/en.json, messages/ar.json             # keys in contracts/ui-account.md
CLAUDE.md                                      # + overview item and "Account" architecture entry

tests/
├── unit/{address-rules,account-schemas}.test.ts
│        (+ throttle, checkout-schema, email-templates updated)
└── e2e/
    ├── account-profile.spec.ts
    ├── account-addresses.spec.ts
    ├── account-password.spec.ts
    ├── checkout-saved-address.spec.ts
    ├── account-no-js.spec.ts
    └── helpers/account.ts                     # add addresses via the UI or SQL, read users.phone
```

**Structure Decision**: the existing single Next.js app. Account logic gets its own
`src/lib/account/` and `src/components/account/` folders beside `cart/`, `checkout/` and `admin/`.
Routes follow the page pattern in CLAUDE.md under `src/app/[locale]/account/`. Checkout changes stay
inside the existing checkout files plus three new components.

## Complexity Tracking

| Deviation | Why it's needed | Simpler alternative rejected because |
|-----------|-----------------|--------------------------------------|
| Native radios (saved address picker) and checkboxes ("Save to my addresses") styled with theme tokens instead of shadcn/ui's Radix `RadioGroup`/`Checkbox` (Principle VII "UI components MUST use shadcn/ui") | Every action must work without JavaScript (FR-027). Radix renders these controls as buttons that only work after hydration. Checkout (007) and the admin panel (008 R16) already do this. | Radix controls with hidden-input fallbacks would need two implementations and still fail before hydration. |
