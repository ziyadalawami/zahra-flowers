# Quickstart: Validating the Shopping Cart

How to prove the feature works end to end. Contracts: [routes.md](./contracts/routes.md),
[ui-cart.md](./contracts/ui-cart.md). Data: [data-model.md](./data-model.md).

## Prerequisites

```bash
docker compose up -d db
npm run db:migrate      # applies the new `cart` migration
npm run db:seed
```

`.env.local` as in CLAUDE.md, with `EMAIL_TRANSPORT=file` for the account scenarios.

## Automated checks

```bash
npm run typecheck
npm run lint
npx vitest run tests/unit/cart-rules.test.ts   # prices, totals, limits, merge
npm run test                                   # all unit tests, incl. messages parity
npx playwright test tests/e2e/cart.spec.ts tests/e2e/cart-account.spec.ts
npm run test:e2e                               # whole suite: 004/005 specs must still pass with the new card layout
```

## Manual walkthrough (390 px and 1280 px, `/en` then `/ar`)

1. **Add from a card**: on `/en/shop`, press "Add to cart" on Blush Rose Posy. The page and scroll
   position stay; a toast names the product with "View cart" and disappears after about 6 s
   (it stays while hovered or focused). The header badge shows 1.
2. **Add from a product page**: open Sunset Tulips, set the quantity to 3, add. Badge shows 4.
   Add it again with 9: the toast says the most you can add is 10, and the line ends at 10.
3. **Cart page**: open the cart. Lines are in the order added, each with photo, name link, unit
   price, quantity and line total; the summary shows the item count and total. Check the total
   by hand against the seed prices.
4. **Change and remove**: increase, decrease (disabled at 1) and type `0`, `11`, `2.5` and `abc`
   (each rejected with "Choose a whole number from 1 to 10"); type `٣` (accepted as 3). Remove a
   line; a toast names it. Remove the last line: the empty state links to the shop, and the
   badge disappears.
5. **Arabic**: repeat steps 1–4 on `/ar`: names in Arabic, Arabic number and currency formatting,
   the layout mirrored, the toast at the bottom inline end on desktop.
6. **Keyboard only**: Tab to a card's add button, press Enter; press F8 to reach the toast; Tab
   through the cart page controls; every control has a spoken name with the product name.
7. **No JavaScript** (DevTools → disable JavaScript): add from a card and from a product page (a
   status line appears under the button); change a quantity and remove a line on the cart page.
8. **Guest cart survives**: add products, close the browser fully, reopen `/en/cart`: still there.
9. **Merge at login**: in a private window, log in to account X, add B × 3 and C × 1, log out.
   As a guest add A × 2 and B × 1, then log in to X: the cart holds A × 2, B × 4, C × 1, and the
   badge shows 7. Repeat with B × 8 in the account and B × 5 as a guest: B ends at 10 and the cart
   page shows the "capped" notice until you press "Dismiss".
10. **Another device**: log in to X in a second browser: the same cart. Change it there and
    reload the first browser: the change shows.
11. **Logout**: log out: the badge disappears and `/en/cart` is empty; log back in: the cart is
    back.
12. **Product removed**: with a product in the cart, delete it from the database (Prisma Studio)
    and open the cart: the line is gone from the lines, total and badge, and a notice says a product is no longer
    available; it stays after a reload until you press "Dismiss".

## Expected results

All automated checks pass, every step above behaves as described in both languages, and the
totals always equal the sum of unit price × quantity with no rounding differences (SC-003).
