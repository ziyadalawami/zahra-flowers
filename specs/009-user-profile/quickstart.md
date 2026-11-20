# Quickstart: Validating User Profile, Saved Addresses and Change Password

**Feature**: `009-user-profile` | [spec.md](./spec.md) | [contracts/routes.md](./contracts/routes.md)

## Prerequisites

```bash
docker compose up -d db
npm run db:migrate          # applies the user_profile migration
npm run db:seed
# .env.local: EMAIL_TRANSPORT=log (manual checks) or file (e2e), STORE_TIME_ZONE set
npm run dev
```

Sign up and verify two accounts (A and B); with `EMAIL_TRANSPORT=log` the verification links are
printed in the server console.

## Automated checks

```bash
npm run typecheck && npm run lint
npm run test                                   # incl. address-rules, account-schemas, throttle, email-templates
npx playwright test tests/e2e/account-profile.spec.ts tests/e2e/account-addresses.spec.ts \
  tests/e2e/account-password.spec.ts tests/e2e/checkout-saved-address.spec.ts \
  tests/e2e/account-no-js.spec.ts
npm run test:e2e                               # full run before merging
```

Stop any server left on port 3000 afterwards.

## Manual scenarios

| # | Steps | Expected | Spec |
|---|-------|----------|------|
| 1 | As A, open the account menu → "My account" in `/en` and `/ar`. | Three sections; email shown, not editable; RTL layout in Arabic. | US1-1, US1-5, FR-001 |
| 2 | Change the name to an Arabic name; add phone `٠٥٠ ١٢٣ ٤٥٦٧`; save. | Success message; header shows the new name without reload; DB `users.phone` = `0501234567`. | US1-2, US1-3, FR-007 |
| 3 | Save an empty name and phone `12`. | Both refused next to the fields, focus on name, typed values kept. | US1-4 |
| 4 | Log out, open `/en/account`. | Login page with the account note; after login, back on `/en/account`. | US1-6, FR-002 |
| 5 | Add 3 addresses (one with an Arabic label). | First is default; list default first, then newest first. | US2-2, US2-7 |
| 6 | Set the 2nd as default; edit the 3rd; delete the default (confirm). | One default at every step; after deleting, the newest remaining is default and the notice names it. | US2-3–US2-6, SC-003 |
| 7 | Add addresses until 10, then try an 11th. | "Add address" replaced by the limit text; `/account/addresses/new` shows the limit. | US2-8, FR-011 |
| 8 | As B, open A's `/account/addresses/{id}` (copy the id from A's edit URL). | 404 page; B's actions with that id return "no longer exists". | SC-004 |
| 9 | As A with addresses and a cart, open `/checkout`. | Picker with default selected; fields filled; switching radios changes only recipient/address fields. | US3-1, US3-2 |
| 10 | Edit a field of the chosen address, continue, place the order. | Order has the edited value; the saved address is unchanged. | US3-3, FR-016 |
| 11 | Choose "A new address", tick "Save to my addresses", continue. | Summary notice "saved"; address now in the account list. At 10 addresses: notice "not saved", checkout continues. | US3-4, US3-5 |
| 12 | From the summary press "Edit details". | Form keeps what was entered; not reset to the default. | US3-7, FR-018 |
| 13 | Tick "I'm the recipient" with empty name/phone. | Name and profile phone filled. | US3-8, FR-008 |
| 14 | Log in as A in a second browser; in the first, change the password. | First stays logged in; second is logged out on its next request; old password fails; new works; "password changed" email with the time and a Forgot-password link. | US4-2, US4-6, FR-022, FR-023 |
| 15 | Enter a wrong current password 5 times, then once more. | Each refused next to the field; the 6th says when to try again; login still works. | US4-3, US4-5, FR-021 |
| 16 | Turn JavaScript off and repeat 2, 5, 6 (incl. delete confirmation), 9 (pick with "Use this address"), 11 and 14. | Everything works through form posts. | FR-027 |
| 17 | Check the server log during 2–15. | No names, phones, addresses, labels or passwords; ids only. | FR-028 |
