# Data Model: User Profile, Saved Addresses and Change Password

**Feature**: `009-user-profile` | **Date**: 2026-11-20 | **Research**: [research.md](./research.md)

One Prisma migration, `user_profile`. Names follow the constitution: PascalCase models, camelCase
fields, snake_case tables and columns through `@@map`/`@map`.

## Schema changes

### `User` (existing, `users`)

| Field | Type | Notes |
|-------|------|-------|
| `phone` | `String?` → `phone` | **New.** Profile phone in normalized form (`+` optional, 7–15 Western digits, 007 `normalizePhone`). `null` = none. Not a Better Auth field (R1). |
| `savedAddresses` | relation | **New.** `SavedAddress[]`. |

`name` keeps its 002 rule (1–100 code points after trimming, any script) and is now editable.
`email` is unchanged and never written by this feature.

### `SavedAddress` (new, `saved_addresses`)

| Field | Column | Type | Rule |
|-------|--------|------|------|
| `id` | `id` | `String @id @default(cuid())` | Appears in URLs; never trusted without the `userId` scope. |
| `userId` | `user_id` | `String` | FK → `users.id`, `onDelete: Cascade`. |
| `label` | `label` | `String?` | Optional, single line, ≤ 40 code points (FR-009). |
| `recipientName` | `recipient_name` | `String` | Required, single line, ≤ 100 (007 FR-008). |
| `recipientPhone` | `recipient_phone` | `String` | Normalized phone (007 FR-007). |
| `addressStreet` | `address_street` | `String` | Required, single line, ≤ 200. |
| `addressArea` | `address_area` | `String` | Required, single line, ≤ 100. |
| `addressCity` | `address_city` | `String` | Required, single line, ≤ 100. |
| `addressNotes` | `address_notes` | `String?` | Optional, ≤ 300, may span lines. |
| `isDefault` | `is_default` | `Boolean @default(false)` | Exactly one `true` per user with addresses (FR-012). |
| `createdAt` | `created_at` | `DateTime @default(now())` | Orders the list; picks the next default. |
| `updatedAt` | `updated_at` | `DateTime @updatedAt` | Informational. |

Indexes and constraints:
- `@@index([userId, createdAt])` for the list.
- Raw SQL in the migration: `CREATE UNIQUE INDEX saved_addresses_one_default ON saved_addresses
  (user_id) WHERE is_default;` (at most one default, R3).

### `AuthThrottleKind` (existing enum)

New value **`PASSWORD_CHANGE_FAILURE`** (R9). Rows use `emailKey` = HMAC of the account email and
no `deviceKey`; the existing 24-hour clean-up removes them.

### Unchanged

`CheckoutDraft` and `Order` keep their own copies of the recipient and address. No column links
them to `SavedAddress` (FR-014, R6). `Session` rows are created and deleted only by Better Auth
(R8).

## Invariants

| # | Invariant | Kept by |
|---|-----------|---------|
| I1 | A user has 0–10 saved addresses (FR-011). | Count inside the locked transaction (R3). |
| I2 | A user with ≥ 1 address has exactly one default; with 0, none (FR-012). | Partial unique index (≤ 1) + the locked transaction's rules (≥ 1). |
| I3 | Address reads and writes only ever touch the session user's rows. | Every query is `where: { id, userId }`. |
| I4 | Editing or deleting an address never changes an order or a draft (FR-014). | No foreign key or copy-back from them. |
| I5 | After a password change only the session created by the change remains (FR-022). | Better Auth's `changePassword` transaction (R8). |

## Input schemas (Zod, pure)

All values go through 007's text normalization: CRLF → LF, trimmed, measured in code points.
Errors are translation keys.

