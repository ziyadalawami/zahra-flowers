# Quickstart: Roles and Security Hardening

How to check the feature end to end. Rules and expected values are in [contracts/](./contracts/)
and [data-model.md](./data-model.md); this guide does not repeat them.

## Prerequisites

```bash
docker compose up -d db
npm run db:migrate          # applies the new enum values and coupon device_key
npm run db:seed
```

`.env.local` as usual (`EMAIL_TRANSPORT=log` for manual checks). For e2e, no server may be running
on port 3000 unless it uses the e2e settings (see CLAUDE.md).

## Automated checks

```bash
npm run typecheck
npm run lint
npm run test                # includes admin-entries, no-bound-actions, cookie-settings, throttle, coupon-rules
npm run test:e2e            # includes the new specs below
```

New e2e specs to look for in the report: `admin-actions-replay`, `ownership`, `rate-limits`,
`tampering`, `http-security`, `auth-no-js`. Existing `admin-access`, `login`, `logout`,
`password-reset`, `resend-verification`, `coupons-limits`, `account-addresses` must stay green.

## Manual checks

1. **Admin refusal** — log in as a customer, open `/en/admin/orders`: you land on the home page.
   Run `npm run admin:grant -- you@example.com`, reload: the panel opens without logging out.
   Run `admin:revoke`, reload: refused again ([admin-entries.md](./contracts/admin-entries.md)).
2. **Ownership** — with two customers, open the other customer's order number at
   `/en/orders/{number}`: the "not found" page, identical to a made-up number.
3. **Sign-up limit** — submit the sign-up form 6 times: the 6th says to try again in N minutes and
   no email is printed in the dev console ([rate-limits.md](./contracts/rate-limits.md)).
4. **Reset limit** — request resets for 6 different addresses, some without accounts: the 6th is
   refused, and the text is the same for both kinds.
5. **Headers and cookies** — `npm run build && npm run start`, then in DevTools → Network check
   the headers on any page, and in Application → Cookies check the session and `cart_token` flags
   against [http-security.md](./contracts/http-security.md). `curl -I http://localhost:3000/en`
   shows no `X-Powered-By`.
6. **Auth forms without JavaScript** (SC-009) — on the production server, disable JavaScript in
   DevTools and submit the login form with a wrong password 20 times (from a fresh
   `X-Forwarded-For`, or expect the throttle message after 5 — both are normal answers). Every
   submit returns a page. Open Task Manager: the `node` process returns to near 0% CPU within a
   few seconds. Repeat for sign-up, forgot password, reset password and resend verification.
7. **Arabic** — repeat 3 and 4 on `/ar/…`: the wait message is in Arabic with Western digits.

## Done when

Every row in [input-entry-points.md](./contracts/input-entry-points.md) has its **Verified** column
filled, all automated checks pass, and the manual checks above behave as described.
