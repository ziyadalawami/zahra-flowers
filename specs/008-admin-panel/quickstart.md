# Quickstart: Validating the Admin Panel

**Feature**: `008-admin-panel` | **Contracts**: [contracts/routes.md](./contracts/routes.md),
[contracts/ui-admin.md](./contracts/ui-admin.md) | **Data**: [data-model.md](./data-model.md)

## Prerequisites

```bash
docker compose up -d db
npm install                 # sharp is now a direct dependency (R5)
npm run db:migrate          # applies occasion_new_home, then admin_panel
npm run db:seed             # empty store: full sample data; otherwise categories/occasions only
```

No new environment variables. `STORE_CURRENCY` sets the price's decimal places (R9).

To **reset a development catalog** to the sample products (the seed no longer overwrites, R15),
empty the products table and seed again. This keeps orders, and their lines lose their product
link, which they handle:

```bash
docker compose exec db psql -U flower -d flower_store -c "DELETE FROM products;"
npm run db:seed
```

## 1. Create the first admin (US1-1, US1-2)

1. Sign up at `/en/sign-up` and verify the email (the link appears in the dev console with
   `EMAIL_TRANSPORT=log`).
2. Run `npm run admin:grant -- you@example.com`. Expect `Admin role granted to user …` and exit
   code 0. Run it again: it reports "already an admin".
3. Run `npm run admin:grant -- nobody@example.com`. Expect "No account with that email." and exit
   code 1.

## 2. Access (US1, SC-001)

| Check | Expected |
|-------|----------|
| Logged out, open `/ar/admin/orders` | Login page with the admin note. After logging in as the admin, you're back at `/ar/admin/orders`. |
| As a customer, open `/en/admin` | Redirected to `/en`. No "Admin panel" link in the account menu. |
| As the admin, the account menu | Shows "Admin panel" |
| Age the admin's session: `UPDATE sessions SET created_at = now() - interval '13 hours' WHERE user_id = '<id>';`, then reload `/en/admin` | Login page with the "log in again" note. The storefront and cart still work with the old session. |
| `npm run admin:revoke -- you@example.com`, then reload an admin page | Redirected home |

## 3. Orders (US2, SC-002, SC-008)

1. As two customers, place orders (one customer at the 5-pending limit).
2. `/en/admin/orders`: newest first, 25 per page. Filter by Pending. Search `k7mq-4tgd`-style
   numbers in lower case, with `O`/`I`/`L` in place of `0`/`1`.
3. Open an order: lines, total, recipient, phone, address, notes, gift message, and the
   customer's name and email.
4. Choose Delivered → confirm. You see the success message and a history entry with your name. The
   customer's `/en/orders/{number}` shows Delivered, and the limited customer can check out again.
5. Open the same order in two tabs, change it in one, then try in the other. The second tab shows
   the "stale" message with the current status, and nothing changes.

## 4. Products (US3–US5, SC-003–SC-006)

1. **Edit**: change the Arabic name, the price to `٤٥٫٥٠`, the occasions and the second photo of a
   product → Save. `/ar/products/{slug}`, its category, the occasion pages and search show it on
   the next visit. An existing order with that product keeps its old price.
2. **Invalid input**: empty Arabic name, price `0`, care tips with 3 English and 2 Arabic, lifespan
   7–3. Expect field errors, focus on the first, and everything typed kept.
3. **Add**: Add product, then upload a square JPEG, a landscape PNG (≥ 1250 × 1000) and a WebP.
   The previews are 4:5 with the centre kept. Move the third photo to first, fill alt text, save.
   The product is last in `/en/shop` and can be added to the cart and ordered.
4. **Bad photos**: a GIF, a 12 MB JPEG and a 700 × 900 PNG are each refused with the translated
   type and size message, and the form stays as it was.
5. **Delete**: with the product in a guest cart and in a past order, choose Delete → confirm. Its
   page is 404, the shop and search no longer show it, the cart shows the "no longer available"
   notice, and the order still lists the line.
6. **Stale save**: open a product in two tabs and save both. The second save is refused with the
   reload message.

## 5. Categories and occasions (US6)

Change a category's Arabic name and an occasion's English description. Both show in the shop
filters, the occasion pages and the home page on the next visit. Empty names are refused, and so is
an occasion named "Christmas" (`religiousOccasion`). There are no add, delete or reorder controls.

## 6. Without JavaScript (spec Edge Cases)

Disable JavaScript and repeat in short:
- edit and save a product;
- upload one photo with "Upload photo" (typed fields are kept);
- set the photo order with the number fields;
- delete with the two-step confirmation;
- change an order's status.

**Hosting limit (R6)**: on Vercel without JavaScript, photos over about 4 MB are refused by the
platform before the app sees them, and the form's hint says so. With JavaScript, photos up to
10 MB work.

## 7. Seed after admin edits (FR-029)

After step 4, run `npm run db:seed`. It reports that sample products were skipped. Your edits,
the deleted product and the new product are unchanged, and edited category text stays.

## 8. Automated checks

```bash
npm run typecheck && npm run lint && npm run test
npx vitest run tests/unit/money-input.test.ts tests/unit/product-input.test.ts tests/unit/admin-access.test.ts
npx playwright test tests/e2e/admin-access.spec.ts tests/e2e/admin-orders.spec.ts
npm run test:e2e            # includes the serial catalog-mutating project (admin products)
```

Every admin page is checked with axe in `/en` and `/ar` (SC-007), and reviewed by eye at 360 px in
both directions.
