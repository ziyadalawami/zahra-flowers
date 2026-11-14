# Implementation Plan: User Authentication (Sign Up, Login, Email Verification, Password Reset)

**Branch**: `002-user-auth` | **Date**: 2026-11-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-user-auth/spec.md`

## Summary

Add customer accounts using **Better Auth** on **PostgreSQL through Prisma**. These are the
project's first database and email features.

**Forms and actions**

- Five localized pages: sign up, log in, forgot password, reset password and verify email.
- Each form submits to a Server Action that does three things: validates the input with Zod,
  applies our own throttling, and calls `auth.api.*` on the server.
- The public `/api/auth` route answers only get-session and sign-out (research R2).

**Links and email**

- Verification links (24 hours) and reset links (1 hour) open our own localized pages, with the
  token in the path, so it survives a language switch.
- Only the newest link of each kind works.
- A completed reset ends every session and sends a "password changed" email.
- Emails are plain HTML/text templates built from `emails.*` messages, in the language of the
  page where the request was made.
- Emails are sent through Resend's HTTP API. A console or file transport replaces Resend for
  development and e2e tests.

**Throttling**

- Login: a device is blocked after 5 failures in 15 minutes, and an email address after 20 failures
  in an hour.
- Emails: one per address every 60 seconds.
- Both rules are kept in one hashed-key table, with unit-tested decision functions.

**Header**

- The header login link becomes a client `HeaderAccount` component. It shows the login link or
  an account menu with the user's name, email and "Log out".
- The session is read on the client, so every existing page stays statically rendered
  (research R3).

## Technical Context

**Language/Version**: TypeScript 5 (`strict`), React 19.3, Next.js 16.4.6 (App Router), Node.js 24

**Primary Dependencies**:

- Existing: Next.js, next-intl 4, Tailwind 4.
- **New runtime dependencies:**
  - `better-auth`: auth, sessions and password hashing.
  - `@prisma/client` and `@prisma/adapter-pg`: database access, as the constitution requires.
  - `zod`: server validation, as the constitution requires.
  - `server-only`: a build-time guard (no runtime code) that stops server modules holding
    secrets or database access from being bundled into client code.
- **New dev dependencies:** `prisma` (the CLI and migrations); `pg` and `@types/pg`, used only by
  the e2e helpers to arrange and check database state with parameterized SQL (the app itself
  reaches `pg` only through `@prisma/adapter-pg`).
- Research R1, R4, R10 and R13 justify each one. No email SDK and no template library are added.

**Storage**: PostgreSQL. Neon on Vercel in production; Postgres 17 in Docker locally and for
e2e tests. Tables: `users`, `sessions`, `accounts`, `verifications`, `auth_throttle_events`
([data-model.md](./data-model.md)).

**Testing**:

- Vitest unit tests for the pure auth and email modules.
- Playwright e2e tests against a production build, with a real database and the file email
  transport.
- The existing guard tests (message parity, physical-direction classes, no-literal lint) still
  apply.

**Target Platform**: Vercel (Node.js runtime for the Server Actions and the auth route);
current mobile and desktop browsers.

**Project Type**: Web application. It is one Next.js project, with server and client code
together.

**Performance Goals**:

- Login completes in under 30 seconds of user time (SC-003). Server actions respond in about
  1 second or less, excluding the email provider.
- 95% of emails are delivered within 1 minute (SC-002). This depends on Resend and a verified
  domain.
- Existing pages stay statically rendered, so the < 1 s language switch from feature 001 still
  holds.

**Constraints**:

- No custom password hashing or session code (constitution VI).
- No text in JSX; both message files stay in sync.
- Logical CSS only, so layouts work at 320px in both directions.
- Every auth form must be fully usable with the keyboard alone.
- Pages must not reveal which emails have accounts, except the sign-up "email already used"
  message.

**Scale/Scope**:

- 5 new pages × 2 locales, 5 Server Actions, 3 email templates and 5 database tables.
- About 90 new translation keys per locale.
- Sized for a small store with thousands of accounts, not millions.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this plan complies | Status |
|-----------|------------------------|--------|
| I. Bilingual by Default | All page text, errors, and email subjects and bodies come from `messages/{en,ar}.json`. The new `auth.*`, `accountMenu.*` and `emails.*` namespaces are checked by the parity test. Emails set `lang`/`dir` and use `text-align: start`. Email inputs are `dir="ltr"`, so addresses display correctly. Countdowns and minutes use ICU plural/number formatting. Email links carry the locale (FR-033). | ✅ |
| II. Type Safety & Server-Side Validation | Every Server Action validates `FormData` with Zod schemas (`src/lib/auth/schemas.ts`), and types are derived with `z.infer`. Environment variables are validated with Zod at startup. Tokens and `next` are validated on the server. There is no `any`; Better Auth error codes are narrowed from `unknown`. No money is involved. | ✅ |
| III. Mobile-First, Clear UX | Single-column forms built mobile-first. Every submit button has a pending state, and double submits are blocked. The header shows a placeholder while the session loads, so the layout doesn't shift. Every FR-027 error has a translated message with a next step. Errors use `role="alert"` with focus, fields use `aria-invalid`/`aria-describedby`, and the account menu works with the keyboard. | ✅ |
| IV. Tested Commerce Logic | There's no commerce logic here. The security-relevant rules (throttling, return-path safety, the newest-token check, validation) are pure functions in `src/lib/auth/` with unit tests. Every flow has an e2e test. | ✅ |
| V. Extensible Scope, YAGNI | No Google login, profile, roles, "remember me" or protected pages. The account menu holds only name, email and log out, and later features add their own entries. Better Auth's `account` table is the extension point for a future social login, and nothing is built for it now. No `cookieCache`, Redis or React Email. | ✅ |
| VI. Secure by Default | An established library (Better Auth) handles hashing and sessions. Secrets live only in environment variables (`.env*` is git-ignored, and `.env.example` gets placeholders). Session cookies are HttpOnly, Secure and SameSite=Lax. The HTTP auth surface is an allowlist (R2). Return paths are checked so they can't redirect off-site (R12). Throttle data stores only HMAC hashes. Token pages send no referrer. Database access goes only through Prisma. There are no protected routes yet, and later features must check the session on the server. | ✅ |
| Tech stack & naming | Prisma models are PascalCase, with snake_case tables via `@@map`. Files are kebab-case, constants UPPER_SNAKE (`LOGIN_DEVICE_LIMIT`), and message keys camelCase. Migrations are committed, and configuration comes only from environment variables. | ✅ |

**Post-design re-check (after Phase 1)**: ✅ All gates pass.

- The four new runtime dependencies are all named by the constitution's stack (Prisma, Zod, an
  auth library) or are Prisma's required PostgreSQL adapter.
- Moving the header login link into a Client Component follows the constitution's "Client
  Components only for interactivity". The account menu is a disclosure, and the session-dependent
  rendering keeps pages static.
- No violations, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/002-user-auth/
├── plan.md              # This file
├── research.md          # Phase 0 decisions (R1–R15)
├── data-model.md        # User, Session, Account, Verification, AuthThrottleEvent, validation, namespaces
├── quickstart.md        # Setup, automated checks, manual walkthrough, deploy notes
├── contracts/
│   ├── routes.md        # Pages, Server Actions, /api/auth allowlist, cookies
│   ├── ui-auth.md       # Forms, error messages, header account menu
│   └── emails.md        # Templates, links, delivery and test outbox
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks
```

