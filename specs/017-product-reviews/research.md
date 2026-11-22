# Research: Product Reviews with Customer Photos

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-22

The Technical Context had no open unknowns: the stack, storage, photo processing and test tools
already exist. Each entry records one design decision, why it was made, and what was rejected.

## R1. Storage: `reviews`, `review_photos`, `review_moderation_events`, `review_submissions`

**Decision**: Four new tables ([data-model.md](./data-model.md)):

- `reviews`: one row per customer and product (`@@unique([userId, productId])`), holding the
  rating, text, status, rejection reason, timestamps and a `version` for stale-write checks. It
  cascades from users and products (spec edge cases: deleted product or account removes reviews).
- `review_photos`: up to 4 rows per review, each with its own `state` and the processed JPEG bytes
  (full size and thumbnail). It cascades from reviews.
- `review_moderation_events`: one row per staff decision (FR-017), cascading from reviews,
  `SET NULL` from the admin.
- `review_submissions`: one row per create or edit, for the hourly limit (R11), cascading from
  users.

There is one current version of each review (clarification Q1): an edit overwrites the row.

**Rationale**:
- The unique pair makes "one review per product" (FR-002) a database guarantee.
- Per-photo `state` is what FR-012 needs: staff decide on each photo independently.
- Review photos are not product photos: they have different visibility, owners, sizes and life
  cycles. Keeping them out of `photo_files` keeps the 008 sweep (which deletes any `photo_files`
  row with no `product_images` row) and its RESTRICT rules untouched.

**Alternatives rejected**:
- Reusing `photo_files` for review photos: the sweep would delete them, and the media route there
  is public and immutable (R6).
- A `review_versions` table for "keep the published version visible during an edit": rejected by
  clarification Q1.
- A free-text rejection reason: it can't be translated for the customer (FR-033).

## R2. Product rating summary: two counter columns on `products`, recomputed in the same transaction

**Decision**: Add `rating_count` and `rating_sum` (integers, default 0) to `products`, with CHECK
`products_rating_valid` (`rating_count >= 0 AND rating_sum BETWEEN rating_count AND 5 *
rating_count`). Every write that can change which reviews are published (publish, reject, take
down, customer edit or delete of a published review) recomputes both columns for that product in
the same transaction, with one parameterized statement that counts and sums the published reviews
(`recomputeProductRating(tx, productId)` in `review-store.ts`). It does not touch `version` or
`updatedAt`, so an admin editing the product at the same time is not refused.

The average and stars are derived by a pure function, `ratingSummary(sum, count)` in
`review-rules.ts`: `null` when `count` is 0; otherwise `average` rounded half up to one decimal
using integer arithmetic (`Math.floor((sum * 20 + count) / (2 * count)) / 10`, so 17/4 = 4.25 →
4.3 exactly), and `stars` rounded to the nearest half.

**Rationale**:
- Every card query already loads product rows (`getProducts`, `getShopCatalog`, featured,
  wishlist). Two more scalar columns reach every card with no join and no extra query, so listing
  speed is unchanged (FR-023, SC-007).
- Recomputing (not incrementing) inside the transaction can't drift, even if two decisions on the
  same product race: each transaction locks the product row (`SELECT … FOR UPDATE`) before
  recomputing.
- Floating-point averages are avoided where rounding is visible (4.25 must show 4.3).

**Alternatives rejected**:
- Counting at read time with a `groupBy` cached under a new tag: every card query (four of them)
  would need the extra read and a merge, and product pages would need it too.
- Incrementing counters: drifts if a bug or race skips one update.
- Storing the average: needs rounding at write time and loses precision.

## R3. Getting changes onto static pages

**Decision**: Every action that changes public review content calls `revalidateCatalog()`
(`updateTag("catalog")` plus `revalidatePath("/[locale]", "layout")`) after its transaction
commits: staff publish, reject of a published review, take down, photo decisions on a published
review, and a customer's edit or delete of a published review. Writes that don't touch public
content (a new review, editing an awaiting or rejected review, rejecting an awaiting review) don't
revalidate.

**Rationale**: product, shop, category, occasion and home pages are prerendered or cached for 300
seconds (004 R15, 005). The catalog revalidation already exists, is cheap at the store's write
volume, and meets FR-023's five-minute bound with room to spare (changes appear on the next
visit).

**Alternatives rejected**: a separate `reviews` tag plus per-path revalidation: more code paths to
keep right for a rare write, and product pages would still need the path revalidation.

