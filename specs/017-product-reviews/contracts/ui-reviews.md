# Contract: Review UI and Messages

**Feature**: [../spec.md](../spec.md) | **Routes**: [routes.md](./routes.md)

Components are Server Components unless marked (client). All text comes from `messages/*.json`;
every component works in both directions with logical utilities only.

## Components

| Component | Where | Behaviour |
|-----------|-------|-----------|
| `StarRating` | `src/components/reviews/` | Five Lucide stars (1.25 stroke), filled layer clipped from the inline start to `stars × 20%`; `role="img"`, label `reviews.stars.label` ("Rated {average} out of 5"). Sizes `sm` (cards) and `md` |
| `RatingSummary` | cards, product page, all-reviews page | `StarRating` + average (one decimal) + count. `variant="card"`: "4.3 (3)", with sr-only "{count} reviews". `variant="page"`: "4.3 · 3 reviews", a link to `#reviews`. Renders nothing for `null` |
| `ProductReviews` | product page | `<section id="reviews" aria-labelledby>`: heading, `RatingSummary`, `ReviewPrompt`, up to 10 `ReviewCard`s or `reviews.empty`, "See all {count} reviews" link when count > 10 |
| `ReviewPrompt` (client) | inside `ProductReviews` | Server render / no JS: neutral note + "Review this bouquet" link. Hydrated: guest note + login link; `eligible` → "Write a review" button-link; `reviewed` → own rating, `ReviewStatusBadge`, reason, "Edit" link; `ineligible` → note only (research R5). Shows a skeleton line while fetching |
| `ReviewCard` | product page, all-reviews page, "My reviews" | `article`: `StarRating`, display name, date (`time` with `dateTime`, formatted per locale), body as plain text (`dir="auto"`, `whitespace-pre-line`, `break-words`), `ReviewPhotos` |
| `ReviewPhotos` (client for the dialog) | `ReviewCard`, admin detail | Thumbnail row (`unoptimized` images with stored sizes, `alt` = `reviews.photo.alt` "Customer photo {n} from {name}"). Each thumbnail is a link to the full image; with JS it opens a shadcn `Dialog` with the full image, previous/next buttons, Escape closes |
| `ReviewStatusBadge` | prompt, "My reviews", form, admin | `Badge`: Pending `muted`, Published `default`, Not published `destructive-outline` |
| `ReviewForm` (client) | `/reviews/{slug}` | `useActionState(saveReviewAction)`; `RatingInput`, `Textarea` with a live count (`reviews.form.count`, "{count} / 2,000"), `ReviewPhotoPicker`, content-rules hint, submit `Button` with pending state; field errors under each field (`aria-describedby`); remounts on `state.nonce` |
| `RatingInput` | `ReviewForm` | `fieldset`/`legend`, five native radios `name="rating"`, sr-only labels (ICU plural "1 star" …), 44 px targets, focus ring on the checked or focused star |
| `ReviewPhotoPicker` (client) | `ReviewForm` | Kept photos with "Remove" checkboxes (`keepPhoto`); file input (`multiple`); with JS: checks, shrinks, previews and keeps files in state, writes them into the submitted `FormData`; per-photo errors; count "{count} of 4". No-JS hint `reviews.form.noScriptPhotos` |
| `DeleteReviewForm` (client) | "My reviews", form page | two-step (`review` → confirm panel with "Delete review" and "Keep it") |
| `MyReviewsList`, `ReadyToReviewList` | `/reviews` | lists with empty states (`reviews.mine.empty`, `reviews.ready.empty`) |
| `OrderLineReviewLink` | order page | "Write a review" / "Your review: {status}" link for Delivered orders |
| `AdminReviewTable` | `/admin/reviews` | status tabs (links), table on desktop, stacked cards on phones, `PaginationLinks` |
| `AdminReviewDetail`, `ModerationForm` | `/admin/reviews/{id}` | details, content-rules warning, photo approve/reject radios, reason `select`, buttons per allowed intent, history list |

Product card change: `RatingSummary variant="card"` sits under the name and above the price,
inside the product link's text block; nothing is added when there is no summary, so card heights
in a row can differ by one line (the grid already aligns buttons to the bottom).

## Message keys (both `en.json` and `ar.json`)

- `accountMenu.reviews`
- `auth.login.reasons.reviews`
- `reviews.stars.label`, `reviews.stars.option` (plural), `reviews.count` (plural),
  `reviews.cardCount` (sr-only plural)
- `reviews.section.heading`, `.empty`, `.seeAll` (plural), `.allTitle`, `.allDescription`
- `reviews.prompt.neutral`, `.neutralLink`, `.guest`, `.guestLink`, `.write`, `.ineligible`,
  `.yourReview`, `.edit`
- `reviews.status.pending`, `.published`, `.rejected`
- `reviews.reason.contentRules`, `.notAboutProduct`, `.offensiveLanguage`,
  `.personalInformation`, `.spam` (customer wording)
- `reviews.form.title`, `.editTitle`, `.ratingLegend`, `.bodyLabel`, `.bodyHint`, `.count`,
  `.photosLabel`, `.photosHint` (content rules: no faces, nothing religious), `.noScriptPhotos`,
  `.photoCount`, `.removePhoto`, `.submit`, `.submitEdit`, `.pending`, `.editNote` (an edit goes
  back for approval), `.ineligibleTitle`, `.ineligibleBody`, `.backToProduct`
- `reviews.errors.ratingRequired`, `.bodyTooShort`, `.bodyTooLong`, `.tooManyPhotos`,
  `.photoType`, `.photoTooLarge`, `.photoTooSmall`, `.photoUnreadable`, `.notEligible`,
  `.tooManySubmissions`, `.reviewChanged`, `.saveFailed`
- `reviews.mine.title`, `.description`, `.empty`, `.readyHeading`, `.readyEmpty`,
  `.notice.submitted`, `.notice.deleted`, `.notice.missing`
- `reviews.delete.button`, `.confirmTitle`, `.confirmBody`, `.confirm`, `.keep`
- `reviews.photo.alt`, `.open`, `.close`, `.previous`, `.next`
- `orders.review.write`, `orders.review.yours`
- `admin.nav.reviews`, `admin.home.reviewsDescription`, `admin.reviewsAwaiting` (plural)
- `admin.reviews.title`, `.tabs.*`, `.columns.*`, `.empty.*`, `.detail.*`,
  `.contentRuleWarning`, `.photoApprove`, `.photoReject`, `.reasonLabel`, `.reason.*` (staff
  labels), `.publish`, `.reject`, `.takeDown`, `.updatePhotos`, `.history.*`,
  `.notice.published|rejected|takenDown|photosUpdated`, `.errors.reviewChanged`,
  `.errors.photoDecisionMissing`, `.errors.reasonRequired`, `.errors.transitionNotAllowed`

About 95 keys per language. Plurals use ICU (`{count, plural, …}` with Arabic's six forms).

## Accessibility

- Stars are announced as text, never as a row of images (US3 scenario 7).
- The rating input is a radio group with a legend; errors are linked with `aria-describedby` and
  announced in a polite live region after a failed submit.
- The photo dialog traps focus, returns focus to the thumbnail and closes with Escape.
- axe checks (no serious issues, both languages): `/reviews/{slug}`, the product page reviews
  section, `/reviews`, `/admin/reviews`, `/admin/reviews/{id}` (SC-006).
