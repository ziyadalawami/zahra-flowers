---

description: "Task list for the product reviews feature"
---

# Tasks: Product Reviews with Customer Photos

**Input**: Design documents from `specs/017-product-reviews/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes.md](./contracts/routes.md),
[contracts/ui-reviews.md](./contracts/ui-reviews.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Spec FR-034 and constitution Principle IV require unit tests for the review
rules, SC-006 requires axe checks, and plan.md lists the e2e specs.

**Organization**: Tasks are grouped by user story, in spec order: US1 write (P1), US2 moderate
(P1), US3 show ratings and reviews (P1), US4 manage my reviews (P2). The foundational phase adds
an e2e helper that inserts reviews directly, so US2 and US3 can be tested without US1's form.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US4 (from spec.md)

## Rules that apply to every task

These come from CLAUDE.md and the constitution:
- **Text**: no literal text or literal `aria-label`/`alt`/`title`/`placeholder` in `.tsx`. Every
  key goes in both `messages/en.json` and `messages/ar.json` (`messages-parity.test.ts`).
- **Layout**: logical utilities only (`ms-`, `end-`, `text-start`); flip directional icons with
  `rtl:-scale-x-100`.
- **Imports**: `Link`, `redirect`, `useRouter`, `usePathname` from `@/i18n/navigation`; only `notFound` comes from
  `next/navigation`.
- **Server Actions**: pass them straight to `useActionState`, never `.bind()`; send `locale` as a
  hidden field; never take the user id from a form.
- **Types**: no `any`. **Database**: Prisma only; raw SQL only with parameters.
- **Pages**: follow the page pattern (`resolveLocale`, `getTranslations`, `buildPageMetadata`).
  New dynamic pages get no `loading.tsx`; links into them show `PendingLinkIndicator`.
- **Logs**: ids only (`src/lib/reviews/log.ts`), never review text, names or photo bytes.
- **Comments**: cite spec IDs (for example `specs/017-product-reviews FR-012, research R10`).
- **Visibility**: any query that feeds a public page MUST filter `status: "PUBLISHED"` and, for
  photos, `state: "APPROVED"`; page reads never select `bytes` or `thumbBytes`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The schema, the migration and the shadcn `Dialog`.

- [ ] T001 Add the review enums and models to `prisma/schema.prisma`, exactly as in data-model.md:
  - **Enums** (each with `@@map`): `ReviewStatus` (`PENDING`, `PUBLISHED`, `REJECTED`) →
    `review_status`; `ReviewPhotoState` (`PENDING`, `APPROVED`, `REJECTED`) →
    `review_photo_state`; `ReviewRejectReason` (`CONTENT_RULES`, `NOT_ABOUT_PRODUCT`,
    `OFFENSIVE_LANGUAGE`, `PERSONAL_INFORMATION`, `SPAM`) → `review_reject_reason`;
    `ReviewModerationAction` (`PUBLISHED`, `REJECTED`, `TAKEN_DOWN`, `PHOTO_APPROVED`,
    `PHOTO_REJECTED`) → `review_moderation_action`.
  - **`Review`** (`reviews`): `id String @id @default(cuid())`; `userId` → `User`
    `onDelete: Cascade`; `productId` → `Product` `onDelete: Cascade`; `rating Int`; `body String`;
    `status ReviewStatus @default(PENDING)`; `rejectReason ReviewRejectReason?`;
    `submittedAt DateTime @map("submitted_at")`; `publishedAt DateTime? @map("published_at")`;
    `version Int @default(1)`; `createdAt`, `updatedAt @updatedAt`. `@@unique([userId,
    productId])`, `@@index([productId, status, publishedAt(sort: Desc)])`,
    `@@index([status, submittedAt])`, `@@index([userId, submittedAt(sort: Desc)])`.
  - **`ReviewPhoto`** (`review_photos`): `id`, `reviewId` → `Review` `onDelete: Cascade`,
    `position Int`, `state ReviewPhotoState @default(PENDING)`, `bytes Bytes`, `byteSize Int`,
    `width Int`, `height Int`, `thumbBytes Bytes`, `thumbWidth Int`, `thumbHeight Int`,
    `createdAt`. `@@unique([reviewId, position])`.
  - **`ReviewModerationEvent`** (`review_moderation_events`): `id`, `reviewId` → `Review`
    `onDelete: Cascade`, `action ReviewModerationAction`, `reason ReviewRejectReason?`,
    `photoId String?` (no relation), `adminId String?` → `User` `onDelete: SetNull`, `createdAt`.
    `@@index([reviewId, createdAt(sort: Desc)])`.
  - **`ReviewSubmission`** (`review_submissions`): `id`, `userId` → `User` `onDelete: Cascade`,
    `createdAt`. `@@index([userId, createdAt])`.
  - **`Product`**: `ratingCount Int @default(0) @map("rating_count")`,
    `ratingSum Int @default(0) @map("rating_sum")` (doc comment: "written only by
    recomputeProductRating; research R2"), `reviews Review[]`.
  - **`User`**: `reviews`, `reviewSubmissions`, `reviewModerationEvents` back-relations (name the
    admin relation explicitly).
  - snake_case `@map` on every multi-word field.
- [ ] T002 Generate the migration with `npx prisma migrate dev --create-only --name product_reviews`,
  then append these CHECKs by hand to `prisma/migrations/<ts>_product_reviews/migration.sql` and
  apply with `npm run db:migrate`:
  - `reviews_rating_range`: `rating BETWEEN 1 AND 5`
  - `reviews_body_length`: `char_length(body) BETWEEN 10 AND 2000`
  - `reviews_reason_matches`: `(status = 'REJECTED') = (reject_reason IS NOT NULL)`
  - `reviews_published_at_matches`: `(status = 'PUBLISHED') = (published_at IS NOT NULL)`
  - `review_photos_position_range`: `position BETWEEN 1 AND 4`; `byte_size > 0`
  - `review_moderation_events_reason`: `(action IN ('REJECTED','TAKEN_DOWN')) = (reason IS NOT NULL)`
  - `products_rating_valid`: `rating_count >= 0 AND rating_sum BETWEEN rating_count AND 5 * rating_count`
  Confirm the client in `generated/` was regenerated.
- [ ] T003 [P] Add the shadcn `Dialog` in `src/components/ui/dialog.tsx` on the existing
  `radix-ui` package (no new dependency), themed with the `@theme` tokens (`card`, `border`,
  `ring`, `rounded-sm`, 150–200 ms transitions), logical utilities only, and the close button's
  label passed in as a prop (no literal text). Show it on `src/components/style-guide/` so it can
  be checked on `/en/style-guide` and `/ar/style-guide`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure rules with their unit tests, the shared store pieces, the photo pipeline, the
media route, the rating on product reads, the star components, messages and the e2e helper.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Pure rules and their tests

- [ ] T004 [P] Create `src/lib/reviews/review-rules.ts` (pure, research R2, R11, R12):
  - `MIN_REVIEW_BODY = 10`, `MAX_REVIEW_BODY = 2000`, `MAX_REVIEW_SUBMISSIONS_PER_HOUR = 10`,
    `REVIEW_SUBMISSION_WINDOW_MS = 60 * 60 * 1000`, `REVIEWS_PER_PAGE = 10`.
  - `normalizeReviewBody(text)`: trim + NFC; `reviewBodyLength(text)`: code points (`[...text].length`).
  - `ratingSummary(sum, count)`: `null` when `count === 0`; otherwise `{ count, average, stars }`
    with `average = Math.floor((sum * 20 + count) / (2 * count)) / 10` and
    `stars = Math.round((sum * 2) / count) / 2`.
  - `canReview({ hasDeliveredOrder, hasReview })` → `"reviewed"` when `hasReview`, else
    `"eligible"` when `hasDeliveredOrder`, else `"ineligible"`.
  - `reviewerDisplayName(name)`: trim, split on whitespace; one word → it; otherwise first word +
    `" "` + first grapheme of the last word (`Intl.Segmenter`) + `"."`.
  - `decideReviewSubmission(countInWindow)` → `{ ok: true }` or `{ ok: false, error: "tooManySubmissions" }`
    (refuses when `countInWindow >= 10`).
- [ ] T005 [P] Create `src/lib/reviews/review-status.ts` (pure, data-model.md "State
  transitions", research R10): `REVIEW_STATUSES`, `reviewStatusKey` (camelCase message keys
  `pending|published|rejected`), `REJECT_REASONS` with `rejectReasonKey`, type
  `ModerationIntent = "publish" | "reject" | "takeDown" | "updatePhotos"`, and
  `moderationOutcome({ status, intent, photoIds, decisions, reason })` returning either
  `{ ok: true, nextStatus, publishedChanged, events }` or `{ ok: false, error }` with errors
  `transitionNotAllowed`, `photoDecisionMissing`, `reasonRequired`. Rules: publish from `PENDING`
  or `REJECTED` and every photo decided; reject from `PENDING` with a reason; takeDown from
  `PUBLISHED` with a reason; updatePhotos only on `PUBLISHED`. Also `afterCustomerEdit(status)` →
  `{ nextStatus: "PENDING", wasPublished }`.
- [ ] T006 [P] Create `src/lib/reviews/review-photo-rules.ts` (pure, research R8):
  `MAX_REVIEW_PHOTOS = 4`, `MAX_REVIEW_PHOTO_BYTES = 8 * 1024 * 1024`, `MAX_REVIEW_PHOTO_MB = 8`,
  `MAX_NO_SCRIPT_REVIEW_PHOTOS_MB = 4`, `MIN_REVIEW_PHOTO_SHORT_SIDE = 600`,
  `REVIEW_PHOTO_MAX_LONG_SIDE = 1600`, `REVIEW_THUMB_MAX_LONG_SIDE = 480`,
  `fitLongSide(width, height, max)` (keeps aspect ratio, never enlarges), and
  `reviewPhotoPath(id, { thumb })` → `/media/reviews/{id}.jpg` or `/media/reviews/{id}-thumb.jpg`.
  Re-export `ACCEPTED_PHOTO_FORMATS` and `ACCEPTED_PHOTO_MIME_TYPES` from `@/lib/admin/photo-rules`.
- [ ] T007 [P] Create `src/lib/reviews/review-json-ld.ts` (pure, research R13):
  `buildProductJsonLd({ product, url, imageUrls, currency, summary, reviews })` returning a
  schema.org `Product` object (`name`, `image`, `description`, `sku` = slug, `offers` with `price`
  as a decimal string from `src/lib/money.ts`, `priceCurrency`, `availability` InStock/OutOfStock)
  that includes `aggregateRating` (`ratingValue` = `summary.average`, `reviewCount`,
  `bestRating: 5`, `worstRating: 1`) and `review[]` (`reviewRating`, `reviewBody`,
  `author: { "@type": "Person", name }`, `datePublished` as `YYYY-MM-DD`) only when `summary` is
  not null; and `serializeJsonLd(value)` that escapes `<` as `<`.
- [ ] T008 [P] Unit tests in `tests/unit/review-rules.test.ts`: `ratingSummary` (0 → null; 5,4,4 →
  4.3 and 4.5 stars; 17/4 → 4.3; 1 review of 1 → 1.0), body normalization and code-point length
  with Arabic and emoji, `canReview` all cases, `reviewerDisplayName` ("Layla Hassan" → "Layla
  H.", "ليلى حسن" → "ليلى ح.", single word, extra spaces), `decideReviewSubmission` (9 ok, 10
  refused).
- [ ] T009 [P] Unit tests in `tests/unit/review-status.test.ts`: every intent from every status,
  missing photo decisions, missing reason, `publishedChanged` true exactly when publication
  changes, `afterCustomerEdit` from each status.
- [ ] T010 [P] Unit tests in `tests/unit/review-photo-rules.test.ts` (`fitLongSide` portrait,
  landscape, small images not enlarged; paths) and `tests/unit/review-json-ld.test.ts` (no
  `aggregateRating`/`review` when summary is null; values equal the input view; `<` escaped).

### Server pieces shared by every story

- [ ] T011 [P] Create `src/lib/reviews/log.ts` (ids only: user, review, product, photo, admin;
  event names such as `review.saved`, `review.refused`, `review.deleted`, `review.moderated`),
  following `src/lib/wishlist/log.ts`.
- [ ] T012 [P] Create `src/lib/reviews/action-state.ts`: `ReviewErrorKey` (`ratingRequired`,
  `bodyTooShort`, `bodyTooLong`, `tooManyPhotos`, `photoType`, `photoTooLarge`, `photoTooSmall`,
  `photoUnreadable`, `notEligible`, `tooManySubmissions`, `reviewChanged`, `saveFailed`),
  `ReviewActionState` (idle | error with `fieldErrors`, `photoErrors: { number, key }[]`, typed
  `values: { rating, body }` | `confirmDelete`) stamped with a nonce like `src/lib/cart` action
  state.
- [ ] T013 Extract the shared decode-and-check steps (size before decoding, `limitInputPixels`,
  content-based format, single page, auto-orient dimensions) from
  `src/lib/admin/photo-processing.ts` into an exported helper in the same file, keeping
  `processProductPhoto`'s behaviour identical; then create
  `src/lib/reviews/review-photo-processing.ts` (server-only) with `processReviewPhoto(buffer)`:
  `photoTooLarge` above 8 MB, `photoType`, `photoTooSmall` when the short side is under 600 px,
  `photoUnreadable`; outputs full (`fitLongSide` 1600, JPEG quality 82, mozjpeg) and thumbnail
  (480, quality 78), both rotated upright with no metadata.
- [ ] T014 Move the canvas shrink from `src/components/admin/photo-manager.tsx` (`preparePhoto`)
  into `src/lib/photos/shrink-photo.ts` with an options object (`{ mode: "crop45", maxWidth,
  maxHeight }` for admin, `{ mode: "fit", maxLongSide: 1600, quality: 0.9 }` for reviews); update
  `photo-manager.tsx` to use it and confirm `tests/e2e` admin photo specs still pass.
- [ ] T015 Create `src/lib/reviews/review-store.ts` (server-only) with the pieces every story
  needs:
  - `hasDeliveredOrderWith(tx, userId, productId)`: an `orderItem` with that `productId` whose
    order has `userId` and `status: "DELIVERED"`.
  - `lockProduct(tx, productId)` and `lockUser(tx, userId)` (parameterized `SELECT … FOR UPDATE`,
    following `address-store.ts`).
  - `recomputeProductRating(tx, productId)`: one parameterized `UPDATE products SET rating_count
    = (SELECT count(*) …), rating_sum = (SELECT coalesce(sum(rating), 0) …) WHERE id = $1` over
    reviews with `status = 'PUBLISHED'`; never touches `version` or `updated_at`.
  - `readReviewPhotoForViewer(file, viewer)` for the media route: returns `{ bytes, cache:
    "public" | "private" }` or `null` following contracts/routes.md "Media route".
- [ ] T016 Create `src/lib/reviews/localize-review.ts`: `ReviewView` (`id`, `rating`, `body`,
  `displayName`, `publishedAt` ISO, `photos: { id, thumbPath, fullPath, width, height,
  thumbWidth, thumbHeight }[]`) and `OwnReviewView` (adds `status`, `reasonKey`, all photos with
  `state`), built with `reviewerDisplayName` and `reviewPhotoPath`; a shared Prisma `select` for
  review reads that never includes `bytes` or `thumbBytes`.
- [ ] T017 Create the media route `src/app/media/reviews/[file]/route.ts` (`runtime = "nodejs"`,
  `dynamic = "force-dynamic"`, `GET` and `HEAD`), modelled on `src/app/media/products/[file]/route.ts`:
  name pattern `^([a-z0-9]{20,40})(-thumb)?\.jpg$`; 404 `no-store` for bad names, unknown ids and
  hidden photos for other viewers; 200 with `public, max-age=300, s-maxage=300` for approved
  photos of published reviews; 200 with `private, no-store` for the author or an admin (session
  from `getSession`, `isAdmin` from the user row); `content-type: image/jpeg`,
  `content-length`, `x-content-type-options: nosniff` (research R6, FR-028, FR-030).

### Ratings on product reads and the star components

- [ ] T018 Add `ratingCount` and `ratingSum` to product reads in `src/lib/catalog/queries.ts`
  (`ShopCatalogRow` type and `loadShopCatalog` select; `getProducts`, `getProductBySlug` and
  `getFeaturedProducts` use `include`, so they already return all scalars, including the new
  columns) and to the wishlist product read (the product `select` in
  `src/lib/wishlist/wishlist-store.ts` `readWishlist`). Add `rating: RatingSummaryView | null`
  (from `ratingSummary`) to `ProductCardView`, `ProductDetailView` and `WishlistItemView` in
  `src/lib/catalog/localize.ts`. Do not let `src/lib/admin/product-store.ts` or `prisma/seed.ts`
  write these columns.
- [ ] T019 [P] Create `src/components/reviews/star-rating.tsx`: five Lucide `Star` icons
  (`strokeWidth={1.25}`, `aria-hidden`) in outline (`text-muted-foreground`) with a filled
  (`fill-current text-primary`) layer clipped from the inline start to `stars × 20%` (mirrored
  under `rtl:`); wrapper `role="img"` with the translated label `reviews.stars.label`
  ({average}); sizes `sm` and `md` (research R9).
- [ ] T020 [P] Create `src/components/reviews/rating-summary.tsx`: renders nothing for `null`;
  `variant="card"` → `StarRating sm` + average (one decimal, `useFormatter`/`getFormatter` with
  the same numbering as `Price`) + "(count)" with sr-only `reviews.cardCount`; `variant="page"` →
  `StarRating md` + average + `reviews.count` (plural), wrapped in a link to `#reviews`
  (contracts/ui-reviews.md).
