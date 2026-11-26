# Contract: Rate limits (FR-014–FR-021)

Rule values and storage: [data-model.md](../data-model.md#limit-rules-pure-srclibauththrottlets-and-srclibcouponscoupon-rulests).
Decisions: [research.md](../research.md) R3, R4.

## Order of work in each action

1. Parse the locale and the input with Zod. Invalid input → field errors; **not counted**.
2. Read the client IP (`getClientIp`) and its `deviceKey`.
3. Check every limit that applies. If any refuses, return the refusal with the **longest** wait;
   **not counted**, no account lookup, no email.
4. Record the request event (sign-up, reset, resend) **before** any account lookup.
5. Do the work. For coupons, record a failure (with `userId` and `deviceKey`) only when the code
   is refused for a reason other than the limit.

## Actions and their limits

| Action | Limits checked | Refusal state |
|--------|----------------|---------------|
| `loginAction` | login device, login email | `formError: "tooManyAttempts"`, `retryAfterSeconds` (unchanged) |
| `signUpAction` | sign-up device | `formError: "tooManyAttempts"`, `retryAfterSeconds` |
| `requestPasswordResetAction` | reset device, reset email | wait ≤ 60 s → `"resendTooSoon"`; longer → `"tooManyAttempts"`; both with `retryAfterSeconds` |
| `resendVerificationAction` | resend device, verification email | as reset |
| `applyCouponAction` | coupon customer, coupon device | coupon `error: "tooManyAttempts"` + `retryAfterSeconds` |
| `changePasswordAction` | password change (unchanged) | unchanged |
| `googleLoginAction` (specs/021) | Google login start device: 20 per 15 minutes | `formError: "tooManyAttempts"`, `retryAfterSeconds` |
| `requestPasswordLinkAction` (specs/021) | reset device, reset email (shared with `requestPasswordResetAction`) | as reset |

## Messages (both `messages/en.json` and `messages/ar.json`)

- `auth.errors.tooManyAttempts` (existing): "Too many attempts. Try again in {minutes} minute(s)."
  Now also used by sign-up, reset and resend.
- `auth.errors.resendTooSoon` (existing, seconds): unchanged.
- `checkout.coupon.errors.tooManyAttempts` (changed): gains `{minutes, plural, …}` with
  `{minutes, number, latn}`; Arabic with all six plural forms.
- `minutes = ceil(retryAfterSeconds / 60)`. No message names the limit or the key.

## Identical answers (FR-019)

Reset and resend refusals and successes are the same text for any address. The device event is
recorded whether or not an account exists, so the next request's answer never depends on it.

## Tests

- Unit (`throttle.test.ts`, `coupon-rules.test.ts`): `decideWindowLimit` at limit − 1, limit,
  and just after the oldest event leaves the window; longest-wait selection; minutes rounding.
- E2E (`rate-limits.spec.ts`, own `X-Forwarded-For` per test): 5 sign-ups then a 6th refused with no
  email in the outbox; 5 reset requests for 5 different addresses (existing and not) then a 6th
  refused with identical text; same for resend; 30 failed coupons across 3 accounts on one device
  then refused. The time-window end is covered by unit tests, not by waiting.
