# Implementation Plan: Product Reviews with Customer Photos

**Branch**: `017-product-reviews` | **Date**: 2026-11-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/017-product-reviews/spec.md`

## Summary

Customers with a Delivered order containing a product write one review of it: 1–5 stars, 10–2,000
characters and up to 4 photos. Every new or edited review waits for staff approval. Staff publish,
reject or take down reviews in the admin panel and approve or reject each photo. Product cards and
product pages show the average rating and count of published reviews, and product pages list the
reviews and describe them to search engines.

Approach:
- **Storage**: four new tables (`reviews`, `review_photos`, `review_moderation_events`,
  `review_submissions`) and two counter columns on `products` (`rating_count`, `rating_sum`),
  recomputed inside every transaction that changes what is published (research R1, R2).
- **Static pages stay static**: ratings reach every card through the product row; published
  reviews are rendered into the prerendered product page; changes use the existing
  `revalidateCatalog()` (R3, R4). The viewer's own state ("Write a review", their pending review)
  comes from a small private API read after hydration, like the wishlist hearts (R5).
- **Photos**: processed with `sharp` like admin photos (metadata stripped, size checks), stored
  in the database with a thumbnail, and served by a new media route that only shows approved
  photos of published reviews to the public (R6, R8).
- **Moderation**: `/admin/reviews` with a single guarded transaction per decision, version checks
  and a decision history (R10).
- **Rules** (eligibility, summary maths, statuses, the hourly limit, display names) are pure,
  unit-tested functions (R2, R11, R12).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (Server Actions, route handlers, `unstable_cache`,
`updateTag`), next-intl ^4.15.1, Prisma 7.10, Better Auth 1.7.23 (session reads only), Zod 4,
`sharp` 0.35.5, shadcn/ui (adds the `Dialog` component, built on the existing `radix-ui`
package), lucide-react. **No new dependencies.**

**Storage**: PostgreSQL 17. One migration: 4 tables, 4 enums, 2 columns on `products`, CHECK
constraints added by hand ([data-model.md](./data-model.md)). Photos are `bytea` columns, as for
admin photos (008 R4).

**Testing**:
- **Vitest**: `review-rules.test.ts`, `review-status.test.ts`, `review-photo-rules.test.ts`,
  `review-json-ld.test.ts`.
- **Playwright**: `reviews.spec.ts`, `reviews-moderation.spec.ts`, `reviews-no-js.spec.ts`,
  `reviews-limits.spec.ts`, all in the serial `catalog-mutating` project (they change ratings that
  listing specs see).

**Target Platform**: Vercel (Node runtime), modern browsers, phones first.

**Project Type**: Web application (single Next.js project).

**Performance Goals**:
- Shop, category, occasion, home and product pages keep their static/ISR rendering; cards get two
  extra integer columns and no extra query (FR-023, SC-007).
- The product page renders at most 10 reviews and thumbnails ≤ 480 px; full photos load only when
  opened.
- Logged-in visitors make one small no-store read per product page (`/api/reviews/status`).

**Constraints**:
- Nothing unapproved is ever public: review text through queries that filter on `PUBLISHED`,
  photos through the checked media route (FR-028, SC-003).
- Every action works without JavaScript; no `.bind()` on Server Actions in client components.
- The user id is never taken from a form; eligibility is re-checked on every save.
- Text in both languages, RTL-safe stars and layout; reviews shown as written with `dir="auto"`.
- Pages that read a customer's orders call `sweepOverduePayments` first.
- Vercel caps request bodies at 4.5 MB (no-JavaScript photo uploads, R8).

**Scale/Scope**:
- At most 1 review per customer per product, 4 photos per review, 10 saves per customer per hour.
- 5 new pages (`/reviews`, `/reviews/{slug}`, `/products/{slug}/reviews`, `/admin/reviews`,
  `/admin/reviews/{id}`), 1 API route, 1 media route, 3 Server Actions.
- About 18 new components, changes to the product card, product page, order page, account menu,
  admin nav and overview, login reasons.
- About 95 message keys per language.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | Every string in both message files ([contracts/ui-reviews.md](./contracts/ui-reviews.md)), ICU plurals for counts. Stars fill from the inline start, layout uses logical utilities only, dates and numbers go through next-intl's formatter. Reviews are user content shown as written (`dir="auto"`); the bilingual-data rule covers product data, not customer text (spec Assumptions). | Pass |
| II. Type safety, server validation | Zod schemas for every action (`reviewInputSchema`, `deleteReviewSchema`, `moderationSchema`), the API query and admin search params. Photos are checked by content on the server. Typed action-state unions, no `any`. | Pass |
| III. Mobile-first, clear UX | Phone-first form with 44 px star targets, pending states on every form, the photo picker and the prompt fetch; translated field errors and refusals with a next step; empty states for the section, "My reviews" and the admin list. No `loading.tsx` (links show `PendingLinkIndicator`). Everything works without JavaScript (R5, R7, R10). | Pass |
| IV. Tested commerce logic | Eligibility, one-per-product, rating limits, summary rounding, status transitions, photo decisions and the hourly limit are pure functions in `src/lib/reviews/` with unit tests (FR-034); e2e covers the flows. | Pass |
| V. Built only when needed | Reviews with customer photos are a listed future phase and now have their own spec. Replies, votes, rating sort/filter and emails are not built. The tables have no unused columns. | Pass |
| VI. Secure by default | Session checked on the server in every page, action, API and the media route; staff actions use `authorizeAdminAction`. Hidden reviews and photos are 404 to everyone but the author and staff. Uploads: size before decoding, pixel limit, content-based format, metadata stripped. Hourly limit under a user-row lock. Prisma only; the recompute, lock and sweep statements are parameterized. Logs carry ids only. | Pass |
| VII. Garden design, content rules | Customer photos must follow the content rules (no facial details, nothing religious): the form says so, staff approve every photo, `CONTENT_RULES` is a rejection reason, and the admin detail flags religious terms in the text with the existing `findReligiousTerm`. No avatars or placeholder people. Stars are Lucide line icons in theme colours; components are shadcn (`Card`, `Badge`, `Button`, `Textarea`, `Dialog`). | Pass |
| VIII. Single currency, integers | Nothing monetary is stored. The JSON-LD offer price is formatted from `priceMinor` through `money.ts` with `STORE_CURRENCY`. Ratings are integer sums and counts; the average is derived with integer arithmetic. | Pass |

**Post-design re-check (after Phase 1)**: Pass, with the two deviations below in Complexity
Tracking (both are now written into the spec as exceptions to FR-003 and FR-005, after
/speckit-analyze). Adding the shadcn `Dialog` uses the existing `radix-ui` package (no new dependency).
Moving the shared decode checks out of `photo-processing.ts` and the canvas shrink out of
`photo-manager.tsx` reuses existing code instead of copying it.

## Project Structure

### Documentation (this feature)

```text
specs/017-product-reviews/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R15
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes.md        # pages, media route, API, Server Actions, login
│   └── ui-reviews.md    # components, message keys, accessibility
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # + Review, ReviewPhoto, ReviewModerationEvent, ReviewSubmission,
│                                         #   4 enums, Product.ratingCount/ratingSum, relations
└── migrations/<ts>_product_reviews/      # generated + hand-added CHECKs