- [ ] T021 [P] Create `src/components/reviews/review-status-badge.tsx` (`Badge`: pending `muted`,
  published `default`, rejected `destructive-outline`; labels `reviews.status.*`).
- [ ] T022 [P] Create `src/components/reviews/review-card.tsx` and
  `src/components/reviews/review-photos.tsx` (client): `article` with `StarRating`, display name,
  `<time dateTime>` formatted per locale, body as plain text (`dir="auto"`, `whitespace-pre-line`,
  `break-words`), and the photo row: `next/image` `unoptimized` thumbnails sized from the stored
  dimensions with `alt` `reviews.photo.alt` ({number}, {name}), each wrapped in a link to the full
  image; after hydration a click opens the `Dialog` with the full image, previous/next buttons
  (`reviews.photo.previous/next`, icons flipped in RTL), Escape closes and focus returns to the
  thumbnail. Optional `status` slot for own reviews.

### Messages, login reason and test helper

- [ ] T023 Add every key listed in contracts/ui-reviews.md "Message keys" to `messages/en.json`
  and `messages/ar.json` (ICU plurals with Arabic's forms for counts; Arabic without letter
  spacing). Photo hints state the content rules: no faces, nothing religious (constitution VII).
- [ ] T024 [P] Add `"reviews"` to `LOGIN_REASONS` in `src/lib/auth/login-reason.ts` and to the
  `LoginReason` union in `src/lib/checkout/access.ts`; show `auth.login.reasons.reviews` on the
  login page the same way as the other reasons.