## R4. Product page: published reviews in the static page, "See all" on a dynamic page

**Decision**:
- The product page stays prerendered (`revalidate = 300`). It renders the rating summary under the
  price (a link to `#reviews`) and, below the flower info, a `ProductReviews` section with the 10
  newest published reviews (`getPublishedReviews(productId, { take: 10 })`, React `cache()`).
- When there are more than 10, a "See all {count} reviews" link opens
  `/products/{slug}/reviews?page=n`, a dynamic page with 10 reviews per page (reusing
  `pagination.ts` and `ListingPagination`). It reads through `unstable_cache` (tag `catalog`,
  300 s), is `noindex, follow`, and has a canonical link to the product page. A page past the end
  redirects to the last page, like the shop.
- Reads select photo ids and sizes only, never the bytes.

**Rationale**: the product page must not become dynamic (FR-023). Plain links work without
JavaScript (US3 scenario 9). Separating "all reviews" keeps the product page's HTML small however
many reviews a bouquet collects.

**Alternatives rejected**:
- `?reviews=2` on the product page: reading `searchParams` makes it dynamic.
- Loading more with a client fetch: doesn't work without JavaScript.

## R5. The customer's own state on the static product page

**Decision**: `ReviewPrompt` (client component inside `ProductReviews`) fetches
`GET /api/reviews/status?product=<slug>` after hydration for logged-in users (read from
`useSession`), with `Cache-Control: private, no-store`. The answer is one of:

- `eligible`: shows a "Write a review" link to `/reviews/{slug}`;
- `reviewed`: shows the customer's own review card with its status badge ("Awaiting approval",
  "Published", "Not published" with the reason) and an "Edit" link;
- `ineligible`: shows the note that customers who received the product can review it, and no
  action.

Guests (no session) never fetch and see the guest note with a login link
(`/login?reason=reviews&next=/{locale}/products/{slug}#reviews`).

**Before hydration and without JavaScript** the server-rendered prompt is the neutral note
"Reviews come from customers who received this bouquet" with a "Review this bouquet" link to
`/reviews/{slug}`. That page is dynamic and decides on the server: guests go to log in, ineligible
customers see the explanation, and eligible customers see the form (R7). This is a recorded
deviation from FR-003's "not offered" for the no-JavaScript case only
([plan.md](./plan.md) Complexity Tracking).

**Rationale**: it is the same pattern as the cart count and the wishlist hearts (006 R2, 016 R2):
static pages plus one small private read. The customer's own pending review must never be in the
static HTML (FR-028).

**Alternatives rejected**:
- Rendering per-user state on the server: makes every product page dynamic.
- Showing nothing without JavaScript: eligible customers would have no way to review from the
  product page (they still could from the order page and "My reviews", but the product page is
  where most will look).

## R6. Serving review photos: a separate, checked media route

**Decision**: `GET /media/reviews/{photoId}.jpg` and `/media/reviews/{photoId}-thumb.jpg`
(`src/app/media/reviews/[file]/route.ts`, Node runtime, `HEAD` too). For each request it loads the
photo's state, its review's status and author:

- photo `APPROVED` and review `PUBLISHED` → 200 with
  `Cache-Control: public, max-age=300, s-maxage=300` (so a take-down disappears from caches within
  five minutes, FR-023);
- otherwise, if the session user is the review's author or an admin → 200 with
  `Cache-Control: private, no-store`;
- otherwise → 404 (`no-store`), the same as an unknown id, so nothing reveals that a hidden photo
  exists (FR-028).

`x-content-type-options: nosniff` on every answer; `content-type: image/jpeg`. Images are shown
with `next/image` `unoptimized` (or plain `img` sizes from the stored width and height), because
the image optimizer would fetch without the viewer's cookies and keep its own copy for hours after
a take-down.

**Rationale**: FR-003/FR-028 require that unapproved photos are invisible to everyone except the
author and staff, so the product photo route (public, immutable, 008 R8) can't be reused. Storing
a thumbnail (R8) keeps the product page light without the optimizer.

**Alternatives rejected**:
- Public, immutable URLs that are simply not linked until approved: the id would still work if
  leaked (for example from the author sharing a link).
- Signed URLs: more code than a session check, and the session check is already cheap.

## R7. Writing and editing: one page per product, one Server Action

**Decision**: `/reviews/{productSlug}` (dynamic, `noindex`) is both the "write" and the "edit"
page, since a customer has at most one review per product. It calls `requireCustomer(locale,
"/reviews/{slug}", "reviews")`, then `readReviewContext(userId, productId)`:

- no Delivered order with the product and no review → the explanation (FR-001) and a link back to
  the product;
- otherwise → `ReviewForm`, empty or filled with the existing review, with its status and reason
  when it exists.

`ReviewForm` (client) passes `saveReviewAction` straight to `useActionState` (no `.bind()`), with
hidden `locale`, `productSlug` and, for edits, `expectedSubmittedAt` (the review's `submittedAt`
when the form was opened, ISO). Fields: `rating` (five native
radios, R9), `body` (`Textarea` with a live character count), `keepPhoto` checkboxes for existing
photos and a `photos` file input (`multiple`, `accept="image/jpeg,image/png,image/webp"`).

`saveReviewAction` (in `src/app/[locale]/reviews/actions.ts`):
1. reads the session (`readActionCookies`), parses with Zod (`reviewInputSchema`, errors are
   translation keys);
2. processes each new photo with `processReviewPhoto` (R8) before any transaction, collecting
   per-file errors (`photoType`, `photoTooLarge`, `photoTooSmall`, `photoUnreadable` with the file
   number);
3. in one transaction (`saveReview` in `review-store.ts`): locks the user row (`SELECT … FOR
   UPDATE`), checks the hourly limit (R11), checks eligibility (`hasDeliveredOrderWith`), checks
   `expectedSubmittedAt` for edits (`reviewChanged` only when the customer changed the review in
   another tab; staff decisions don't change `submittedAt`, so a customer edit always wins over
   them, spec clarification), locks the product row, writes the review as
   `PENDING` (resetting `rejectReason`, `publishedAt` and every kept photo's `state` to `PENDING`;
   inserting new photos; deleting unkept ones; renumbering positions), records the submission, and
   recomputes the product rating if the review had been published;
4. revalidates the catalog if the review had been published (R3), logs ids, and redirects to
   `/reviews?notice=submitted&product=<slug>` (both for JavaScript and plain posts, like
   `cancelOrderAction`).

Errors return `ReviewActionState` with field errors and the typed `rating` and `body`; the form
remounts with `key={state.nonce}`. With JavaScript the chosen files stay in client state (R8), so
they survive an error; without it, the browser clears the file input (spec US1 scenario 3 allows
this).

**Rationale**: one route and one action cover create and edit (FR-026), and the transaction makes
the limit, eligibility and uniqueness checks race-free. Eligibility is always re-checked on the
server (FR-001, SC-002).

**Alternatives rejected**:
- Separate create and edit actions: duplicate validation and photo handling.
- Uploading photos one at a time to pending storage first (the 008 pattern): needs a sweep and
  pending-file accounting. Review forms post all at once; R8 keeps the total small with
  JavaScript.

## R8. Photo processing and upload size

**Decision**:
- Rules in `src/lib/reviews/review-photo-rules.ts` (pure): `MAX_REVIEW_PHOTOS = 4`,
  `MAX_REVIEW_PHOTO_BYTES = 8 MB`, `MIN_REVIEW_PHOTO_SHORT_SIDE = 600`, full size at most 1600 px
  on the long side, thumbnail at most 480 px on the long side. Formats come from 008's
  `ACCEPTED_PHOTO_FORMATS`.
- `processReviewPhoto(buffer)` (`review-photo-processing.ts`, server-only, `sharp`): size check
  before decoding, format from content, `limitInputPixels`, no animation, auto-orient, short side
  check, then two JPEG outputs (full quality 82, thumbnail quality 78) with **no metadata**
  (FR-005, FR-030). The aspect ratio is kept (customer photos are not 4:5 studio shots). The
  shared decode-and-check steps move from `photo-processing.ts` into a small helper used by both.
- **With JavaScript**: the browser checks each file's type, size and short side when chosen (shows
  translated errors at once), then shrinks it on a canvas to at most 1600 px on the long side,
  JPEG 0.9, using the canvas helper extracted from `photo-manager.tsx` into
  `src/lib/photos/shrink-photo.ts`. Four shrunk photos stay well under the Server Action body limit
  and Vercel's 4.5 MB request cap.
- **Without JavaScript**: originals are posted with the form. Next's `bodySizeLimit` stays at
  `11mb`; on Vercel the platform caps the whole request at 4.5 MB, so the form's no-script hint
  says photos together must stay under 4 MB (the same hosting deviation as 008 R6, recorded in
  [plan.md](./plan.md)).

