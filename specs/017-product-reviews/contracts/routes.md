# Contract: Routes, API and Server Actions

**Feature**: [../spec.md](../spec.md) | **Research**: [../research.md](../research.md)

All storefront routes are under `/{locale}` (`en` | `ar`). None of the new dynamic pages has a
`loading.tsx`; links into them show `PendingLinkIndicator` (004 R15, 007 R11).

## Storefront pages

| Route | Rendering | Index | Access | Content |
|-------|-----------|-------|--------|---------|
| `/products/{slug}` (changed) | prerendered, `revalidate = 300` | yes | public | + `RatingSummary` under the price (link to `#reviews`), + `ProductReviews` section after `FlowerInfo` (10 newest published, "See all" link when more), + JSON-LD (R13) |
| `/products/{slug}/reviews?page=n` | dynamic, `unstable_cache` (tag `catalog`, 300 s) | `noindex, follow`; canonical `/products/{slug}` | public | summary + 10 published reviews per page; page past the end → redirect to the last page; unknown slug → 404; no published reviews → redirect to `/products/{slug}#reviews` |
| `/reviews` | dynamic | `noindex` | customer (`requireCustomer(…, "reviews")`), sweeps payments | "My reviews" + "Ready to review"; notices `?notice=submitted|deleted|missing&product=<slug>` |
| `/reviews/{productSlug}` | dynamic | `noindex` | customer | ineligible explanation, or `ReviewForm` (new or edit) with status and reason; unknown slug → 404 |
| `/orders/{orderNumber}` (changed) | dynamic | `noindex` | owner | Delivered orders: per line "Write a review" or "Your review: {status}" → `/reviews/{slug}` |

Product cards in every listing (shop, category, occasion, search, home featured, wishlist) gain
`RatingSummary` (nothing when there are no published reviews).

## Admin pages

| Route | Access | Content |
|-------|--------|---------|
| `/admin` (changed) | `requireAdmin` | + "N reviews awaiting approval" link (N > 0) and a Reviews section card |
| `/admin/reviews?status=pending|published|rejected&page=n` | `requireAdmin` | list, 20 per page; default `pending` (oldest first); others newest `updatedAt` first; invalid values ignored |
| `/admin/reviews/{id}` | `requireAdmin` | detail, history, `ModerationForm`; unknown id → 404 |

All `noindex, nofollow`, dynamic.

## Media route

`GET|HEAD /media/reviews/{file}` where `file` matches `^([a-z0-9]{20,40})(-thumb)?\.jpg$`.

| Condition | Status | Cache-Control |
|-----------|--------|---------------|
| bad name, unknown id | 404 | `no-store` |
| photo `APPROVED` and review `PUBLISHED` | 200 | `public, max-age=300, s-maxage=300` |
| otherwise, viewer is the author or an admin | 200 | `private, no-store` |
| otherwise | 404 | `no-store` |

Always `content-type: image/jpeg` on 200 and `x-content-type-options: nosniff`.

## API

`GET /api/reviews/status?product=<slug>` (Node runtime, `Cache-Control: private, no-store`)

| Case | Response |
|------|----------|
| no session | `200 { "state": "guest" }` |
| invalid or unknown slug | `404 {}` |
| has a review | `200 { "state": "reviewed", "review": { "status": "PENDING"|"PUBLISHED"|"REJECTED", "rating": 1-5, "reason": <reason or null> } }` |
| Delivered order with the product, no review | `200 { "state": "eligible" }` |
| otherwise | `200 { "state": "ineligible" }` |

The body text and photos are not returned; the prompt links to `/reviews/{slug}` for those. Other
methods: 405.

## Server Actions

All validate with Zod; errors are translation keys. None is bound with `.bind()`.

### `saveReviewAction` (`src/app/[locale]/reviews/actions.ts`)

| Field | Rule |
|-------|------|
| `locale` | `en` \| `ar` |
| `productSlug` | `SLUG_PATTERN`, product exists |
| `rating` | integer 1–5 (`ratingRequired`) |
| `body` | trimmed, NFC, 10–2,000 code points (`bodyTooShort`, `bodyTooLong`) |
| `expectedSubmittedAt` | ISO date-time of the review's `submittedAt` when the form opened; present only when editing |
| `keepPhoto` | repeated photo ids of this review |
| `photos` | 0–4 files; kept + new ≤ 4 (`tooManyPhotos`); each `photoType`, `photoTooLarge`, `photoTooSmall`, `photoUnreadable` with `{number}` |

Refusals (no write): `notLoggedIn` (redirect to login), `notEligible`, `tooManySubmissions`,
`reviewChanged` (the customer edited the same review in another tab after opening this form; the
form reloads with the current review; a staff decision in between never causes it), `saveFailed`.

Success: redirect to `/reviews?notice=submitted&product=<slug>`. Revalidates the catalog only if
the review was published before the edit.

### `deleteReviewAction`

Fields `locale`, `reviewId`, `intent=review|confirm|keep`. `review` returns `confirm` state;
`keep` returns to the idle state; `confirm` deletes the caller's own review (another user's or a
missing id → redirect `/reviews?notice=missing`) and redirects to `/reviews?notice=deleted`.
Revalidates the catalog when the review was published.

### `moderateReviewAction` (`src/app/[locale]/admin/reviews/[id]/actions.ts`)

Calls `authorizeAdminAction` first (`forbidden` for customers).

| Field | Rule |
|-------|------|
| `locale`, `reviewId`, `expectedVersion` | required |
| `intent` | `publish` \| `reject` \| `takeDown` \| `updatePhotos` |
| `photo[<photoId>]` | `approve` \| `reject`; required for every photo on `publish` (`photoDecisionMissing`) |
| `reason` | `ReviewRejectReason`; required for `reject` and `takeDown` (`reasonRequired`) |

Refusals: `reviewChanged` (version or status moved), `transitionNotAllowed` (for example
`takeDown` on a pending review), `forbidden`. Success returns `AdminActionState` with a notice
(`published`, `rejected`, `takenDown`, `photosUpdated`) and the page re-renders; revalidates the
catalog when public content changed (R3).

## Login

`LOGIN_REASONS` gains `reviews` (note: "Log in to review products you have received"). `next`
is checked by the existing return-path rules.