- [ ] T025 [P] Create `tests/e2e/helpers/reviews.ts`. Product, shop and category pages are
  prerendered or cached for 300 s, so a direct database write is invisible on a page that was
  already rendered. The helper therefore follows two rules, stated in its doc comment:
  - **Fresh product per test**: `reviewProduct()` calls `createTempProduct()` from
    `tests/e2e/helpers/admin.ts`. A product created after the build is rendered on its first
    visit, so reviews inserted **before the first visit** to its product page appear there.
  - **Listings go through a refresh**: shop, category and home cards come from caches shared by
    every product. Tests that check a card (or that change reviews after the product page was
    first visited) publish, take down or delete the last review through the UI (staff
    `moderateReviewAction`, or the customer's delete), which calls `revalidateCatalog()`, then
    reload.
  Functions: `reviewProduct()`; `deliveredOrderFor(userEmail, productSlug)` (inserts an order
  with one line for the product and status `DELIVERED`, reusing the order/database helpers);
  `insertReview({ userEmail, productSlug, rating, body, status, photos })` (direct insert;
  recomputes `rating_count`/`rating_sum` with the same SQL as `recomputeProductRating` when
  `PUBLISHED`); `reviewPhotoFixture()` (a valid 900 × 1200 JPEG buffer generated with `sharp`);
  `deleteTempProducts` for cleanup (reviews cascade). Add
  `tests/e2e/reviews*.spec.ts` to `CATALOG_MUTATING` in `playwright.config.ts`.

**Checkpoint**: rules tested, schema migrated, photos processable and servable, ratings on product
views. User stories can start.

---

## Phase 3: User Story 1 - Write a review of a delivered product (Priority: P1) 🎯 MVP

**Goal**: An eligible customer writes a review (stars, text, up to 4 photos) that is saved as
"Awaiting approval" and counted nowhere yet; others can't.

**Independent Test**: With a Delivered order, submit a 4-star review with two photos in EN and AR
and see it awaiting approval in "My reviews"; with a Pending order or as a guest, no way to
review is offered and a direct post is refused.

### Tests for User Story 1

- [ ] T026 [P] [US1] `tests/e2e/reviews.spec.ts` — "write": eligible customer writes a review with
  two photos from `/en/reviews/{slug}` and from the order page link; lands on
  `/en/reviews?notice=submitted`; status "Awaiting approval"; product card and page show no rating;
  the photo URL is 404 in a fresh context and 200 for the author; the same in `/ar`. Validation:
  no rating, 5 characters, 2,001 characters, a 5th photo, a GIF → translated field errors and the
  text kept. Ineligible customer (Pending order) and guest: explanation and login redirect with
  the reviews note. axe on `/en/reviews/{slug}` and `/ar/reviews/{slug}`.
- [ ] T027 [P] [US1] `tests/e2e/reviews-limits.spec.ts`: ten saves in a row succeed, the 11th
  shows `reviews.errors.tooManySubmissions` and keeps the text (FR-009a).

### Implementation for User Story 1

- [ ] T028 [P] [US1] Create `src/lib/reviews/review-schemas.ts`: `reviewInputSchema` (Zod) for
  `locale`, `productSlug` (`SLUG_PATTERN`), `rating` (coerced integer 1–5, `ratingRequired`),
  `body` (normalized; `bodyTooShort` under 10, `bodyTooLong` over 2,000 code points),
  `expectedSubmittedAt` (optional ISO date-time, edits only), `keepPhoto` (array of cuid strings), `photos`
  (array of non-empty `File`s); plus a refinement `tooManyPhotos` when kept + new > 4.
- [ ] T029 [US1] Add to `src/lib/reviews/review-store.ts`:
  - `readReviewContext(userId, productSlug)` → `{ product, state: canReview(…), review:
    OwnReviewView | null }` or `null` for an unknown slug.
  - `saveReview({ userId, productId, rating, body, expectedSubmittedAt, keepPhotoIds, newPhotos })`:
    one transaction that locks the user row, deletes this user's `review_submissions` older than
    24 h, counts the last hour and applies `decideReviewSubmission`, checks
    `hasDeliveredOrderWith` (`notEligible`), loads the existing review (an edit requires the
    review's `submittedAt` to equal `expectedSubmittedAt`, else `reviewChanged`: only the
    customer's own edits in another tab change it, so a staff decision in between never blocks
    the edit and the customer's edit wins, spec edge case; a create racing another create maps the unique
    violation to `reviewChanged`), locks the product row, writes the review as `PENDING` with
    `submittedAt = now`, `publishedAt = null`, `rejectReason = null`, `version + 1`, sets kept
    photos to `PENDING`, deletes photos not kept, inserts new photos, renumbers positions 1…n,
    inserts a `review_submissions` row, and calls `recomputeProductRating` if the review had been
    `PUBLISHED`. Returns `{ ok: true, wasPublished }` or `{ ok: false, error }`.
- [ ] T030 [US1] Create `saveReviewAction` in `src/app/[locale]/reviews/actions.ts` ("use
  server"): read the session with `readActionCookies` (none → `redirect` to
  `/login?reason=reviews&next=/{locale}/reviews/{slug}`), parse with `reviewInputSchema`, process
  each new file with `processReviewPhoto` outside the transaction (collect `photoErrors` with the
  file number), call `saveReview`, call `revalidateCatalog()` when `wasPublished`, log ids, and
  `redirect` to `/reviews?notice=submitted&product={slug}`. Errors return `ReviewActionState`
  with the typed rating and body (contracts/routes.md).
- [ ] T031 [P] [US1] Create `src/components/reviews/rating-input.tsx`: `fieldset` + `legend`
  (`reviews.form.ratingLegend`), five native radios `name="rating"` values 1–5 in reading order,
  sr-only labels `reviews.stars.option` (plural), stars drawn from `:checked` state with CSS
  (`peer`/`has-[:checked]`), 44 px targets, visible focus ring, `defaultValue` from the action
  state, error linked with `aria-describedby`.
- [ ] T032 [P] [US1] Create `src/components/reviews/review-photo-picker.tsx` (client): kept photos
  (thumbnails through the private route) each with a "Remove" checkbox that unticks `keepPhoto`;
  a file input `name="photos"` `multiple` `accept={ACCEPTED_PHOTO_MIME_TYPES}`; with JavaScript it
  checks type, size and short side on choose, shrinks with `shrink-photo.ts` (`fit`, 1600, 0.9),
  shows previews and per-photo errors, keeps the chosen files in state, enforces the 4-photo total
  ("{count} of 4"), and writes them into the input with a `DataTransfer` before submit; without
  JavaScript shows `reviews.form.noScriptPhotos` (4 MB together, research R8).
- [ ] T033 [US1] Create `src/components/reviews/review-form.tsx` (client):
  `useActionState(saveReviewAction, …)`, remount with `key={state.nonce}`; hidden `locale`,
  `productSlug`, `expectedSubmittedAt` (edit); `RatingInput`; `Textarea` `name="body"` with label,
  hint and a live count (`reviews.form.count`); `ReviewPhotoPicker`; a polite live region for the
  error summary; submit `Button` disabled with `aria-busy` while pending; `reviews.form.editNote`
  when editing (an edit goes back for approval); shows `ReviewStatusBadge` and the reason for an
  existing review.
- [ ] T034 [US1] Create the page `src/app/[locale]/reviews/[productSlug]/page.tsx` (dynamic,
  `noindex`): `resolveLocale`, `isValidSlug` else 404, `requireCustomer(locale,
  "/reviews/{slug}", "reviews")`, `readReviewContext` (unknown → `notFound()`); `ineligible` →
  `reviews.form.ineligibleTitle/Body` with a link back to the product; otherwise `ReviewForm`
  (empty or filled) with the product name and main photo in a small header.
- [ ] T035 [US1] Create a first version of "My reviews" at `src/app/[locale]/reviews/page.tsx`
  (dynamic, `noindex`, `requireCustomer(…, "reviews")`, `sweepOverduePayments("render")` first):
  the notice from `?notice=submitted&product=` (`reviews.mine.notice.submitted`, naming the
  product), and the customer's reviews newest submitted first (`readMyReviews(userId)` in
  `review-store.ts`) as `ReviewCard`s with `ReviewStatusBadge`, reason and an "Edit" link to
  `/reviews/{slug}`; empty state `reviews.mine.empty`. US4 extends this page.