| Schema | Module | Fields → rules | Error keys |
|--------|--------|----------------|------------|
| `deliveryAddressShape` | `checkout/checkout-schema.ts` (extracted, R4) | `recipientName`, `recipientPhone`, `addressStreet`, `addressArea`, `addressCity`, `addressNotes` as in 007 | `checkout.errors.{required,tooLong,singleLine,invalidPhone}` |
| `savedAddressSchema` | `account/address-schema.ts` | `deliveryAddressShape` + `label` (optional, single line, ≤ 40) | same |
| `profileSchema` | `account/profile-schema.ts` | `name`: 002 `nameSchema`; `phone`: optional phone (empty → `null`) | `auth.errors.{nameRequired,nameTooLong}`, `checkout.errors.invalidPhone` |
| `passwordChangeSchema` | `account/password-schema.ts` | `currentPassword`: present, ≤ 128, not trimmed; `newPassword`: 002 `newPasswordSchema`; refine `newPassword !== currentPassword` on `newPassword` | `auth.errors.{passwordRequired,passwordTooShort,passwordTooLong}`, `account.errors.passwordUnchanged` |
| `addressIdSchema` | `account/address-schema.ts` | `cuid` shape, ≤ 64 chars; anything else is "missing" | — |
| `checkoutAddressParam` | `checkout/checkout-schema.ts` | `?address=`: an address id or `new`; anything else ignored | — |
| `accountNoticeParam` | `account/notices.ts` | `?notice=`: `addressAdded`, `addressUpdated`, `addressDeleted`, `addressDeletedNewDefault`, `missing`; anything else ignored | — |

Checkout's details form gains two inputs, parsed by the action outside `checkoutDetailsSchema`:
`addressSource` (`saved` | `new`; anything else = `saved`, so nothing is saved by accident) and
`saveAddress` (`"on"` = ticked).

## Pure rules (`src/lib/account/address-rules.ts`)

| Function | Input → output | Spec |
|----------|----------------|------|
| `SAVED_ADDRESS_LIMIT` | `10` | FR-011 |
| `sortSavedAddresses(list)` | default first, then `createdAt` desc, then `id` desc | FR-013 |
| `canAddAddress(count)` | `count < 10` | FR-011 |
| `isDefaultForNew(count)` | `count === 0` | FR-012, US3-4 |
| `nextDefaultAfterDelete(remaining)` | `null` if empty, else the newest by `createdAt` (ties by `id`) | FR-012, US2-6 |
| `matchSavedAddress(values, list)` | the first address whose six recipient/address fields equal the normalized values, else `null` (label ignored) | R6 |
| `addressFormValues(address)` | a `SavedAddress` as checkout form text | R6 |

Throttle (`src/lib/auth/throttle.ts`): `PASSWORD_CHANGE_LIMIT = 5`,
`PASSWORD_CHANGE_WINDOW_MS = 15 min`, `decidePasswordChange({ failures, now })` → the existing
`ThrottleDecision` (block ends 15 minutes after the newest counted failure).

## Store operations (server-only)

`src/lib/account/address-store.ts`; every write runs in one `prisma.$transaction` that starts with
`SELECT id FROM users WHERE id = $1 FOR UPDATE`.

| Operation | Result |
|-----------|--------|
| `listSavedAddresses(userId)` | sorted list |
| `readSavedAddress(userId, id)` | address or `null` |
| `createSavedAddress(userId, input)` | `{ ok: true, id }` or `{ ok: false, error: "limit" }`; first address is default |
| `updateSavedAddress(userId, id, input)` | `{ ok: true }` or `{ ok: false, error: "missing" }`; `isDefault` untouched |
| `setDefaultAddress(userId, id)` | `{ ok: true }` or `missing`; clears the old default first, in the same transaction |
| `deleteSavedAddress(userId, id)` | `{ ok: true, newDefault: { id, label, recipientName } \| null }` or `missing`; promotes `nextDefaultAfterDelete` when the deleted one was default |

`src/lib/account/profile-store.ts`: `readProfile(userId)` → `{ name, email, phone }`;
`updateProfile(userId, { name, phone })`.

## Action state

`AccountActionState` (`src/lib/account/action-state.ts`), stamped with a nonce like 008's
`AdminActionState`:

```text
| { status: "idle" }
| { status: "success"; nonce; notice?: AccountNotice }
| { status: "confirm"; nonce }                         // delete, step 1
| { status: "error"; nonce;
    formError?: "unexpected" | "limit" | "tooManyAttempts";
    fieldErrors?: Partial<Record<field, errorKey>>;
    values?: Partial<Record<non-password field, string>>;
    retryAfterSeconds?: number }
```

Password values are never placed in `values` (FR-024). A `missing` store result is not a state:
the action redirects to `/account?notice=missing#addresses` so the refreshed list is shown.
