# Data Model: Product Reviews with Customer Photos

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

One Prisma migration (`<ts>_product_reviews`), generated, plus hand-added SQL for the CHECK
constraints listed below (the existing migrations add CHECKs the same way). Naming follows the
constitution: PascalCase models, camelCase fields, snake_case tables and columns.

## New enums

| Enum | Values | Table name |
|------|--------|------------|
| `ReviewStatus` | `PENDING`, `PUBLISHED`, `REJECTED` | `review_status` |
| `ReviewPhotoState` | `PENDING`, `APPROVED`, `REJECTED` | `review_photo_state` |
| `ReviewRejectReason` | `CONTENT_RULES`, `NOT_ABOUT_PRODUCT`, `OFFENSIVE_LANGUAGE`, `PERSONAL_INFORMATION`, `SPAM` | `review_reject_reason` |
| `ReviewModerationAction` | `PUBLISHED`, `REJECTED`, `TAKEN_DOWN`, `PHOTO_APPROVED`, `PHOTO_REJECTED` | `review_moderation_action` |

## Review (`reviews`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | String, cuid | |
| `userId` | String → `users.id` | `onDelete: Cascade` |
| `productId` | String → `products.id` | `onDelete: Cascade` |
| `rating` | Int | CHECK `reviews_rating_range`: 1–5 |
| `body` | String | Trimmed, NFC; 10–2,000 code points (Zod). CHECK `reviews_body_length`: `char_length(body) BETWEEN 10 AND 2000` |
| `status` | `ReviewStatus` | default `PENDING` |
| `rejectReason` | `ReviewRejectReason?` | CHECK `reviews_reason_matches`: set exactly when `status = 'REJECTED'` |
| `submittedAt` | DateTime | Set on create and on every edit (moderation queue order) |
| `publishedAt` | DateTime? | CHECK `reviews_published_at_matches`: set exactly when `status = 'PUBLISHED'`; the date shown publicly |
| `version` | Int, default 1 | Incremented by every customer edit and every moderation decision (stale checks, FR-014) |
| `createdAt` | DateTime | default now |
| `updatedAt` | DateTime | `@updatedAt` |

- `@@unique([userId, productId])` (FR-002).
- `@@index([productId, status, publishedAt(sort: Desc)])` (product page, all-reviews page,
  rating recompute).
- `@@index([status, submittedAt])` (moderation queue, overview count).
- `@@index([userId, submittedAt(sort: Desc)])` ("My reviews").

## ReviewPhoto (`review_photos`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | String, cuid | Used in `/media/reviews/{id}.jpg` |
| `reviewId` | String → `reviews.id` | `onDelete: Cascade` |
| `position` | Int | 1–4 (CHECK `review_photos_position_range`); `@@unique([reviewId, position])` |
| `state` | `ReviewPhotoState` | default `PENDING` |
| `bytes` | Bytes | JPEG, ≤ 1600 px long side, no metadata |
| `byteSize` | Int | CHECK > 0 |
| `width`, `height` | Int | of `bytes`; CHECK `LEAST(width, height) >= 1` (the 600 px input rule is checked before resizing) |
| `thumbBytes` | Bytes | JPEG, ≤ 480 px long side |
| `thumbWidth`, `thumbHeight` | Int | |
| `createdAt` | DateTime | default now |

Reads for pages select `id`, `position`, `state`, sizes only, never the byte columns.

## ReviewModerationEvent (`review_moderation_events`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | String, cuid | |
| `reviewId` | String → `reviews.id` | `onDelete: Cascade` |
| `action` | `ReviewModerationAction` | |
| `reason` | `ReviewRejectReason?` | set for `REJECTED` and `TAKEN_DOWN` (CHECK `review_moderation_events_reason`) |
| `photoId` | String? | set for photo actions (no FK: the photo may later be removed by an edit) |
| `adminId` | String? → `users.id` | `onDelete: SetNull` |
| `createdAt` | DateTime | default now |

`@@index([reviewId, createdAt(sort: Desc)])`. Visible to staff only (FR-017).

## ReviewSubmission (`review_submissions`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | String, cuid | |
| `userId` | String → `users.id` | `onDelete: Cascade` |
| `createdAt` | DateTime | default now |

`@@index([userId, createdAt])`. Rows older than 24 hours are deleted opportunistically (R11).

## Changes to existing models

- **Product**: `ratingCount Int @default(0) @map("rating_count")`,
  `ratingSum Int @default(0) @map("rating_sum")`, relation `reviews Review[]`. CHECK
  `products_rating_valid`: `rating_count >= 0 AND rating_sum BETWEEN rating_count AND 5 *
  rating_count`. Written only by `recomputeProductRating` (R2), never by the admin product form or
  the seed, and without touching `version`.
- **User**: relations `reviews Review[]`, `reviewSubmissions ReviewSubmission[]`,
  `reviewModerationEvents ReviewModerationEvent[]`.

## State transitions (`review-status.ts`, pure)

| From | Action (who) | To | Side effects |
|------|--------------|----|--------------|
| — | create (author, eligible) | `PENDING` | photos `PENDING`; submission row |
| any | edit (author, eligible) | `PENDING` | `rejectReason`, `publishedAt` cleared; kept photos → `PENDING`; submission row; rating recomputed if it was `PUBLISHED` |
| `PENDING`, `REJECTED` | publish (staff) | `PUBLISHED` | every photo must be decided (`APPROVED`/`REJECTED`); `publishedAt = now`; events; rating recomputed |
| `PENDING` | reject + reason (staff) | `REJECTED` | photos left as they are; event |
| `PUBLISHED` | take down + reason (staff) | `REJECTED` | event `TAKEN_DOWN`; rating recomputed |
| `PUBLISHED` | update photos (staff) | `PUBLISHED` | photo states change; events |
| any | delete (author, confirmed) | — | row and photos removed; rating recomputed if it was `PUBLISHED` |

Every staff transition checks `version` and the expected status in a guarded update; a mismatch
is `reviewChanged` (FR-014). A customer edit always bumps `version` (so a staff decision on the
older version is refused) but is checked only against `submittedAt`: it is refused with
`reviewChanged` only when the same customer edited the review in another tab after opening the
form. Staff decisions never change `submittedAt`, so they never block a customer edit.

## Visibility rules

| Data | Public | Author | Staff |
|------|--------|--------|-------|
| `PUBLISHED` review (rating, body, display name, `publishedAt`) | yes | yes | yes |
| `PENDING`/`REJECTED` review, reason | no | yes | yes |
| photo `APPROVED` on a `PUBLISHED` review | yes | yes | yes |
| any other photo | no (404) | yes | yes |
| moderation events, reviewer's full name or email | no | no | staff only (full name shown in admin) |

## Derived values (`review-rules.ts`, pure)

- `ratingSummary(sum, count)` → `null` or `{ average, stars, count }` (R2).
- `canReview({ hasDeliveredOrder, hasReview })` → `"eligible" | "reviewed" | "ineligible"`.
- `reviewerDisplayName(name)` (R12).
- `decideReviewSubmission(countInLastHour)` → `ok` or `tooManySubmissions` (R11).