- [ ] T036 [US1] Add `src/components/reviews/order-line-review-link.tsx` and use it in the order
  page (`src/app/[locale]/orders/[orderNumber]/page.tsx` and its order components) for
  `DELIVERED` orders: under each line whose product still exists, "Write a review" or "Your
  review: {status}" linking to `/reviews/{slug}` with `PendingLinkIndicator` (one query for the
  user's reviews of those products).
- [ ] T037 [US1] Add "My reviews" (`accountMenu.reviews`, `/reviews`) after "My wishlist" in
  `src/components/layout/account-menu.tsx` (and the mobile account links if they are listed
  separately in `header-account.tsx`), keeping the menu's keyboard behaviour.

**Checkpoint**: eligible customers can submit reviews; nothing is public yet.

---

## Phase 4: User Story 2 - Staff approve or reject reviews and photos (Priority: P1)

**Goal**: Staff publish, reject or take down reviews and decide on each photo, with stale-write
protection and a decision history.

**Independent Test**: With three awaiting reviews inserted by the helper, publish one, reject one,
publish the third with one photo rejected; check the product page shows only published content
and the summary counts only published reviews; a customer can't open `/admin/reviews`.

### Tests for User Story 2

- [ ] T038 [P] [US2] `tests/e2e/reviews-moderation.spec.ts` (each test uses a fresh
  `reviewProduct()` with awaiting reviews inserted by the T025 helper; every public check comes
  after a moderation action, which refreshes the caches): overview shows "N reviews awaiting
  approval"; publish with one photo rejected → product page shows one photo, rejected photo 404
  publicly; reject with a reason → author sees "Not published" and the reason; take down a
  published review → summary recalculated; two staff tabs → second decision shows
  `admin.reviews.errors.reviewChanged`; publish without photo decisions →
  `photoDecisionMissing`; customer and guest refused on pages and the action; axe on
  `/en/admin/reviews` and `/ar/admin/reviews/{id}`.

