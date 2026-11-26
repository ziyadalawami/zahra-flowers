# Implementation Plan: Login with Google

**Branch**: `021-google-login` | **Date**: 2026-11-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/021-google-login/spec.md`

## Summary

Add "Log in / Sign up with Google" to the login and sign-up pages using Better Auth's built-in
Google provider ([research.md](./research.md)):

- **Start** (R2): the button is a form posting to `googleLoginAction`, which checks a new device
  limit (20 / 15 min), stores the return page and pending heart in a short-lived HttpOnly cookie,
  and redirects to Google through `auth.api.signInSocial`. Works without JavaScript.
- **Callback** (R3): only `GET /api/auth/callback/google` is added to the auth allowlist. Better
  Auth checks the single-use state, the starting browser and PKCE.
- **Linking** (R6, R7): Better Auth's own rules (identity first, then verified email) with
  `requireLocalEmailVerified: false`, plus hooks that refuse unverified Google emails and a second
  Google account, set the new account's language, delete the unverified password on link, keep no
  Google tokens, revoke an admin's replaced session, and send the "Google login was added" email.
- **Finish** (R4): a route handler `GET /{locale}/login/google` merges the cart, saves the heart and
  redirects, or turns an error code into one of four translated messages.
- **Accounts without a password** (R14): "My account" offers "Set a password", which sends the
  existing reset email.
- **Off by default** (R12): `GOOGLE_LOGIN=google|fake`; unset hides the button. E2E tests use
  `fake`: Better Auth's generic OAuth plugin registered as `google`, with an in-app approve page,
  so the same callback, hooks and routes run (R13).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Better Auth 1.7.23 (`socialProviders.google`, `account.accountLinking`,
`databaseHooks`, `getOAuthState`, `genericOAuth` plugin for the fake), Next.js 16.4.6 (Server
Actions, route handlers, `after()`), Prisma 7.10, Zod 4, next-intl ^4.15.1, shadcn/ui `Button`.
**No new dependencies.**

**Storage**: PostgreSQL 17. **One migration**: `@@unique([providerId, accountId])` on `accounts`, a
hand-written partial unique index (one Google account per user), and
`AuthThrottleKind.GOOGLE_LOGIN_REQUEST` ([data-model.md](./data-model.md)).

**Testing**:
- **Vitest** (new): `google-rules.test.ts` (name, error key and target), `google-env.test.ts`,
  `fake-google.test.ts` (signed codes). Extended: `throttle.test.ts` (new rule),
  `messages-parity`, `message-formatting`, `admin-entries` unaffected, `no-bound-actions`
  (covers the new forms automatically).
- **Playwright** (new): `google-login.spec.ts` (US1, US2: new account in both languages, link
  verified, link unverified, mismatch, Google-unverified, cancel, cart and heart, linked email in
  the outbox, no verification email, device limit, JavaScript off, crafted finish link),
  `google-account-password.spec.ts` (US4), and layout/axe checks for both pages in both languages
  at 320/768/1280 px (US3).

**Target Platform**: Vercel (Node runtime), modern browsers, phones first.

**Project Type**: Web application (single Next.js project).

**Performance Goals**: The start action adds one indexed throttle read and one write; the callback
adds at most three small queries in hooks. Login and sign-up stay dynamic as today; no static page
changes.

**Constraints**:
- Works without JavaScript; no `loading.tsx`.
- Never reveals whether an email has an account (002 FR-035, spec FR-024).
- No Google profile photo or tokens stored (FR-015, constitution VII content rules).
- Logs carry user ids and reason keys, never emails or Google ids.
- Outside redirects only through `next/navigation` `redirect` in the start action (same exception
  as the payment provider).

**Scale/Scope**: 1 migration; new files: `google-actions.ts`, `login/google/route.ts`,
`google-rules.ts`, `google-env.ts`, `google-hooks.ts`, `fake-google.ts`,
`test-google/authorize/route.ts`, `google-linked.ts` email, `google-login-button.tsx`,
`auth-divider.tsx`, `set-password-link-form.tsx`, `google-g.svg`; changed: `auth.ts`, `env.ts`,
auth route allowlist, `proxy.ts` matcher, login and sign-up pages and forms, account page and
actions, `throttle.ts`/`throttle-store.ts`, style guide, both message files, `.env.example`,
`playwright.config.ts`, CLAUDE.md. About 15 keys per language.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | All new text in `en` and `ar` (button labels, divider, four errors, My account text, the email); "Google" kept in Latin letters as Google requires; logical utilities only; new account language = start page's language; email in the account's language. | Pass |
| II. Type safety, server validation | Every new input (action fields, finish route query and cookie, OAuth `additionalData`, fake page) parsed with Zod; no `any`; Better Auth types for hooks. | Pass |
| III. Mobile-first, clear UX | Button is full width on the existing card; pending state; four specific translated errors and a throttle message with the wait; keyboard and screen-reader labels; works without JavaScript. | Pass |
| IV. Tested commerce logic | No price, stock or delivery logic changes. New rules (name, error mapping, env, signed fake codes, limit) are pure and unit-tested; the cart merge reuses the tested function. | Pass |
| V. Built only when needed | Google only; no other providers, One Tap, unlinking or linked-accounts page; no unused tables (a link is a Better Auth `accounts` row). The fake provider exists only for tests, like the fake payment gateway. | Pass |
| VI. Secure by default | Established library (Better Auth's provider: PKCE, single-use state bound to the browser); secrets only in env; allowlist grows by one GET path; only Google-verified emails link; unverified passwords removed on link; one Google account per user enforced by an index; no tokens kept; fake refused in production. | Pass |
| VII. Garden design, content rules | Button styled as part of the auth card (shadcn `Button`, theme tokens); the Google profile photo is never stored or shown (no faces). **Exception**: the Google "G" is not a Lucide icon (see Complexity Tracking). | Pass (with exception) |
| VIII. One currency | Not affected. | Pass |

**Post-design re-check** (after Phase 1): unchanged. The design adds no table, no dependency and
no client-side auth call; the only exception is the brand mark.

## Project Structure

### Documentation (this feature)

```text
specs/021-google-login/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes.md
│   ├── ui.md
│   ├── emails.md
│   └── environment.md
├── checklists/requirements.md
└── tasks.md              # /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # accounts unique, GOOGLE_LOGIN_REQUEST
└── migrations/<timestamp>_google_login/  # + hand-written partial unique index
public/images/brand/google-g.svg          # official Google "G" mark
src/
├── app/
│   ├── [locale]/
│   │   ├── (auth)/
│   │   │   ├── google-actions.ts         # googleLoginAction
│   │   │   ├── login/page.tsx            # ?google=, button + divider
│   │   │   ├── login/google/route.ts     # finish route
│   │   │   └── signup/page.tsx           # ?google=, button + divider
│   │   ├── account/actions.ts            # requestPasswordLinkAction, guard on change password
│   │   ├── account/page.tsx              # hasPassword
│   │   └── style-guide/…                 # button and divider samples
│   ├── api/auth/[...all]/route.ts        # allow GET /callback/google when enabled
│   └── test-google/authorize/route.ts    # fake Google page (GOOGLE_LOGIN=fake only)
├── components/
│   ├── auth/google-login-button.tsx
│   ├── auth/auth-divider.tsx
│   ├── auth/login-form.tsx, sign-up-form.tsx      # place button + divider
│   └── account/set-password-link-form.tsx
├── lib/
│   ├── auth/auth.ts                      # provider or fake, accountLinking, hooks
│   ├── auth/google-rules.ts              # pure: name, error key, error target
│   ├── auth/google-env.ts                # pure env rules
│   ├── auth/google-hooks.ts              # databaseHooks bodies
│   ├── auth/fake-google.ts               # signed test codes, genericOAuth config
│   ├── auth/throttle.ts, throttle-store.ts
│   ├── email/templates/google-linked.ts
│   └── env.ts                            # GOOGLE_LOGIN*, GOOGLE_LOGIN_ENABLED
└── proxy.ts                              # skip /test-google
messages/en.json, messages/ar.json
tests/
├── unit/google-rules.test.ts, google-env.test.ts, fake-google.test.ts
└── e2e/google-login.spec.ts, google-account-password.spec.ts, helpers/google.ts
```

**Structure Decision**: The existing single Next.js project. Auth logic stays in `src/lib/auth/`
(pure rules beside the Better Auth config), pages and actions beside their routes, components in
`src/components/auth/` and `src/components/account/`.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Google "G" mark instead of a Lucide icon (VII / design system icon rule) | Google's sign-in branding rules require its mark on the button; users recognise it. | A Lucide icon or text only breaks Google's rules and is less recognisable. The mark is a static file with `alt=""`, so no hex colors enter components. |
| Untranslated English text on `/test-google/authorize` (Principle I) | The page stands in for Google's own screens, which the store doesn't translate either; only Playwright and developers see it. | Translating a test fixture adds message keys no customer can reach. The route returns 404 unless `GOOGLE_LOGIN=fake`, and production refuses `fake`, so no customer sees it. |
| Test-only route `/test-google/authorize` in the app | Google's endpoints are fixed and the code exchange runs on the server, so tests need an in-app stand-in to run the real callback, hooks and routes. | Patching server `fetch` is global and fragile; skipping e2e leaves the linking rules (the riskiest part) untested. 404 unless `GOOGLE_LOGIN=fake`, which production refuses. |