src/lib/reviews/
├── review-rules.ts                       # ratingSummary, canReview, reviewerDisplayName, body length,
│                                         #   MAX_REVIEW_SUBMISSIONS_PER_HOUR, decideReviewSubmission (pure)
├── review-status.ts                      # transitions, moderationOutcome, photo-decision rules (pure)
├── review-photo-rules.ts                 # limits and output sizes (pure)
├── review-photo-processing.ts            # server-only: processReviewPhoto (sharp)
├── review-schemas.ts                     # Zod: reviewInputSchema, deleteReviewSchema, moderationSchema
├── review-store.ts                       # server-only: readReviewContext, saveReview, deleteReview,
│                                         #   recomputeProductRating, readMyReviews, readReadyToReview,
│                                         #   reviewStatusFor, readReviewPhotoForViewer
├── review-moderation-store.ts            # server-only: listForAdmin, readForAdmin, applyModeration,
│                                         #   countAwaiting
├── review-queries.ts                     # server-only: getPublishedReviews (cache), getReviewPage (unstable_cache)
├── localize-review.ts                    # ReviewView, OwnReviewView (display name, dates, photo paths)
├── review-json-ld.ts                     # buildProductJsonLd (pure)
├── action-state.ts                       # ReviewActionState, error keys
└── log.ts                                # ids only