### Implementation for User Story 2

- [ ] T039 [P] [US2] Add `moderationSchema` to `src/lib/reviews/review-schemas.ts`: `locale`,
  `reviewId`, `expectedVersion`, `intent` (`publish|reject|takeDown|updatePhotos`), `reason`
  (`ReviewRejectReason`, optional), and photo decisions parsed from `photo[<id>]` entries
  (`approve|reject`); admin list search params (`status` `pending|published|rejected`, default
  `pending`; `page` positive integer; invalid values ignored).
- [ ] T040 [US2] Create `src/lib/reviews/review-moderation-store.ts` (server-only):
  `countAwaiting()`, `listForAdmin({ status, page })` (20 per page; pending by `submittedAt` asc,
  others by `updatedAt` desc; product name in both languages, rating, first 140 characters,
  photo count, display name, dates), `readForAdmin(id)` (full review, all photos with state and
  sizes, the reviewer's account name, history with admin names), and `applyModeration({ adminId,
  reviewId, expectedVersion, intent, decisions, reason })`: one transaction that loads the review
  and photos, runs `moderationOutcome`, locks the product row, does a guarded `updateMany` on
  `id`, `version` and the expected status (`reviewChanged` when 0 rows), sets
  `publishedAt`/`rejectReason` to satisfy the CHECKs, updates photo states, inserts one
  `review_moderation_events` row per decision with `adminId`, and calls `recomputeProductRating`
  when `publishedChanged`. Returns `{ ok, publicChanged }`.
- [ ] T041 [US2] Create `moderateReviewAction` in
  `src/app/[locale]/admin/reviews/[id]/actions.ts`: `authorizeAdminAction` first, parse with
  `moderationSchema`, `applyModeration`, `revalidateCatalog()` when `publicChanged` (publish,
  take down, photo changes on a published review), log ids, return `AdminActionState` via
  `withAdminNonce` with notice `published|rejected|takenDown|photosUpdated` or an error key.
- [ ] T042 [P] [US2] Create `src/components/admin/admin-review-table.tsx`: status tabs as links
  (`aria-current`), a table on `sm+` and stacked cards on phones (product, `StarRating sm`,
  excerpt with `dir="auto"`, photo count, display name, date, link to the detail with
  `PendingLinkIndicator`), empty states per status, `PaginationLinks`.
- [ ] T043 [P] [US2] Create `src/components/admin/admin-review-detail.tsx` and
  `src/components/admin/moderation-form.tsx` (client, `useActionState(moderateReviewAction)`,
  remount on nonce): product links (storefront and admin product), rating, full text in its own
  direction, reviewer name, dates, `ReviewStatusBadge`, reason; a warning when
  `findReligiousTerm(body)` matches (`admin.reviews.contentRuleWarning`); each photo as a
  thumbnail linking to the full private image with native approve/reject radios
  `photo[<id>]` (current state preselected for published reviews; none preselected for pending);
  a `reason` `select` of the five reasons; only the buttons allowed for the current status
  (`intent` values); `expectedVersion` hidden; history list (action, reason, admin, time in
  `STORE_TIME_ZONE`).
- [ ] T044 [US2] Create the pages `src/app/[locale]/admin/reviews/page.tsx` and
  `src/app/[locale]/admin/reviews/[id]/page.tsx` (dynamic, `noindex, nofollow`,
  `requireAdmin(locale, returnPath)`; unknown id → 404), using `AdminPageHeader`.
- [ ] T045 [US2] Add "Reviews" to `ITEMS` in `src/components/admin/admin-nav.tsx` and to
  `SECTIONS` in `src/app/[locale]/admin/page.tsx` (with `admin.home.reviewsDescription`), plus the
  `admin.reviewsAwaiting` link to `/admin/reviews` when `countAwaiting() > 0` (FR-015).

**Checkpoint**: staff can moderate; published reviews and approved photos exist.

---

## Phase 5: User Story 3 - See ratings and reviews while shopping (Priority: P1)

**Goal**: Cards and product pages show the published summary; product pages list published
reviews with photos and describe them to search engines.

**Independent Test**: With published reviews of 5, 4 and 4 stars plus one awaiting review
(inserted by the helper), cards and the product page show 4.3 from 3 reviews in EN and AR, the
page lists exactly those three newest first with approved photos, JSON-LD matches, and a product
without reviews shows no rating on its card and "No reviews yet" on its page.

### Tests for User Story 3

- [ ] T046 [P] [US3] Add a "shopping" block to `tests/e2e/reviews.spec.ts`, using a fresh
  `reviewProduct()` per test and the two rules in T025 (insert two published reviews and one
  awaiting review before the first visit; publish the third published review through the admin
  page so the listing caches refresh): card summary on `/en/shop` and `/ar/shop` (4.3, count 3,
  accessible label), nothing on a product without
  reviews; product page summary links to `#reviews`; three review cards newest first; an Arabic
  review on the English page keeps its own direction; a photo opens in the dialog and closes with
  Escape; with 12 published reviews the page shows 10 and "See all 12 reviews" leads to
  `/en/products/{slug}/reviews?page=2` with the remaining 2; the `application/ld+json` block's
  `aggregateRating` equals the visible values and is absent without reviews (SC-008); the
  `ReviewPrompt` states for guest, eligible, ineligible and reviewed customers; axe on the
  product page reviews section in both languages.

