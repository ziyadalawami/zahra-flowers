# Contract: Environment

**Feature**: 021-google-login (FR-006, research R12, R13)

| Variable | Values | Rule |
|----------|--------|------|
| `GOOGLE_LOGIN` | `google`, `fake`, or unset | Unset (or empty) = Google login off: no button, no provider, callback not allowlisted. |
| `GOOGLE_CLIENT_ID` | Google OAuth client id | Required when `GOOGLE_LOGIN=google`. |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | Required when `GOOGLE_LOGIN=google`. Secret, only in env files. |

- `GOOGLE_LOGIN=fake` is refused when `VERCEL_ENV=production`.
- The rules are a pure function `googleEnvIssues(values)` in `src/lib/auth/google-env.ts`, used by
  `env.ts` and `tests/unit/google-env.test.ts`. `env.ts` exports `GOOGLE_LOGIN_ENABLED`.
- `.env.example` lists all three with placeholders and comments.
- `playwright.config.ts` sets `GOOGLE_LOGIN=fake` for the e2e server; CLAUDE.md's e2e section lists
  it with the other required fake settings.

**Google Cloud console** (documented in `quickstart.md`):

- OAuth client type "Web application".
- Authorized redirect URI: `{BETTER_AUTH_URL}/api/auth/callback/google` (one per environment).
- Scopes: `openid`, `email`, `profile` only (no app verification needed for these).
- Consent screen: app name "Zahra", the store's support email, links to the store.
