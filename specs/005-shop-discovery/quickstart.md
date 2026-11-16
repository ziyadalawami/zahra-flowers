# Quickstart: Shop Discovery

How to prove the feature works end to end. Contracts: [routes](./contracts/routes.md),
[UI](./contracts/ui-discovery.md). Data: [data-model.md](./data-model.md).

## Setup

```bash
docker compose up -d db
npm run db:migrate      # applies the `discovery` migration
npm run db:seed         # writes occasions, colors, occasion links and featured marks
npm run dev             # or: npm run build && npm run start
```

## Automated checks (all must pass before merging)

```bash
npm run typecheck
npm run lint
npm run test            # includes search-text, shop-query, money, catalog-seed and content-rules
npm run test:e2e        # includes occasions, search, filters and home specs, with axe checks
```

Focused runs:

```bash
npx vitest run tests/unit/shop-query.test.ts tests/unit/search-text.test.ts
npx playwright test tests/e2e/filters.spec.ts tests/e2e/search.spec.ts
```

## Manual walkthrough

Do each step on `/en` and `/ar`, at a 390 px width and at 1280 px.

1. **Occasions (Story 1)**
   - Open `/en`. The header shows Home, Shop, Occasions, About, Contact.
   - Open Occasions. A large flower photo opens the page, then eight tiles in order, each with an
     illustration and a name. Each occasion page opens with a large photo of its first product.
   - Open "Thank you". Its products include `tulip-carnival`, which also appears under
     "Congratulations". "Occasions" stays marked as the current section.
   - Switch language: you stay on the same occasion page.
   - `/en/occasions/birthday` shows the translated 404 page with status 404.
2. **Search (Story 2)**
   - Desktop: type `tulip` in the header and press Enter. You land on `/en/shop?q=tulip`, which
     shows the count and only tulip products, and the box keeps `tulip`.
   - On `/ar`, search `توليب` and then `التوليب`; both find the same products.
   - Search `zzz`: the no-results message repeats the query and offers "Clear all".
   - Phone width: tap the search icon, type and submit.
3. **Filters (Story 3)**
   - Desktop: on `/en/shop`, tick "Pink". The grid updates without a full reload, and the
     address gains `color=pink`.
   - Tick "Anniversary" and set a highest price of `100`. Only products matching all of these
     remain.
   - Remove one chip; then press "Clear all".
   - Use Back and Forward: they step through the filter states.
   - Open `/en/shop/plants?color=green`: the category stays fixed and the color filter applies.
   - On `/ar/shop`, type `١٠٠` as the highest price; it works like `100`. Type `abc`: the field
     shows the "whole amounts only" hint, and the other filters still apply.
   - Phone: open "Filters" and tick a color. The page behind does not change, and the button
     reads "Show N products". Press Escape, and nothing is applied. Reopen, tick again and press
     "Show N products": the panel closes, the results update, and focus returns to "Filters".
4. **Without JavaScript**
   - Disable JavaScript in DevTools, then repeat a search, two filters, the phone "Filters"
     disclosure with "Apply", and "Clear all". The results are correct.
5. **Home (Story 4)**
   - `/en` shows the slider, then four featured bouquets, then eight occasion tiles, each with
     its "view all" link.
   - No slide text mentions birthdays in either language.
6. **Search engines**
   - The source of `/en/shop?color=pink` has `noindex, follow` and a canonical link to `/en/shop`.
   - `/en/occasions/sympathy` is indexable and has hreflang links.

## Production note

Run `npm run db:seed` against production once after deploying this feature (CLAUDE.md), so the
occasions, colors and featured marks exist. Until it runs, every product has the migration's
placeholder color and the occasion pages are empty.