### Implementation for User Story 3

- [ ] T047 [P] [US3] Create `src/lib/reviews/review-queries.ts` (server-only):
  `getPublishedReviews(productId, { take })` wrapped in React `cache()` and
  `getReviewPage(productId, page)` wrapped in `unstable_cache` (tag `catalog`, 300 s); both
  filter `status: "PUBLISHED"`, order by `publishedAt` desc then `id`, include only `APPROVED`
  photos ordered by position, use the shared select (no bytes), and return `ReviewView`s plus the
  total for pagination (`pagination.ts`).
- [ ] T048 [P] [US3] Add `RatingSummary variant="card"` to `src/components/catalog/product-card.tsx`
  under the name and above the price, inside the product link's text block; nothing when
  `rating` is null; check the grid still aligns the add-to-cart buttons.
- [ ] T049 [P] [US3] Create `src/app/api/reviews/status/route.ts` (`runtime = "nodejs"`, `GET`
  only): parse `product` with `SLUG_PATTERN` (404 otherwise or for an unknown product); no session
  → `{ state: "guest" }`; otherwise `canReview` from the user's review and
  `hasDeliveredOrderWith`; `reviewed` returns `{ status, rating, reason }` only, never the body
  or photos; header `Cache-Control: private, no-store` (contracts/routes.md "API").