src/lib/photos/shrink-photo.ts            # canvas shrink, moved from photo-manager.tsx (client-safe)
src/lib/admin/photo-processing.ts         # shared decode-and-check helper extracted
src/lib/catalog/queries.ts, localize.ts   # + ratingCount/ratingSum in card and detail reads, + rating in views
src/lib/auth/login-reason.ts              # + "reviews"
src/lib/checkout/access.ts                # LoginReason + "reviews"

src/app/media/reviews/[file]/route.ts     # checked photo route
src/app/api/reviews/status/route.ts       # viewer's state for one product
src/app/[locale]/products/[productSlug]/page.tsx          # + summary, ProductReviews, JSON-LD
src/app/[locale]/products/[productSlug]/reviews/page.tsx  # all published reviews, paged
src/app/[locale]/reviews/page.tsx         # My reviews
src/app/[locale]/reviews/[productSlug]/page.tsx           # write / edit
src/app/[locale]/reviews/actions.ts       # saveReviewAction, deleteReviewAction
src/app/[locale]/orders/[orderNumber]/page.tsx            # + review links on Delivered orders
src/app/[locale]/admin/page.tsx           # + awaiting count, Reviews card
src/app/[locale]/admin/reviews/page.tsx
src/app/[locale]/admin/reviews/[id]/page.tsx
src/app/[locale]/admin/reviews/[id]/actions.ts            # moderateReviewAction

src/components/reviews/
├── star-rating.tsx, rating-summary.tsx, rating-input.tsx
├── product-reviews.tsx, review-prompt.tsx, review-card.tsx, review-photos.tsx
├── review-status-badge.tsx, review-form.tsx, review-photo-picker.tsx
├── delete-review-form.tsx, my-reviews-list.tsx, ready-to-review-list.tsx
└── order-line-review-link.tsx
src/components/admin/
├── admin-review-table.tsx, admin-review-detail.tsx, moderation-form.tsx
└── admin-nav.tsx                         # + Reviews
src/components/ui/dialog.tsx              # shadcn Dialog (themed)
src/components/catalog/product-card.tsx   # + RatingSummary
src/components/admin/photo-manager.tsx    # uses shrink-photo.ts
src/components/layout/account-menu.tsx    # + "My reviews"

messages/en.json, messages/ar.json        # reviews.*, admin.reviews.*, accountMenu.reviews, …

tests/unit/review-rules.test.ts, review-status.test.ts, review-photo-rules.test.ts, review-json-ld.test.ts
tests/e2e/reviews.spec.ts, reviews-moderation.spec.ts, reviews-no-js.spec.ts, reviews-limits.spec.ts
playwright.config.ts                      # review specs in catalog-mutating
```

**Structure Decision**: The store is one Next.js project. Reviews follow the
`lib/<feature>` + `components/<feature>` + `app/[locale]/<route>` layout used by the cart,
checkout, account and wishlist; admin pieces sit with the other admin pages and components.
CLAUDE.md gets a **Reviews** entry in Project Overview and Architecture when the feature is
implemented.

## Complexity Tracking

| Deviation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Without JavaScript, the product page shows a neutral "Review this bouquet" link to everyone instead of offering "Write a review" only to eligible customers (FR-003, research R5) | The product page must stay prerendered (FR-023), so the server render can't know the viewer; the linked page decides on the server and explains ineligibility | Making the product page dynamic slows it for everyone; hiding the link without JavaScript leaves eligible customers no way to review from the product page |
| Without JavaScript on Vercel, photos posted together must stay under about 4 MB, although FR-005 allows 8 MB per photo (research R8) | Vercel refuses request bodies over 4.5 MB before the app runs, the same limit recorded for admin photos (008 R6); with JavaScript the browser shrinks photos first, so the normal case meets FR-005 | Direct-to-storage uploads need an outside storage service and pending-file sweeps; one-at-a-time uploads need pending storage for reviews that don't exist yet |
