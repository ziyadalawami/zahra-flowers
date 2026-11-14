# Quickstart: User Authentication

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-14

This guide shows how to run the feature locally and check that it works. Details live in
[data-model.md](./data-model.md) and the [contracts](./contracts/).

## Prerequisites

- Node.js 24 and npm. These are the same as for feature 001.
- Docker, which runs the local PostgreSQL database.
- Chromium for Playwright: run `npx playwright install chromium` once.

## Set up

```bash
npm install
docker compose up -d db                 # Postgres 17 on localhost:5432
cp .env.example .env.local              # then fill in the values below
npx prisma migrate dev                  # creates the tables
npm run dev                             # http://localhost:3000
```

Fill in `.env.local` with the values below. Every variable is described in
[research.md R11](./research.md#r11-configuration-and-secrets).

```dotenv
DATABASE_URL=postgresql://flower:flower@localhost:5432/flower_store
BETTER_AUTH_SECRET=<output of: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))">
BETTER_AUTH_URL=http://localhost:3000
EMAIL_TRANSPORT=log                     # prints emails (with links) to the dev-server console
EMAIL_FROM=Flower Store <no-reply@localhost>
```

## Automated checks

All of these must pass before merging:

```bash
npm run typecheck
npm run lint
npm run test                            # unit tests, including throttle, schemas, return paths and email templates
npm run test:e2e                        # starts its own server with EMAIL_TRANSPORT=file; needs the db container
```

`npm run test:e2e` builds the app, then starts it against `DATABASE_URL` with
`EMAIL_TRANSPORT=file`. The tests read emails from `.outbox/`.

If a dev server is already running on port 3000, Playwright reuses it. In that case, start the
dev server with `EMAIL_TRANSPORT=file` too.

## Manual walkthrough

Use a fresh email address for each run. With `EMAIL_TRANSPORT=log`, copy links from the
dev-server console.

| # | Steps | Expected | Spec |
|---|-------|----------|------|
| 1 | `/en/shop` → header "Log in" → "Create an account" → submit a name, an email and `password1` | The "Check your email" panel names the address. The console shows an English verification email with a `/en/verify-email/…` link and "expires in 24 hours" | US1-1, US1-2 |
| 2 | Before verifying, log in with that email and password | "Please verify your email address…" with "Resend verification email". You are not logged in | US2-4, FR-014 |
| 3 | Click "Resend verification email", then click it again immediately | The first click shows the neutral confirmation. The second says "wait {n} seconds" | US5-1, US5-2 |
| 4 | Open the **first** verification link | "Link not valid" with a resend form, because a newer link exists | FR-008 |
| 5 | Open the newest link | "Your email is verified" and a login link. You are still logged out | US1-3, FR-009 |
| 6 | Open the same link again | "Already verified" | Edge case |
| 7 | Go to `/en/shop` → "Log in" → log in | You are returned to `/en/shop`. The header shows a menu with your name. Reloading or opening a new tab keeps you logged in | US2-1, US2-2, US2-5 |
| 8 | While logged in, open `/en/login` | Redirected to `/en` | FR-018 |
| 9 | Resize below 1024px and open the menu | It shows your name, your email and "Log out" | FR-020 |
| 10 | Account menu → "Log out", then press browser Back | You land on `/en` with the "Log in" link. Back also shows you logged out | US3-1, US3-2 |
| 11 | Log in with the wrong password | "The email or password is incorrect." | US2-3, FR-013 |
| 12 | Sign up again with the same email, in capitals | "An account with this email already exists" with log-in and reset links | US1-4, FR-003, FR-007 |
| 13 | Switch to العربية on `/en/forgot-password` → submit your email | Arabic, right-to-left page, with the neutral confirmation. The console shows an **Arabic**, right-to-left reset email with a `/ar/reset-password/…` link | US4-1, US4-2, FR-031 |
| 14 | Open the reset link → switch to English → enter two different passwords | The token survives the switch. "The passwords do not match." | Edge case, FR-025 |
| 15 | Set a new matching password | "Password changed" and a login link. The console shows a "your password was changed" email in English | US4-3, US4-7 |
| 16 | Open the same reset link again | "This link has expired or is no longer valid" with a link to request a new one | US4-5 |
| 17 | Log in with the old password, then the new one | The old one is rejected and the new one works. Another browser that was logged in before the reset is now logged out | US4-4, FR-026 |
| 18 | From one browser, fail login 5 times | The 6th attempt says "Too many attempts. Try again in 15 minutes". "Forgot your password?" still works | FR-015 |
| 19 | Use only the keyboard: Tab to "Log in", log in, open the account menu, press Escape, reopen it, log out | Every step works, and focus is always visible | SC-008 |

## Deploying (Vercel)

- **Database:** add a Neon Postgres integration from the Vercel Marketplace. It sets
  `DATABASE_URL`.
- **Environment variables:** set `BETTER_AUTH_SECRET` (a new random value for each environment)
  and `BETTER_AUTH_URL` (the production origin). Also set `EMAIL_TRANSPORT=resend`, `EMAIL_FROM`
  and `RESEND_API_KEY`.
- **Resend:** verify the sending domain by adding Resend's SPF and DKIM DNS records. SC-002 (95%
  of emails arrive within 1 minute) depends on this.
- **Build:** the build command runs `prisma migrate deploy` before `next build`.