- [ ] T050 [US3] Create `src/components/reviews/review-prompt.tsx` (client): server render and
  no-JS → `reviews.prompt.neutral` + link `reviews.prompt.neutralLink` to `/reviews/{slug}`;
  after hydration with `useSession`: guests → `reviews.prompt.guest` + login link
  (`/login?reason=reviews&next=/{locale}/products/{slug}`); logged-in → fetch the status API
  (skeleton line while loading; on failure keep the neutral note) and show "Write a review",
  the own review summary with `ReviewStatusBadge`, reason and "Edit", or the ineligible note
  (research R5). Refetch when the session user changes.
- [ ] T051 [US3] Create `src/components/reviews/product-reviews.tsx`: `<section id="reviews"
  aria-labelledby>` with heading `reviews.section.heading`, `RatingSummary variant="page"` (or
  `reviews.section.empty`), `ReviewPrompt`, up to 10 `ReviewCard`s, and "See all {count} reviews"
  (`reviews.section.seeAll`) to `/products/{slug}/reviews?page=1` when count > 10.
- [ ] T052 [US3] Update `src/app/[locale]/products/[productSlug]/page.tsx` (keep
  `revalidate = 300` and `generateStaticParams`): `RatingSummary variant="page"` beside the price;
  `ProductReviews` after `FlowerInfo` (the space left for reviews in 004); one
  `<script type="application/ld+json">` from `buildProductJsonLd` + `serializeJsonLd` using the
  same product view, summary and the 10 reviews shown, absolute URLs from `BETTER_AUTH_URL`, and
  `STORE_CURRENCY`. Do not read cookies or `searchParams`.
- [ ] T053 [US3] Create `src/app/[locale]/products/[productSlug]/reviews/page.tsx` (dynamic):
  validate the slug (404), parse `page`, `getReviewPage`; no published reviews → redirect to
  `/products/{slug}#reviews`; page past the end → redirect to the last page; metadata
  `noindex, follow` with a canonical link to `/products/{slug}`; heading with the product name and
  summary, `ReviewCard`s, `ListingPagination`, a back link to the product.
- [ ] T054 [US3] Show `RatingSummary variant="card"` on the wishlist page rows
  (`src/components/wishlist/wishlist-item.tsx`) using the `rating` added in T018, so every
  listing in FR-019 has it.

**Checkpoint**: shoppers see ratings and reviews; MVP for the three P1 stories is complete.

---

## Phase 6: User Story 4 - Manage my own reviews (Priority: P2)

**Goal**: Customers edit (back to Pending) and delete their reviews, and see delivered products
they haven't reviewed.

**Independent Test**: With one published and one rejected review, edit the published one (it
leaves the product page and summary), delete the rejected one after confirming, and see an
unreviewed delivered product under "Ready to review", in both languages.

### Tests for User Story 4

- [ ] T055 [P] [US4] Add a "manage" block to `tests/e2e/reviews.spec.ts`: editing a published
  review returns it to "Awaiting approval" and removes it from the product page and summary after
  a reload; an edit saved after staff published the version the customer had open still succeeds
  (customer wins), and the staff tab that loaded the old version is then refused with
  `reviewChanged`; two customer tabs editing the same review: the second gets
  `reviews.errors.reviewChanged`; removing a kept photo and adding a new one; delete → confirm panel → "Keep it" changes
  nothing → "Delete review" removes it (`notice=deleted`) and recalculates the summary; another
  user's review id → `notice=missing`; "Ready to review" lists the delivered product without a
  review; guest `/en/reviews` → login and back; axe on `/en/reviews` and `/ar/reviews`.
- [ ] T056 [P] [US4] `tests/e2e/reviews-no-js.spec.ts` (JavaScript disabled): write a review with
  one small photo, delete it with the two-step form, and publish a review as staff.

### Implementation for User Story 4

