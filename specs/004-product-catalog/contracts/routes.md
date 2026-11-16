# Route Contract: Product Catalog

All routes exist for both locales (`en`, `ar`). `{locale}` is always present in the URL.

| Path | Shows | Rendering | Robots | In nav |
|------|-------|-----------|--------|--------|
| `/{locale}/shop` | All products, "all" marked current | Static, revalidated every 300 s | index | yes (existing "Shop") |
| `/{locale}/shop/{categorySlug}` | Products of one category | Static per category, revalidated every 300 s | index | no (reached from the shop page) |
| `/{locale}/products/{productSlug}` | Product detail | Static per product, revalidated every 300 s; a slug unknown at build time is rendered on first visit | index | no |

`categorySlug` is one of `bouquets`, `single-flowers`, `plants`, `gift-boxes`.

## Responses

| Case | Result |
|------|--------|
| Known category or product | 200 |
| Unknown `categorySlug` or `productSlug` | 404 with the translated not-found page (FR-020) |
| Slug with characters outside `[a-z0-9-]` or longer than 80 characters | 404 without querying the database |
| Database fault while regenerating | The last good page keeps being served |
| Database fault on a first render | Translated error page with "retry" (existing `error.tsx`) |

Route params are validated on the server before use (constitution Principle II).

## Metadata (FR-021)

Built with `buildPageMetadata`, so each page has hreflang alternates for `en` and `ar`.

| Route | Title | Description | Preview image |
|-------|-------|-------------|---------------|
| `/shop` | `shop.title` | `shop.description` | none |
| `/shop/{categorySlug}` | Category name in the page's language | `shop.categoryDescription` with the category name | none |
| `/products/{productSlug}` | Product name in the page's language | First 160 characters of the description, cut at a word boundary | Main photo (`og:image`, absolute URL, with its alt text) |

The locale layout sets `metadataBase` from `BETTER_AUTH_URL` so preview image URLs are absolute.

## Navigation

- The header "Shop" item is marked current (`aria-current="page"`) on `/shop`, `/shop/*`, and
  `/products/*`.
- The language switch keeps the visitor on the same category or product (same path, other
  locale).
- All links use `Link` from `@/i18n/navigation`.

## No new endpoints

This feature adds no API route and no Server Action. The auth allowlist in
`src/app/api/auth/[...all]/route.ts` is unchanged.

## Static files

Product photos are served from `/images/products/{productSlug}-{position}.jpg` (from
`public/`). The proxy matcher skips paths containing a dot, so these are never locale-prefixed.
