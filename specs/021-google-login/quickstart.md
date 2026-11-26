# Quickstart: Login with Google

**Feature**: 021-google-login

How to check that the feature works. Details are in [contracts/](./contracts/) and
[data-model.md](./data-model.md).

## 1. Prerequisites

```bash
docker compose up -d db
npm run db:migrate        # adds the accounts constraints and GOOGLE_LOGIN_REQUEST
```

In `.env.local`, for local work without Google: `GOOGLE_LOGIN=fake` (the fake Google page) or
leave it unset (no button). `EMAIL_TRANSPORT=log` prints the "Google login was added" email.

## 2. Automated checks

```bash
npm run typecheck
npm run lint
npm run test                                         # includes google-rules, google-env, fake-google
npx playwright test tests/e2e/google-login.spec.ts   # needs GOOGLE_LOGIN=fake on the e2e server
npm run test:e2e                                     # everything, before merging
```

## 3. Button off (FR-006)

With `GOOGLE_LOGIN` unset, `npm run dev`, open `/en/login` and `/en/signup`: no Google button, no
divider, pages as before. `GET /api/auth/callback/google` returns 404.

## 4. Fake Google, by hand (`GOOGLE_LOGIN=fake`)

| Do | Expect |
|----|--------|
| `/en/signup` → Sign up with Google → Approve with a new email | Logged in, back on Home, name in the header, no verification email in the console. |
| Same on `/ar/signup` | Arabic, RTL; the new account's emails are Arabic. |
| Sign up with a password (verified), log out, Log in with Google with the same email in capitals | Same account (orders still listed); one "Google login was added" email; the password still works. |
| Sign up with a password, don't verify, then Log in with Google with that email | Logged in; account verified; the old password is refused; one "Google login was added" email. |
| Approve with "email verified" unchecked and a new email | Back on `/en/login` with the "not confirmed" message; no account. |
| Log in with a different `sub` for an email already linked | "connected to a different Google account" message. |
| Cancel on the fake page | Back on the page you started from with the "cancelled" message. |
| As a guest, add to cart and press a heart, then Log in with Google | Cart merged, heart saved, back on the page with the heart. |
| Open `/en/login/google` in a fresh browser | Redirect, nothing happens. |
| Start 21 Google logins from one device within 15 minutes | The 21st shows the wait in minutes. |
| Turn JavaScript off, Log in with Google | Works. |
| A Google-only account → My account → Set a password | "We sent a link…"; the reset email arrives; after setting it, the password works. |

## 5. Design review

On `/en/login`, `/ar/login`, `/en/signup`, `/ar/signup` and `/en/style-guide`, `/ar/style-guide`, at
320, 768 and 1280 px: the button is as wide as the fields, the divider is centred, the mark is at
the start of the label, no horizontal scrolling, focus ring visible on Tab.

## 6. Real Google (once, before release)

1. Google Cloud console → APIs & Services → Credentials → OAuth client "Web application", redirect
   URI `http://localhost:3000/api/auth/callback/google` (and the production URL). Consent screen:
   External, scopes `openid email profile`, add yourself as a test user.
2. `.env.local`: `GOOGLE_LOGIN=google`, `GOOGLE_CLIENT_ID=…`, `GOOGLE_CLIENT_SECRET=…`.
3. `npm run dev` and repeat the first three rows of step 4 with a real Google account. Check that
   Google's screen shows Arabic when you start from `/ar` (FR-021, best effort), and in psql that
   the `accounts` row for `google` has no tokens:
   `SELECT provider_id, access_token, id_token FROM accounts WHERE provider_id = 'google';`
4. For production: add the variables in Vercel, with the production redirect URI.
