# Quickstart: Wishlist

**Feature**: [spec.md](./spec.md) | **Contracts**: [contracts/](./contracts/)

## Setup

```bash
docker compose up -d db
npm run db:migrate      # applies the new wishlist_items migration
npm run db:seed         # sample products, if the store has none
npm run dev
```

You need a verified customer account. Sign up at `/en/signup`; with `EMAIL_TRANSPORT=log`, the
verification link is printed in the server console.

## Automated checks

```bash
npm run typecheck && npm run lint && npm run test
npx vitest run tests/unit/wishlist-rules.test.ts
npx playwright test tests/e2e/wishlist.spec.ts tests/e2e/wishlist-no-js.spec.ts
npx playwright test --project=catalog-mutating tests/e2e/wishlist-limits.spec.ts
```

Before running e2e against a dev server, read CLAUDE.md "Commands". Free port 3000 afterwards.

## Manual validation

| # | Scenario | Steps | Expected |
|---|----------|-------|----------|
| 1 | Save from a card (US1) | Log in, open `/en/shop`, press a card's heart | It fills in, a notice says it was saved, and the page doesn't move |
| 2 | State agrees everywhere (FR-003, SC-005) | Open that product's page, then `/ar/shop`, then a second browser logged in as the same user | The heart is filled everywhere |
| 3 | Unsave | Press the filled heart | It becomes an outline, with a "removed" notice |
| 4 | Guest flow (US2, SC-003) | Log out, open `/en/shop?color=pink&sort=price-asc`, press a heart | You land on the login page with the wishlist note. After logging in you're back on the same URL, and the heart is filled |
| 5 | Page guard (FR-009) | As a guest, open `/en/wishlist` | You're sent to the login page, then to `/en/wishlist` after logging in |
| 6 | Wishlist page (US3) | Account menu, then "My wishlist" | The saved products are listed newest first, with their prices and the count |
| 7 | Move to cart (FR-012) | Press "Move to cart" on an in-stock product | The header cart count rises by 1, the product leaves the list, and the notice has "View cart" |
| 8 | Refused move (FR-013) | Put 10 of a product in the cart, save it, then press "Move to cart" | A message says the limit was reached, and the product stays in both places unchanged |
| 9 | Sold out (FR-014) | In the admin panel set a saved product's stock to 0, then reload `/en/wishlist` | It shows "Out of stock", and "Move to cart" is disabled |
| 10 | Deleted product (FR-020) | Delete a saved product in the admin panel | It disappears from the list and the count |
| 11 | Empty state (FR-017) | Remove everything | The empty message and the shop link appear |
| 12 | No JavaScript (FR-006) | Disable JavaScript and repeat 1, 3, 4, 7 | Each works through a page reload, with an inline status line |
| 13 | Arabic and RTL (FR-026) | Repeat 1, 6 and 7 on `/ar/...` | The heart sits in the top-left photo corner, the text is in Arabic, and prices are formatted for Arabic |
| 14 | Keyboard and screen reader (FR-005) | Tab to a heart | The name includes the product, and the pressed state is announced |
| 15 | Static pages (FR-025, SC-007) | Run `npm run build` | The shop, category and product routes are still listed as static or ISR, not dynamic |
