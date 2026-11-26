# Data Model: Login with Google

**Feature**: 021-google-login | **Date**: 2026-11-26

One migration. No new tables: a Google link is a row in Better Auth's existing `accounts` table.

## Account (existing table `accounts`, Better Auth)

A Google link is an `accounts` row with:

| Field | Value for a Google link |
|-------|-------------------------|
| `providerId` | `"google"` |
| `accountId` | Google's permanent account id (`sub` claim), never the email (FR-012) |
| `userId` | the store user |
| `accessToken`, `refreshToken`, `idToken`, `accessTokenExpiresAt`, `refreshTokenExpiresAt`, `scope` | always `null`: removed by `account.create.before`, and never updated on sign-in (research R10, FR-015) |
| `password` | `null` |
| `createdAt` | when Google was linked (used in the "Google login was added" email) |

The existing `credential` row (`providerId = "credential"`, `accountId = userId`, `password` = hash)
is unchanged, except:

- it is **deleted** when Google is linked to a user who was not verified (FR-011, research R6);
- it is **created** by a password reset when the user has none (Better Auth's
  `resetCredentialPassword`, FR-023).

"Has a password" (FR-022) = a `credential` row with a non-null `password` exists.

### New constraints (migration)

| Constraint | Kind | Why |
|------------|------|-----|
| `@@unique([providerId, accountId])` | Prisma unique | One Google account belongs to at most one store user (FR-013). Existing data: every row is `credential` with `accountId = userId`, already unique. |
| `accounts_one_google_per_user` on `(user_id) WHERE provider_id = 'google'` | partial unique index, hand-written SQL in the migration | A user has at most one Google account, even if two logins race (FR-013). The hook gives the friendly error; the index is the guarantee. |

An insert that breaks either constraint fails inside Better Auth's link or create step; the
callback turns it into `unable_to_link_account` / `unable_to_create_user`, shown as the general
"Google login did not work" message (research R8).

## User (existing table `users`)

No new columns.

| Field | Google sign-up | Google link to an existing user |
|-------|----------------|---------------------------------|
| `email` | Google email, lowercased | unchanged |
| `name` | `googleAccountName(profile.name, email)`: trimmed, ≤ 100 code points, email local part if empty (FR-008) | unchanged (FR-010) |
| `emailVerified` | `true` (only verified Google emails are accepted, FR-014) | set to `true` by Better Auth if it was `false` (FR-011) |
| `locale` | the start page's language, from the OAuth state (FR-007) | unchanged |
| `image` | `null` (FR-015) | unchanged (`null`) |
| `isAdmin` | `false` (default, `input: false`) | unchanged |
| `emailVerificationSentAt` | `null` | unchanged |

## AuthThrottleEvent (existing table `auth_throttle_events`)

New enum value in the migration: `AuthThrottleKind.GOOGLE_LOGIN_REQUEST`. One row per Google login
start, with `deviceKey` (HMAC of the IP) and no `emailKey`. Limit: 20 per device in 15 minutes
(FR-018). Rows are cleaned up by the existing expiry (020 FR-021).

## Verification (existing table `verifications`, Better Auth)

Better Auth stores each started Google login here as a state row (identifier derived from the
state, value with the PKCE verifier, `callbackURL`, `errorURL` and `additionalData`), expiring after
10 minutes and deleted when the callback uses it (FR-019). `additionalData` holds:

| Key | Type | Use |
|-----|------|-----|
| `locale` | `"en" \| "ar"` | language of a new account (FR-007) |
| `replacedSessionId` | string, optional | session the login replaces (admin re-login), deleted when it has the same user (research R7) |

## Pending Google login cookie (browser, not stored)

`google_login`: HttpOnly, `SameSite=Lax`, `Secure` per `SECURE_COOKIES`, path `/`, max age 600
seconds. JSON `{ from: "login" | "signup", next: string, wishlist: string | null }`, validated with
Zod on read; `next` re-checked with `returnPathSchema(locale)`, `wishlist` with
`pendingWishlistProductSchema`. Set by the start action, deleted by the finish route (research R4).

## State transitions

```text
Google login on an email with:          Result
────────────────────────────────────────────────────────────────────────────
no account                     ──▶ new user (verified, no password) + google row
verified account, no google    ──▶ google row added, "Google login was added" email
unverified account             ──▶ google row added, user verified, credential row deleted,
                                   "Google login was added" email
account linked to this Google  ──▶ logged in (no change, no email)
account linked to another      ──▶ refused: accountMismatch
  Google account
Google says email not verified ──▶ refused: emailNotVerified (no user, no row)

Account without a password ──(reset completed)──▶ credential row created (has a password)
```
