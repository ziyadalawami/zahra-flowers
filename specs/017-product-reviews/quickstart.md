# Quickstart: Product Reviews with Customer Photos

**Feature**: [spec.md](./spec.md) | **Contracts**: [contracts/](./contracts/)

## Setup

```bash
docker compose up -d db
npm run db:migrate        # adds the review tables, enums and products.rating_count/rating_sum
npm run db:seed           # unchanged; no sample reviews are seeded
npm run dev
```

You need three accounts: **A** (customer with a Delivered order), **B** (customer whose order is
still Pending) and **S** (staff, `npm run admin:grant -- s@example.com`). Place an order for one
product with A and B, then as S set A's order to Delivered in `/admin/orders/{n}`.

## Scenarios

1. **Write (US1)**: as A, open the product page. The reviews section shows "Write a review". Submit
   4 stars, 20+ characters and two photos. You land on `/en/reviews` with the "submitted" notice
   and the review "Awaiting approval". The product's card and page show no rating yet. Repeat in
   `/ar/...` for another delivered product.
2. **Not eligible (FR-001)**: as B, the product page shows only the note; opening
   `/en/reviews/{slug}` shows the explanation. As a guest, the section shows the login note;
   `/en/reviews` redirects to log in with the reviews note.
3. **Validation**: submit without a rating, with 5 characters, with a 5th photo and with a `.gif`;
   each shows its translated field error and keeps the text.
4. **Moderate (US2)**: as S, `/en/admin` shows "1 review awaiting approval". In
   `/en/admin/reviews/{id}`, approve one photo, reject the other, publish. On the product page
   (after a reload) the card and page show "4.0" from 1 review, the review shows one photo, and
   the rejected photo's URL returns 404 in a private window but loads for A.
5. **Summary maths (FR-018)**: add published reviews of 5 and 4 stars from other eligible
   accounts: the summary shows 4.3 from 3 reviews; a fourth review left awaiting doesn't count.
6. **Search engines (SC-008)**: view the product page source: one `application/ld+json` block
   whose `aggregateRating` matches the visible average and count; a product without published
   reviews has no `aggregateRating`. Check it with a rich-results validator.
7. **Edit and delete (US4)**: as A, edit the published review in `/en/reviews`: it returns to
   "Awaiting approval" and disappears from the product page and summary. Delete it after the
   confirmation step: the summary is recalculated.
8. **Take down and stale decision**: open the same awaiting review in two staff tabs; publish in
   one, reject in the other → "This review has already changed". Take the published review down
   with a reason; A sees "Not published" with that reason.
9. **Limit (FR-009a)**: save edits 10 times within an hour; the 11th shows "try again later" and
   keeps the text.
10. **No JavaScript**: with scripts disabled, write a review with one small photo, delete one, and
    publish one as staff.

## Automated checks

```bash
npm run typecheck && npm run lint
npx vitest run tests/unit/review-rules.test.ts tests/unit/review-status.test.ts \
  tests/unit/review-photo-rules.test.ts tests/unit/review-json-ld.test.ts
npm run test
npx playwright test tests/e2e/reviews.spec.ts tests/e2e/reviews-moderation.spec.ts \
  tests/e2e/reviews-no-js.spec.ts tests/e2e/reviews-limits.spec.ts
npm run test:e2e
```

## Notes

- Without JavaScript on Vercel, all photos together must stay under about 4 MB (the platform's
  request cap); with JavaScript the browser shrinks them first (research R8).
- Review changes reach cached pages on the next visit after staff act; at most 5 minutes in the
  worst case (research R3).
