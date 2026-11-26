# Data Model: Roles and Security Hardening

One migration. No new tables. Both changes keep the "no readable personal data" rule of 002
research R6: emails and network addresses are stored only as HMAC-SHA-256 keys.

## Account role (unchanged)

`users.is_admin boolean default false`. Customer = `false`, admin = `true`. Set only by
`npm run admin:grant` / `admin:revoke`. Better Auth field `isAdmin` keeps `input: false`.
Read from the database on every request (no session cookie cache), so a change applies on the next
request (FR-001–FR-003).

## AuthThrottleKind (extended)

```text
enum AuthThrottleKind {
  LOGIN_FAILURE
  VERIFICATION_EMAIL
  RESET_EMAIL
  PASSWORD_CHANGE_FAILURE
  SIGN_UP_REQUEST        // new: one per validated sign-up request (FR-015)
  RESET_REQUEST          // new: one per validated reset request (FR-016)
  VERIFICATION_REQUEST   // new: one per validated resend request (FR-017)
}
```

`auth_throttle_events` rows for the new kinds set both `email_key` (of the submitted address) and
`device_key`. Existing indexes `(kind, device_key, created_at)` and `(kind, email_key, created_at)`
serve the new reads. Rows older than 24 hours are deleted after every insert (FR-021).

## CouponAttemptFailure (extended)

| Field | Type | Notes |
|-------|------|-------|
| `id` | cuid | unchanged |
| `userId` | string, FK users | unchanged; per-customer limit |
| `deviceKey` | string, nullable, `device_key` | **new**: HMAC of the client IP; `NULL` for rows written before this feature |
| `createdAt` | timestamp | unchanged |

New index `@@index([deviceKey, createdAt])`. The existing per-customer prune stays; a prune of
rows older than 24 hours is added after each insert so device-only rows don't linger.

## Limit rules (pure, `src/lib/auth/throttle.ts` and `src/lib/coupons/coupon-rules.ts`)

| Rule | Key | Counted event | Limit | Window | Shape |
|------|-----|---------------|-------|--------|-------|
| Login, device | device | failed login | 5 | 15 min | block 15 min after newest (unchanged) |
| Login, email | email | failed login | 20 | 1 h | block 15 min after newest (unchanged) |
| Sign-up | device | validated request | 5 | 1 h | sliding |
| Reset request | device | validated request | 5 | 15 min | sliding |
| Reset email | email | email sent | 1 | 60 s | unchanged |
| Resend request | device | validated request | 5 | 15 min | sliding |
| Verification email | email | email sent | 1 | 60 s | unchanged |
| Coupon, customer | user | failed code | 10 | 15 min | sliding (now returns a wait) |
| Coupon, device | device | failed code | 30 | 15 min | sliding |
| Password change | email | wrong current password | 5 | 15 min | unchanged |

**Sliding**: refused while at least `limit` events fall inside the window; the wait ends when the
oldest of the newest `limit` events leaves it. Refused requests are never recorded.

## Session (unchanged, now asserted by tests)

`sessions` row per login; `expires_at` = login + 30 days, never extended; deleted on logout;
other rows deleted on password reset/change. Admin work also needs `created_at` within 12 hours.

## Written lists (documents, not tables)

- [contracts/admin-entries.md](./contracts/admin-entries.md) — every admin page and action.
- [contracts/input-entry-points.md](./contracts/input-entry-points.md) — every input entry point.