**Rationale**: reuses 008's proven checks (decompression-bomb limit, content-based format,
metadata stripped by default) and its browser shrinking, with sizes suited to customer photos.

## R9. Star rating input and display

**Decision**:
- **Input** (`RatingInput`): a `fieldset` with a translated `legend` ("Your rating") and five
  native `radio` inputs named `rating` (values 1–5), each with a visually hidden translated label
  ("1 star", "2 stars" …, ICU plural) and a star icon drawn by CSS from the checked state
  (`peer`/`has-[:checked]` styles). Native radios give arrow-key navigation, a required group and
  no-JavaScript submission (US1 scenario 7, FR-009). Stars are laid out in reading order, so they
  fill from the start side in Arabic.
- **Display** (`StarRating`): five Lucide `Star` outlines (stroke 1.25) with a filled layer clipped
  with a logical inset to `stars × 20%` from the inline start (`[clip-path:inset(0_var(--empty)_0_0)]`
  mirrored with `rtl:` for Arabic). The whole group is `role="img"` with a translated label
  ("Rated {average} out of 5"); the icons are `aria-hidden`.
- `RatingSummary` (cards and product page) = `StarRating` + the average with one decimal + the
  count ("(3)" on cards, "3 reviews" on the page), formatted with next-intl's formatter using the
  same numbering as prices. It renders nothing when the summary is `null` (FR-019).
- Colours: filled stars use `primary`, outlines `muted-foreground`; `theme-contrast.test.ts`
  already covers both tokens.

## R10. Moderation in the admin panel

**Decision**:
- `/admin/reviews?status=pending|published|rejected&page=n` lists reviews (pending oldest first,
  others newest decision first), 20 per page, with product name, stars, the first line of the
  text, photo count, display name and date. `AdminNav` and the overview get a "Reviews" entry; the
  overview shows "N reviews awaiting approval" when N > 0 (FR-015).
- `/admin/reviews/{id}` shows everything (FR-011): product (linked to the storefront and the admin
  product), rating, the full text in its own direction, every photo (thumbnails linking to the
  full image through the private route), display name, submission date, status, reason and the
  decision history. If `findReligiousTerm` (008 content rules) matches the text, a warning says
  the text may break the content rules (staff still decide).
- One `ModerationForm` posts to `moderateReviewAction` with `intent`, `expectedVersion`, a native
  `photo[<id>]` radio pair (approve / reject) for each photo, and a `reason` `select` (five fixed
  reasons, R12):
  - `publish` (from Pending or Rejected): every photo must have a decision (`photoDecisionMissing`
    otherwise);
  - `reject` (from Pending) and `takeDown` (from Published): need a reason;
  - `updatePhotos` (Published): saves new photo decisions only.
- `applyModeration` (`review-moderation-store.ts`) is one transaction: a guarded update on `id`,
  `version` and the expected status (`reviewChanged` when 0 rows, FR-014), photo state updates,
  `version + 1`, one `review_moderation_events` row per decision with the admin id, and the
  product rating recompute when publication changed (R2). The action then revalidates the
  catalog when public content changed (R3).
- Access: the pages call `requireAdmin`, the action calls `authorizeAdminAction` first (008).
  Forms use `AdminActionState` and work without JavaScript (FR-016). Staff can't edit rating, text
  or photos (FR-013): there are no such fields.
- Allowed transitions are pure in `review-status.ts` (`moderationOutcome(status, intent,
  photoDecisions)`), unit-tested.

**Alternatives rejected**: a two-step confirmation for publishing and rejecting: every decision is
reversible (a rejected review can be published later; a published one taken down), so one step
is enough. Take down keeps one step too because it requires a reason.

## R11. Hourly save limit (clarification Q3)

**Decision**: `review_submissions (id, user_id, created_at)` with an index on
`(user_id, created_at)`. Inside `saveReview`'s transaction, after locking the user row, count rows
from the last 60 minutes; `decideReviewSubmission(count)` (pure, `MAX_REVIEW_SUBMISSIONS_PER_HOUR =
10`) refuses the 11th with `tooManySubmissions`. A successful save inserts a row. Rows older than
24 hours are deleted opportunistically in the same transaction (one parameterized `DELETE` for this
user). Deleting a review is not counted.

**Rationale**: the user-row lock makes the count exact under parallel posts. A plain table is
clearer than squeezing a user-keyed event into `auth_throttle_events`, which by design has no link
to users (002 FR-035).

## R12. Statuses, reasons and display names