- [ ] T057 [P] [US4] Add `deleteReviewSchema` (`locale`, `reviewId`, `intent`
  `review|confirm|keep`) to `src/lib/reviews/review-schemas.ts`, and to
  `src/lib/reviews/review-store.ts`: `deleteReview(userId, reviewId)` (one transaction: find the
  review owned by the user, lock the product row, delete, recompute when it was `PUBLISHED`;
  returns `{ ok, wasPublished }` or `missing`) and `readReadyToReview(userId)` (distinct existing
  products from the user's `DELIVERED` orders with no review, newest delivery first, as card-like
  views with name and main photo).
- [ ] T058 [US4] Add `deleteReviewAction` to `src/app/[locale]/reviews/actions.ts`: `review` →
  `confirmDelete` state, `keep` → idle, `confirm` → `deleteReview`, `revalidateCatalog()` when
  `wasPublished`, log ids, `redirect` to `/reviews?notice=deleted` (or `notice=missing`).
- [ ] T059 [P] [US4] Create `src/components/reviews/delete-review-form.tsx` (client, two-step like
  `src/components/account/` delete address form: "Delete" → panel with `reviews.delete.confirmTitle`,
  `.confirmBody`, "Delete review" and "Keep it"; focus moves to the panel heading).
- [ ] T060 [P] [US4] Create `src/components/reviews/my-reviews-list.tsx` (own `ReviewCard`s with
  status, reason, all own photos with their state, "Edit" and `DeleteReviewForm`) and
  `src/components/reviews/ready-to-review-list.tsx` (products with "Write a review" links,
  `reviews.mine.readyEmpty`).
- [ ] T061 [US4] Extend `src/app/[locale]/reviews/page.tsx` with the two lists and the
  `deleted|missing` notices; add `DeleteReviewForm` to the edit page
  `src/app/[locale]/reviews/[productSlug]/page.tsx` for existing reviews.

**Checkpoint**: all four stories work independently.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T062 [P] Check every new page and component on phones (375 px) and desktop in `/en` and
  `/ar`: no horizontal scroll, stars fill from the start side, dialogs and badges mirror
  correctly, long words wrap (constitution VII "equally good in both languages").
- [ ] T063 [P] Confirm `npm run lint` passes the no-hardcoded-text and
  `no-physical-direction-classes` rules, and `messages-parity.test.ts` passes.
- [ ] T064 Add a **Product reviews** entry to CLAUDE.md: Project Overview (one paragraph like the
  others, 017) and Architecture (tables, rating counters and recompute, revalidation, the media
  route's visibility rules, the status API, moderation, the hourly limit, files under
  `src/lib/reviews/` and `src/components/reviews/`); update the folder list and the "Hosting
  limit" note for no-JS review photos; and change "There are no coupons yet" only if needed.
- [ ] T065 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; all
  must pass (stop any leftover server on port 3000 first). In the `npm run build` output, confirm
  `/[locale]/products/[productSlug]`, `/[locale]/occasions` and `/[locale]` are still
  prerendered with a 5-minute revalidate (not dynamic), and that the shop, category and occasion
  pages (dynamic because of `searchParams`) still read products only through the cached
  `getShopCatalog`, so FR-023 and SC-007 hold; if one turned dynamic, find the cookie, header or `searchParams` read that caused
  it and move it into a client component or the status API.
- [ ] T066 Walk through `specs/017-product-reviews/quickstart.md` scenarios 1–10 by hand,
  including a rich-results check of the JSON-LD.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: none. T002 depends on T001.
- **Foundational (Phase 2)**: depends on Phase 1. Blocks every story.
- **US1, US2, US3 (Phases 3–5)**: each depends only on Phase 2 (the e2e helper T025 inserts
  delivered orders and reviews on fresh products, so US2 and US3 don't need US1's form; see T025
  for why fresh products and UI-triggered refreshes are needed). They can run in parallel.
- **US4 (Phase 6)**: depends on US1 (it extends the "My reviews" page T035 and the form T033).
- **Polish (Phase 7)**: after the stories you ship.

### Within each story

- Tests first, written to fail.
- Schemas → store → action → components → page → wiring (menu, nav, order page).
- `src/lib/reviews/review-store.ts`, `review-schemas.ts` and `actions.ts` are shared files: tasks
  that touch them in different stories must not run at the same time.

### Parallel opportunities

- Phase 1: T003 alongside T001–T002.
- Phase 2: T004–T012 are all different files; T019–T022, T024 and T025 can run together once
  T016 exists.
- US1: T028, T031, T032 together; US2: T039, T042, T043 together; US3: T047, T048, T049 together.
- After Phase 2, US1, US2 and US3 can be built side by side.

---

## Parallel Example: User Story 3

```bash
Task: "Create review-queries.ts with getPublishedReviews and getReviewPage (T047)"
Task: "Add RatingSummary to product-card.tsx (T048)"
Task: "Create the /api/reviews/status route (T049)"
```

---

## Implementation Strategy

### MVP first

1. Phases 1–2.
2. US1 (write) → US2 (moderate) → US3 (show). All three are P1 and only together deliver what
   shoppers see; stop and validate after each with its independent test.
3. Ship the three P1 stories together.

### Incremental delivery

1. Setup + Foundational → schema, rules, photo pipeline ready.
2. + US1 → customers can submit (nothing public yet; safe to deploy).
3. + US2 → staff can approve.
4. + US3 → ratings and reviews appear (MVP complete).
5. + US4 → edit, delete, "Ready to review".

---

## Notes

- [P] tasks touch different files and have no dependency on unfinished tasks.
- Commit after each task or logical group with Conventional Commits (`feat:`, `test:`, `docs:`).
- Never let a public query or the media route expose a non-published review or a non-approved
  photo; e2e checks this from a fresh browser context.
