# Data Model: Site Foundation

**Feature**: [spec.md](./spec.md) | **Date**: 2026-11-13

This feature uses no database. Everything below is either static configuration in code or a value
stored in the visitor's browser.

## Locale (static configuration)

| Field | Type | Values / Rules |
|-------|------|----------------|
| `code` | string union `'en' \| 'ar'` | The only supported values (FR-009). Validated with `hasLocale`. |
| `direction` | `'ltr' \| 'rtl'` | `en → ltr`, `ar → rtl` (FR-014). |
| Switch label | message key `languageSwitch.label` | The *other* locale's own name, shown on the language switch: "العربية" in `en.json`, "English" in `ar.json`. |

- Defined in `src/i18n/routing.ts` (`routing.locales`, `routing.defaultLocale = 'en'`) and
  `LOCALE_DIRECTIONS` in `src/i18n/locale-config.ts`.
- `defaultLocale` is `en` (FR-011).

## LocalePreference (browser cookie)

| Field | Type | Rules |
|-------|------|-------|
| Cookie name | `NEXT_LOCALE` | Managed by next-intl. |
| Value | `'en' \| 'ar'` | Any other or missing value is ignored, and the visitor gets the default (`en`). |
| Lifetime | 1 year (`LOCALE_COOKIE_MAX_AGE_SECONDS = 31536000`) | Survives closing the browser (US3). |
| Scope | path `/`, `SameSite=Lax` | One device and browser (Assumption). |

**When it changes**:

```text
(no cookie) ──[visitor clicks language switch]──▶ NEXT_LOCALE = <chosen locale>
NEXT_LOCALE = x ──[visitor clicks language switch]──▶ NEXT_LOCALE = <other locale>
NEXT_LOCALE = x ──[visitor opens a shared /<y>/... link]──▶ unchanged (page shown in y)
NEXT_LOCALE = x ──[visitor clears site data]──▶ (no cookie)
```

**How it is read**: only for addresses without a locale prefix (`/`, `/shop`, `/fr/...`). These
are redirected to `/<cookie or en>/...` (see [contracts/routes.md](./contracts/routes.md)). The
browser's `Accept-Language` header is never used (FR-011).

## NavItem (static configuration)

| Field | Type | Rules |
|-------|------|-------|
| `href` | `'/' \| '/shop' \| '/about' \| '/contact'` | Path without the locale prefix; next-intl adds the prefix. |
| `labelKey` | translation key in `nav.*` | Must exist in both message files. |

`NAV_ITEMS` (in `src/lib/nav-items.ts`) is shared by the header, the mobile menu, and the footer
(FR-002, FR-004).

## Messages (translation files)

`messages/en.json` and `messages/ar.json`. Keys are camelCase and grouped by feature (constitution
naming rules). Both files MUST have identical key sets; a unit test enforces this.

| Namespace | Purpose | Example keys |
|-----------|---------|--------------|
| `common` | Brand and shared terms | `storeName`, `skipToContent` |
| `metadata` | Browser tab titles and descriptions | `titleTemplate`, `defaultDescription` |
| `nav` | Navigation labels | `home`, `shop`, `about`, `contact`, `cart`, `login`, `openMenu`, `closeMenu`, `mainNavigation` |
| `languageSwitch` | Language control | `label`, `switchTo` |
| `footer` | Footer | `copyright` (with `{year}`), `footerNavigation` |
| `home`, `shop`, `about`, `contact`, `cart`, `login` | Placeholder pages | `title`, `description`, `body` |
| `notFound` | 404 page | `title`, `description`, `backHome`, `goToShop` |

`languageSwitch.label` holds the *other* language's native name: `en.json` has "العربية" and
`ar.json` has "English".