**Decision**:
- `ReviewStatus` enum: `PENDING`, `PUBLISHED`, `REJECTED` (taking down = `REJECTED` with a
  `TAKEN_DOWN` event).
- `ReviewPhotoState` enum: `PENDING`, `APPROVED`, `REJECTED`.
- `ReviewRejectReason` enum: `CONTENT_RULES` (faces, religious content; FR-029),
  `NOT_ABOUT_PRODUCT`, `OFFENSIVE_LANGUAGE`, `PERSONAL_INFORMATION`, `SPAM`. Each has a translated
  customer wording and staff label.
- `ReviewModerationAction` enum: `PUBLISHED`, `REJECTED`, `TAKEN_DOWN`, `PHOTO_APPROVED`,
  `PHOTO_REJECTED`.
- Display name (FR-021): `reviewerDisplayName(name)` (pure): trim, split on whitespace; one word →
  that word; otherwise the first word plus the first grapheme of the last word and a full stop
  ("Layla H.", "ليلى ح."). Graphemes come from `Intl.Segmenter`. It is computed at read time, so a
  name change shows on published reviews (spec edge case).
- Text length (FR-004): counted in Unicode code points after trimming and NFC normalization;
  10–2,000.

## R13. Search engines (clarification Q2)

**Decision**: the product page renders one `<script type="application/ld+json">` with a schema.org
`Product` (`name`, `image`, `description`, `sku` = slug, `offers` with the price as a decimal
string from `money.ts` and `STORE_CURRENCY`, availability from `inStock`) and, only when the
rating summary is not `null`, `aggregateRating` (`ratingValue` = the shown average, `reviewCount`,
`bestRating` 5, `worstRating` 1) and `review` for the reviews shown on the page (`reviewRating`,
`reviewBody`, `author` = display name, `datePublished`). Built by a pure
`buildProductJsonLd(view, locale)` in `src/lib/reviews/review-json-ld.ts`; serialized with `<`
escaped as `<`. The text is the page's own (the localized product, the reviews as written).

**Rationale**: FR-032a, SC-008. The data comes from the same views the page renders, so it can't
disagree with the visible content. No dependency is needed.

## R14. Order page, "My reviews" and the account menu

**Decision**:
- `/reviews` ("My reviews", dynamic, `noindex`, `requireCustomer(…, "reviews")`, sweeps payments
  first as CLAUDE.md asks of pages that read a customer's orders): the customer's reviews (newest
  submitted first) with product link, stars, text, photos (private route), status and reason, and
  "Edit" / "Delete" actions; then "Ready to review": distinct products from Delivered orders with
  no review yet (products that still exist), each linking to `/reviews/{slug}`. Notices from
  `?notice=submitted|deleted|missing`.
- Delete: `DeleteReviewForm` posts `deleteReviewAction` with `intent=review|confirm|keep` (the 009
  address pattern). Confirm deletes the review (photos cascade), recomputes the rating and
  revalidates if it was published, and redirects to `/reviews?notice=deleted`.
- The order page (`/orders/{n}`) of a Delivered order shows, under each line whose product still
  exists, "Write a review" or "Your review: {status}", both linking to `/reviews/{slug}`.
- The account menu gets "My reviews" after "My wishlist"; `LOGIN_REASONS` gets `reviews` with a
  login note.

## R15. Testing

**Decision**:
- **Vitest**: `review-rules.test.ts` (`ratingSummary` rounding and half stars, `canReview`,
  `reviewerDisplayName` in both scripts, text length, `decideReviewSubmission`),
  `review-status.test.ts` (every intent from every status, photo-decision rules, edits reset to
  Pending), `review-photo-rules.test.ts` (limits), `review-json-ld.test.ts` (no rating data
  without published reviews, values match the view, `<` escaped).
- **Playwright** (orders are moved to Delivered with the existing database helper):
  - `reviews.spec.ts`: eligible customer writes a review with photos (EN and AR), ineligible and
    guest cases, publishing by staff, card and page summary, JSON-LD matches, editing returns to
    Pending, deleting; axe checks of the form, the reviews section and the admin pages.
  - `reviews-moderation.spec.ts`: photo rejection, take down, stale decision, customer blocked
    from admin, hidden photos 404 for others.
  - `reviews-no-js.spec.ts`: write, delete and moderate with JavaScript off.
  - `reviews-limits.spec.ts`: the 11th save in an hour is refused.
  These create products or change ratings that listing specs see, so they run in the serial
  `catalog-mutating` project.
