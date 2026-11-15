# Quickstart: Validate the Product Catalog

Details of what each page must show are in [contracts/ui-catalog.md](./contracts/ui-catalog.md)
and [contracts/routes.md](./contracts/routes.md); the tables are in
[data-model.md](./data-model.md).

## Prerequisites

```bash
docker compose up -d db
npm ci
npm run db:migrate     # applies the catalog migration
npm run db:seed        # loads the four categories and the sample products
```

`STORE_CURRENCY` is optional in `.env.local`; without it prices are in US dollars.

## Automated checks

```bash
npm run typecheck
npm run lint
npm run test        # adds money, lifespan, product-schema and catalog-seed tests
npm run test:e2e    # adds shop.spec.ts and product.spec.ts; migrates, seeds, builds, then runs
```

The database must be running for `npm run build` and `npm run test:e2e`, because the shop pages
are prerendered from it.

## Manual walkthrough

1. `npm run dev`, open `http://localhost:3000/en/shop`.
   - At least 12 cards, each with a photo, a name, and a price like `$65.00`.
   - Category row: All, Bouquets, Single flowers, Plants, Gift boxes; "All" is marked current.
2. Choose "Plants": the address becomes `/en/shop/plants`, only plants are listed, "Plants" is
   marked current. Reload the address: same view. Choose "All": everything is back.
3. Hover a card with a mouse: the photo changes to the second photo and back, and nothing
   moves. Tab to a card: same change, with a focus ring.
4. DevTools device mode (touch, 360 px): no photo change on tap, one tap opens the product, no
   sideways scroll. In the Network panel the `-2.jpg` photos are not requested.
5. Open a product. Name, price (same as on its card), category link, description, at least two
   photos, and the four flower facts in the order scent, meaning, care tips, how long it lasts.
   - Select each thumbnail with the mouse and with the keyboard; the large photo changes.
   - Press "Add to cart": a line says ordering isn't available yet. Open `/en/cart`: unchanged.
   - Select the category link: the shop opens on that category.
6. Use the language switch on a product page: the same product opens under `/ar/products/...`,
   fully in Arabic, right-to-left, with the price formatted for Arabic. Repeat steps 1 to 5
   under `/ar`.
7. Open `/en/shop/nothing` and `/en/products/nothing`: translated 404 page with a link to the
   shop.
8. DevTools → Rendering → `prefers-reduced-motion: reduce`: the card photo changes without a
   fade.
9. Run `npm run db:seed` again, then count products (for example in `npx prisma studio`): the
   number is unchanged.
10. Set `STORE_CURRENCY=EUR` in `.env.local`, restart `npm run dev`: every price shows in euros
    on cards and product pages. Remove it again.
11. Open `/en/style-guide` and `/ar/style-guide`: the product card and flower info samples look
    right in both directions.
12. View the source of a product page: there is an `og:image` meta tag with an absolute URL to
    the main photo.
13. Review `src/assets/images/CREDITS.md`: every product photo has a row with its source,
    license, and any rule it falls short of; look through `public/images/products/` and confirm
    no photo shows a person, hand, or face.
14. Error page: with `npm run dev` running, stop the database (`docker compose stop db`) and open
    a product page: the translated error page appears with a "retry" button and no technical
    detail. Start the database again (`docker compose start db`) and press retry: the page loads.
15. Performance (SC-007): `npm run build && npm run start`, then run Lighthouse (mobile) on
    `/en/shop` and one product page: Largest Contentful Paint at most 2.5 s, Cumulative Layout
    Shift at most 0.1.

## Deployed databases

Deployments do not load the sample products. After the first deploy, run `npm run db:seed` once
with `DATABASE_URL` pointing at that database; the shop shows the products within five minutes.