### Source Code (repository root)

New files are marked `+`, changed files `~`, and removed files `−`.

```text
prisma/
+ ├── schema.prisma                         # User, Session, Account, Verification, AuthThrottleEvent
+ └── migrations/                           # committed
+ prisma.config.ts
+ docker-compose.yml                        # db: postgres:17 for local + e2e
~ .env.example                              # R11 variables with placeholders
~ .gitignore                                # .outbox/
~ package.json                              # deps; scripts: db:migrate, postinstall prisma generate, vercel-build

messages/
~ ├── en.json                               # + auth.*, accountMenu.*, emails.*; − login placeholder
~ └── ar.json

src/
├── app/
│   ├── api/auth/[...all]/route.ts       +  # allowlist: GET get-session (body trimmed to contract), POST sign-out (R2)
│   └── [locale]/
│       ├── error.tsx                    +  # translated error boundary with retry (constitution III)
│       ├── login/page.tsx               −  # replaced by (auth)/login
│       └── (auth)/
+           ├── layout.tsx                  # centred max-w-md container (no new providers)
+           ├── loading.tsx                 # translated loading state for per-request pages
+           ├── resend-verification-actions.ts  # resend action, used by signup, login and verify-email
+           ├── signup/{page.tsx,actions.ts}
+           ├── login/{page.tsx,actions.ts}
+           ├── forgot-password/{page.tsx,actions.ts}
+           ├── reset-password/[token]/{page.tsx,actions.ts}
+           └── verify-email/[token]/page.tsx
├── components/
│   ├── auth/
+   │   ├── sign-up-form.tsx                # client: useActionState, success panel
+   │   ├── login-form.tsx                  # client: refetch session + router.replace
+   │   ├── forgot-password-form.tsx
+   │   ├── reset-password-form.tsx
+   │   ├── resend-verification-form.tsx    # countdown on resendTooSoon
+   │   ├── password-field.tsx              # client: show/hide toggle
+   │   ├── form-field.tsx                  # label + input + error wiring
+   │   ├── form-alert.tsx                  # role=alert, focus on change
+   │   ├── auth-panel.tsx                  # heading + body + actions for result/status panels
+   │   └── submit-button.tsx               # useFormStatus pending state
│   └── layout/
~       ├── site-header.tsx                 # loginLink → <HeaderAccount variant="inline|panel" />
+       ├── header-account.tsx              # client: useSession, placeholder/login link/menu (R3)
+       └── account-menu.tsx                # client: menu button + panel, logout
├── lib/
│   ├── auth/
+   │   ├── action-state.ts                 # ActionState type shared by actions and forms
+   │   ├── auth.ts                         # betterAuth({...}) server config (server-only)
+   │   ├── auth-client.ts                  # createAuthClient for useSession/signOut
+   │   ├── email-context.ts                # AsyncLocalStorage locale + send-failure flag (R5)
+   │   ├── schemas.ts                      # Zod schemas (R10)
+   │   ├── throttle.ts                     # pure decisions (R6)
+   │   ├── throttle-store.ts               # Prisma reads/writes + HMAC keys
+   │   ├── safe-return-path.ts             # (R12)
+   │   ├── verify.ts                       # verifyEmailToken: signature check first, then newest-token check + result kinds (R7)
+   │   ├── error-mapping.ts                # Better Auth error code → AuthErrorKey (R9)
+   │   └── session.ts                      # getSession() for server pages (redirect logged-in users)
│   ├── email/
+   │   ├── send-email.ts                   # transport switch: resend | log | file (R4)
+   │   ├── render.ts                       # shared HTML/text shell, escapeHtml, createTranslator
+   │   └── templates/{verification,password-reset,password-changed}.ts
+   ├── db.ts                               # PrismaClient singleton with pg adapter
+   ├── env.ts                              # Zod-validated env (R11)
~   └── page-metadata.ts                    # optional { noIndex, noReferrer }
~ ├── proxy.ts                              # unchanged logic; comment that session cookie passes through
~ └── types/next-intl.d.ts                  # picks up new keys automatically (no change expected)

tests/
├── unit/
+   ├── auth-schemas.test.ts
+   ├── throttle.test.ts
+   ├── safe-return-path.test.ts
+   ├── verify-token.test.ts
+   └── email-templates.test.ts
└── e2e/
+   ├── global-setup.ts                     # prisma migrate deploy; empty .outbox/
+   ├── helpers/{outbox.ts,users.ts}        # read newest email; unique emails; random X-Forwarded-For; db helper
+   ├── sign-up.spec.ts                     # US1
+   ├── login.spec.ts                       # US2, FR-013/014/016/018
+   ├── logout.spec.ts                      # US3 incl. back button, two contexts
+   ├── password-reset.spec.ts              # US4 incl. sessions revoked, changed email
+   ├── resend-verification.spec.ts         # US5, 60 s limit, newest-link-only
+   ├── throttling.spec.ts                  # FR-015 device + email limits
+   └── auth-i18n.spec.ts                   # Arabic pages/emails RTL, token survives switch, 3 widths
~ playwright.config.ts                      # webServer env EMAIL_TRANSPORT=file; globalSetup migrate
```

**Structure Decision**:

- This stays a single Next.js project at the repository root, as in feature 001.
- **Pages:** the auth pages live in an `(auth)` route group under `src/app/[locale]`. The group
  shares a narrow centred layout without changing the URLs.
- **Business logic:** framework-independent logic sits in `src/lib/auth/` and `src/lib/email/`, so
  it can be unit-tested (constitution IV pattern).
- **Database:** `prisma/` is added at the root. It is the start of the database layer that later
  catalog and order features will extend.

## Complexity Tracking

No constitution violations to justify.
