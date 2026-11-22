# Feature Specification: Product Reviews with Customer Photos

**Feature Branch**: `017-product-reviews`

**Created**: 2026-11-22

**Status**: Draft

**Input**: User description: "Product reviews with customer photos. Requirements: only customers
with a delivered order containing the product can review it; a review includes a 1–5 star rating,
text, and optional photos; reviews and photos need admin approval before they appear, so content
follows the constitution; average rating and review count shown on product cards and product
pages. Out of scope: replies to reviews and "helpful" votes."

## Clarifications

### Session 2026-11-22

- Q: When a customer edits a published review, what do shoppers see while the edit awaits
  approval? → A: The published version is hidden and stops counting in the rating until the edit
  is approved; only one version of a review exists at a time.
- Q: Should product pages describe their rating to search engines? → A: Yes; a product page with
  published reviews tells search engines its average rating, review count and the reviews shown
  on that page (published content only).
- Q: Should the store limit how often a customer can submit or edit reviews? → A: Yes; at most 10
  review submissions or edits per customer per hour, after which a translated message asks them
  to try again later.
- Q: If a customer saves an edit after staff decided on the version they had open, who wins?
  → A: The customer's edit wins: it is saved and returns the review to "Awaiting approval". An
  edit is refused only when the same customer changed the review in another tab or window in the
  meantime. A staff decision based on a version the customer has since edited is refused.
- Q: Which name do staff see when moderating? → A: The reviewer's full account name, next to the
  public display name that shoppers will see; shoppers only ever see the display name.
- Q: How do the no-JavaScript cases fit the product page and photo size rules? → A: Without
  JavaScript the prerendered product page shows a neutral "Review this bouquet" link to everyone,
  and the linked page decides on eligibility. Without JavaScript on the hosting platform, photos
  posted together must stay under about 4 MB.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Write a review of a delivered product (Priority: P1)

A customer whose bouquet has been delivered wants to say how it was. On the product page, or on
their delivered order's page, they see "Write a review". They choose a star rating from 1 to 5,
write a few sentences, optionally add photos of the bouquet they received, and submit. The store
thanks them and explains that the review will appear once the team has checked it. Until then the
customer can see their review marked "Awaiting approval" on the product page and in "My reviews".

**Why this priority**: Without reviews from real buyers there is nothing to approve or show; this
is the source of all the feature's content, and the "delivered order" rule is what makes reviews
trustworthy.

**Independent Test**: With an account that has a Delivered order containing a product, open the
product page in English and in Arabic, submit a 4-star review with text and two photos, and
confirm it is saved as awaiting approval, visible only to its author, and not counted in the
product's rating. With an account whose order for the same product is still Pending, confirm no
way to review is offered and a direct attempt is refused.

**Acceptance Scenarios**:

1. **Given** a logged-in customer with at least one Delivered order containing the product and no
   review of it yet, **When** they open the product page or that order's page, **Then** they see a
   "Write a review" action for the product.
2. **Given** the review form, **When** the customer chooses a rating, writes text within the
   allowed length and submits (with or without photos), **Then** the review is saved as "Awaiting
   approval", a translated confirmation explains that it will appear after a check, and the
   product's public rating and count do not change yet.
3. **Given** the review form, **When** the customer submits without a rating, with text that is too
   short or too long, with more photos than allowed, or with a photo that is not an accepted image
   or is too large, **Then** nothing is saved, each problem is explained next to its field in the
   page's language, and everything already entered (except files the browser cannot keep) is kept.
4. **Given** a customer who is logged in but has no Delivered order containing the product
   (never bought it, or the order is Pending, Preparing, Out for delivery or Cancelled), **When**
   they view the product page, **Then** no "Write a review" action is shown, and a review sent
   anyway is refused with a translated explanation that only customers who received the product
   can review it.
5. **Given** a guest, **When** they view the product page, **Then** they see a short note that
   customers can review products they have received, with a link to log in; after logging in they
   return to the product page.
6. **Given** a customer who already reviewed the product, **When** they open the product page,
   **Then** they see their own review with its status ("Awaiting approval", "Published" or "Not
   published") instead of "Write a review".
7. **Given** the rating control, **When** a keyboard or screen-reader user reaches it, **Then** they
   can choose 1 to 5 stars with the keyboard, and each choice is announced with a translated label
   (for example "4 out of 5 stars").
8. **Given** scripts have not loaded or are turned off, **When** the customer writes and submits a
   review with photos, **Then** it is still saved with its rating, text and photos.
9. **Given** the form is being submitted or a photo is uploading, **When** the customer looks at
   it, **Then** a pending state is shown and the form cannot be submitted twice.

---

### User Story 2 - Staff approve or reject reviews and photos (Priority: P1)

A staff member opens "Reviews" in the admin panel and sees the reviews waiting for approval,
oldest first, with the product, rating, text, photos and the date. For each review they publish
it or reject it. Because photos must follow the store's content rules (for example, no visible
faces and nothing religious), they can also reject individual photos while publishing the text.
Published reviews can later be taken down if a problem is found.

**Why this priority**: The requirement is that nothing a customer writes or uploads appears before
approval. Without moderation, reviews could never be shown, so this is part of the minimum feature.

**Independent Test**: With three awaiting reviews (one with photos), as staff, publish one, reject
one, and publish the third while rejecting one of its photos; confirm on the product page that only
the published reviews and the approved photo appear, and that the rating and count include only
the published reviews. Confirm a customer account cannot open the moderation pages.

**Acceptance Scenarios**:

1. **Given** a staff member, **When** they open the reviews page in the admin panel, **Then** they
   see the reviews awaiting approval (oldest first) with product name, rating, full text, every
   photo at a size large enough to check, the reviewer's full account name and the public display
   name shoppers will see, and the submission date, and can switch to published or rejected
   reviews.
2. **Given** an awaiting review, **When** staff publish it, **Then** it appears on the product page
   within the store's usual refresh time and is counted in the product's average rating and review
   count.
3. **Given** an awaiting review with photos, **When** staff reject one or more photos and publish
   the review, **Then** the review appears with only the approved photos; rejected photos are never
   shown publicly.
4. **Given** an awaiting review, **When** staff reject it, choosing a reason from a fixed list
   (for example: breaks the content rules, not about the product, offensive language, personal
   information), **Then** it never appears publicly, it is not counted, and its author sees it as
   "Not published" with that reason, translated.
5. **Given** a published review, **When** staff take it down (or reject one of its photos), **Then**
   it (or that photo) disappears from the product page within the usual refresh time and the
   rating and count are recalculated.
6. **Given** two staff members acting on the same review at once, **When** the second one submits,
   **Then** their change is refused with a translated note that the review has already changed,
   and the current state is shown.
7. **Given** the admin overview, **When** staff open it, **Then** it shows how many reviews are
   awaiting approval, linking to the reviews page.
8. **Given** a customer or a guest, **When** they try to open the reviews pages or send a
   moderation action, **Then** they are refused like every other admin page and action.
9. **Given** scripts are turned off, **When** staff publish, reject or take down a review or photo,
   **Then** it still works.

---

### User Story 3 - See ratings and reviews while shopping (Priority: P1)

A shopper browsing the shop sees, on each product card that has published reviews, the average
star rating and the number of reviews. On the product page they see the same summary near the
price and, further down, the published reviews: the stars, the text, the reviewer's first name,
the date, and any approved customer photos, which they can open larger.

**Why this priority**: Showing ratings and reviews is the value shoppers get from the feature and
is explicitly required on cards and product pages.

**Independent Test**: For a product with three published reviews (5, 4 and 4 stars) and one
awaiting review, confirm in both languages that its card and product page show 4.3 out of 5 from
3 reviews, that the product page lists exactly those three reviews newest first with their
approved photos, and that a product without published reviews shows no rating on its card and a
"No reviews yet" note on its page.

**Acceptance Scenarios**:

1. **Given** a product with at least one published review, **When** its card appears in any
   listing (shop, category, occasion, search, home page, wishlist), **Then** the card shows its
   average rating as stars and as a number with one decimal, and the number of published reviews,
   formatted for the page's language.
2. **Given** a product with no published reviews, **When** its card appears, **Then** no rating is
   shown on the card (no empty stars, no "0 reviews").
3. **Given** a product page, **When** it loads, **Then** the average rating and review count appear
   near the product name and price, linking to the reviews section; with no published reviews the
   reviews section says there are no reviews yet.
4. **Given** a product page with published reviews, **When** the shopper reaches the reviews
   section, **Then** each published review shows its star rating, its text exactly as written,
   the reviewer's display name, the date it was published, and its approved photos; reviews are
   ordered newest first, 10 at a time, with a way to see more.
5. **Given** a review photo, **When** the shopper activates it, **Then** it opens at a larger size
   and can be closed with the keyboard; photos have translated accessible descriptions that name
   them as customer photos.
6. **Given** a review written in a different language from the page (for example an Arabic review
   on the English page), **When** it is shown, **Then** it appears as written, in its own reading
   direction, without breaking the page layout.
7. **Given** a screen-reader user, **When** they reach a star rating, **Then** it is announced as
   text (for example "Rated 4.3 out of 5, 3 reviews"), not as a row of images.
8. **Given** the Arabic page, **When** ratings and reviews render, **Then** stars fill from the
   start side in reading order, numbers and dates are formatted for Arabic, and the layout reads
   right to left.
9. **Given** scripts are turned off, **When** the shopper views a product page, **Then** ratings,
   reviews, more reviews and photos are all reachable.

---

### User Story 4 - Manage my own reviews (Priority: P2)

A customer wants to fix a typo, change their rating, add a photo, or remove a review entirely. From
"My reviews" in the account menu (or their review on the product page) they see each review they
have written with its status. They can edit it, which sends it back for approval, or delete it
after a confirmation. They can also see which delivered products they have not reviewed yet.

**Why this priority**: Useful and expected, but the feature delivers value without it; customers
can still write reviews and shoppers can still read them.

**Independent Test**: With one published and one rejected review, open "My reviews" in both
languages; edit the published one and confirm it returns to "Awaiting approval" and leaves the
public page and rating until approved again; delete the rejected one after confirming; confirm a
delivered, unreviewed product is listed with "Write a review".

**Acceptance Scenarios**:

1. **Given** a customer with reviews, **When** they open "My reviews", **Then** each review shows
   the product (linked), rating, text, photos, status and, when not published, the reason.
2. **Given** any of their reviews, **When** they edit and save it, **Then** it returns to "Awaiting
   approval", its previous published version stops appearing publicly and stops counting, and the
   new version needs approval before it appears.
3. **Given** any of their reviews, **When** they choose delete and confirm, **Then** it is removed
   with its photos, disappears from the product page within the usual refresh time and the rating
   and count are recalculated; choosing not to confirm changes nothing.
4. **Given** delivered products the customer has not reviewed, **When** they open "My reviews",
   **Then** those products are listed with a "Write a review" action.
5. **Given** a guest, **When** they open "My reviews", **Then** they are sent to the login page and
   back to "My reviews" afterwards.

---

### Edge Cases

- **Same product in several delivered orders**: the customer can still write only one review of
  that product; it is not tied to a single order.
- **Order moved out of Delivered after a review was written** (for example a staff correction):
  the existing review is kept; eligibility is checked only when a review is written or edited.
- **Product deleted from the store**: its reviews and their photos are removed with it.
- **Customer account removed**: their reviews and photos are removed with it.
- **Customer changes their name**: published reviews show the current display name.
- **Review text containing links, markup or very long words**: shown as plain text, never as
  links or formatting, and wrapped so it cannot break the layout.
- **Photo with a face, a religious symbol, or someone's personal details**: staff reject that
  photo; it is never shown publicly (constitution Principle VII).
- **Editing a review while staff are approving it**: the customer's edit always wins. It is saved
  and returns the review to "Awaiting approval", even if staff decided on the older version in
  the meantime; a staff decision based on a version the customer has since edited is refused with
  a note that the review has changed. A customer edit is refused only when the same customer
  changed the review in another tab or window after opening the form; the form then shows the
  current review.
- **Photo upload fails partway**: the review is not saved with a missing photo silently; the
  customer is told which photo failed and can retry or remove it.
- **Many reviews**: the product page shows 10 at a time; the rating and count always cover all
  published reviews, not only the ones on screen.
- **Average rounding**: the average is shown with one decimal (4.25 shows as 4.3); stars show the
  same value, filled to the nearest half star.
- **Too many saves**: an 11th review submission or edit within an hour is refused with a
  translated "try again later" message; the form keeps the rating and text (FR-009a).
- **Language switch**: reviews do not change; only labels, numbers and dates follow the new
  language.
- **Staff accounts**: staff who are also customers can review products they received, and their
  reviews need approval like anyone else's; staff cannot edit a customer's text or rating.

## Requirements *(mandatory)*

### Functional Requirements

**Eligibility**

- **FR-001**: A customer MUST be able to review a product only if they are logged in and have at
  least one order with the status Delivered that contains that product. This MUST be checked on
  the server whenever a review is written or edited.
- **FR-002**: Each customer MUST have at most one review per product.
- **FR-003**: The product page and the page of a Delivered order MUST offer "Write a review" for
  each eligible product the customer has not reviewed; other customers and guests MUST NOT be
  offered it (guests see a note with a login link). Exception: without JavaScript, the product
  page cannot know who is viewing it (it stays prerendered, FR-023), so it shows everyone a
  neutral "Review this bouquet" link; the page it opens checks eligibility on the server and shows
  guests the login page and ineligible customers an explanation, never the form.

**Writing a review**

- **FR-004**: A review MUST have a whole-number star rating from 1 to 5 and text of 10 to 2,000
  characters (after trimming spaces), and MAY have up to 4 photos.
- **FR-005**: Photos MUST be JPEG, PNG or WebP, at most 8 MB each before processing and at least
  600 pixels on the shorter side. The store MUST check each photo, remove its embedded data (such
  as location), and store a re-encoded copy. With JavaScript, the browser shrinks photos before
  sending them, so every photo up to 8 MB is accepted. Without JavaScript on the hosting
  platform, photos posted together must stay under about 4 MB (the platform's request limit); the
  form says so.
- **FR-006**: Every new or edited review MUST be saved as "Awaiting approval"; nothing in it MUST
  appear publicly or count in ratings until staff publish it.
- **FR-007**: After submitting, the customer MUST see a translated confirmation that explains the
  review will appear after a check.
- **FR-008**: The form MUST show field-level, translated errors, keep the entered rating and text
  after an error, show a pending state while submitting or uploading, and prevent double
  submission.
- **FR-009**: Writing, editing and deleting a review MUST work without scripts.
- **FR-009a**: A customer MUST be able to submit or edit reviews at most 10 times per hour (new
  reviews and edits counted together; deleting is not limited). Beyond that, nothing is saved,
  the entered rating and text are kept, and a translated message asks them to try again later.

**Moderation**

- **FR-010**: The admin panel MUST have a reviews section, available only to staff, listing
  reviews by status (Awaiting approval, Published, Rejected), with awaiting reviews oldest first.
- **FR-011**: For each review, staff MUST see the product, rating, full text, every photo, the
  reviewer's full account name and public display name, and the submission date, and MUST be able to publish it, reject it with
  a reason from a fixed list, or take a published review down (which rejects it with a reason).
- **FR-012**: Staff MUST be able to approve or reject each photo separately; only photos that are
  approved on a published review are ever shown publicly. Publishing a review MUST require a
  decision on each of its photos.
- **FR-013**: Staff MUST NOT be able to change a review's rating, text or photos; they can only
  publish, reject or take down.
- **FR-014**: Moderation decisions MUST be refused when the review changed since the staff member
  loaded it (a customer edit or another staff decision), with a translated note. Customer edits
  are never refused because of a staff decision (see Edge Cases).
- **FR-015**: The admin overview MUST show the number of reviews awaiting approval.
- **FR-016**: Every moderation page and action MUST be authorized on the server like the rest of
  the admin panel, and MUST work without scripts.
- **FR-017**: The store MUST record who made each moderation decision and when; these records are
  visible to staff only.

**Showing ratings and reviews**

- **FR-018**: A product's average rating and review count MUST include only its published reviews.
- **FR-019**: Product cards in every listing MUST show the average rating (stars plus the number to
  one decimal) and the review count when the product has at least one published review, and MUST
  show nothing rating-related otherwise.
- **FR-020**: Product pages MUST show the average rating and review count near the name and price,
  linking to a reviews section, and the reviews section MUST list published reviews newest first,
  10 at a time with a way to load or open more, or say there are no reviews yet.
- **FR-021**: Each published review MUST show its rating, its text as plain text in its own reading
  direction, the reviewer's display name (first name and the initial of the last name, never the
  email or full name; only staff see the full name), the publication date formatted for the page's language, and its approved
  photos, which can be opened larger.
- **FR-022**: Star ratings MUST have a translated text equivalent for assistive technology, and
  MUST render correctly in both reading directions.
- **FR-023**: Changes to published reviews (publishing, taking down, deleting, editing) MUST be
  reflected on product pages and cards no later than the store's usual catalog refresh time (5
  minutes), and product listings and pages MUST NOT load slower than before for anyone.
- **FR-024**: Product sorting and filters stay as they are; ratings do not change sorting or
  filtering.

**Managing own reviews**

- **FR-025**: The account menu MUST include "My reviews", listing the customer's reviews with
  product, rating, text, photos, status and (when not published) the translated reason, and
  listing delivered products not yet reviewed with "Write a review".
- **FR-026**: A customer MUST be able to edit their own review (rating, text, adding or removing
  photos within the limit); editing returns it to "Awaiting approval" and removes the previous
  version from public view and from the rating until approved again. The store keeps only the
  current version of a review; it never shows an older version while an edit awaits approval.
- **FR-027**: A customer MUST be able to delete their own review after a confirmation step; its
  photos are deleted with it.
- **FR-028**: A customer MUST only ever see the status, rejected photos and rejection reasons of
  their own reviews; other people's unpublished reviews and rejected photos MUST never be visible
  to anyone but their author and staff.

**Content and privacy**

- **FR-029**: Rejection reasons MUST include breaking the store's content rules (faces shown,
  religious content), which reviews and photos must follow like all store content (constitution
  Principle VII).
- **FR-030**: Review photos MUST be served without their original embedded data; the original
  file name MUST NOT be shown.
- **FR-031**: Logs MUST carry ids only, never review text, names or photo contents.
- **FR-032**: Review, review-photo and moderation pages for customers and staff MUST NOT be indexed
  by search engines; the published reviews on product pages may be.
- **FR-032a**: A product page with at least one published review MUST describe to search engines,
  in machine-readable form, its average rating, its review count and the published reviews shown
  on that page (rating, text, display name, publication date). These values MUST match what the
  page shows; products without published reviews MUST carry no rating data, and unpublished
  content MUST never be included.

**Quality**

- **FR-033**: All review text in the interface (form, statuses, reasons, notices, errors, empty
  states, star labels, admin pages) MUST exist in English and Arabic and lay out correctly right
  to left.
- **FR-034**: The eligibility rule, the one-review-per-product rule, rating limits, the average and
  count calculation (published only, rounding), the hourly save limit, and the status changes on edit and moderation MUST
  be covered by automated tests (constitution Principle IV).

### Key Entities

- **Review**: One customer's review of one product: star rating (1–5), text, status (Awaiting
  approval, Published, Rejected), the rejection reason when rejected, when it was submitted, last
  edited and published. At most one per customer and product.
- **Review photo**: A customer-uploaded photo attached to a review, in order, with its own
  approval state (awaiting, approved, rejected). At most 4 per review.
- **Moderation decision**: A record of a staff member publishing, rejecting or taking down a
  review, or approving or rejecting a photo, with the time and reason.
- **Product rating summary**: The average of published ratings and their count for one product,
  derived from published reviews (not entered by anyone).
- **Customer account** (existing): writes reviews; its name gives the display name.
- **Order / order item** (existing): a Delivered order containing the product makes the customer
  eligible.
- **Product** (existing): what is reviewed; its card and page show the rating summary.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An eligible customer can write and submit a review with a rating, text and two
  photos in under 3 minutes on a phone.
- **SC-002**: In 100% of test cases, a customer without a Delivered order containing the product
  cannot create a review of it, whatever page or request they use.
- **SC-003**: In 100% of test cases, no review text or photo is visible to shoppers before staff
  publish it, and no rejected photo is ever visible publicly.
- **SC-004**: The rating and count shown on a product's card and page match its published reviews
  exactly in every checked case, within 5 minutes of any change.
- **SC-005**: Staff can review and decide on an awaiting review with photos in under 1 minute.
- **SC-006**: Every review action (write, edit, delete, publish, reject, take down) can be done
  with a keyboard alone and with scripts turned off, and automated accessibility checks of the
  review form, the product page reviews section and the admin reviews page report no serious
  issues in either language.
- **SC-007**: Shop, category, occasion and product pages load no slower than before the feature.
- **SC-008**: On every checked product page, the rating data given to search engines matches the
  visible rating, count and reviews, and passes a standard rich-results validation without errors.

## Assumptions

- Replies to reviews (including store replies) and "helpful" votes are out of scope, as are
  sorting or filtering products by rating, filtering reviews by stars, review reminder emails,
  emails about moderation decisions, reviews from guests or from customers who did not receive the
  product, reviews of individual orders or delivery service, videos, and translating reviews.
- One review per customer per product, not per order; buying the product again does not allow a
  second review, but the customer can edit the existing one.
- A review becomes possible once an order containing the product reaches Delivered; there is no
  time limit after delivery.
- Reviews are shown as written in both languages; a review written in Arabic also appears on the
  English page and vice versa. Reviews are user content, not product data, so constitution
  Principle I's bilingual-data rule does not require translations.
- The public display name is the first name plus the initial of the last name taken from the
  account name; customers who want a different name change their account name.
- Customer photos are not required to follow the studio style of product photos, but they must
  follow the content rules (no facial details, nothing religious), which staff enforce at
  approval. Customers are told this next to the photo field.
- Without JavaScript, the product page shows a neutral review link to everyone and photos posted
  together must stay under about 4 MB on the hosting platform (FR-003, FR-005); with JavaScript,
  which almost every visitor has, neither limit applies.
- Photo limits (4 per review, 8 MB, at least 600 pixels on the short side) and text limits (10 to
  2,000 characters) are protective defaults that can change later.
- Staff can only publish, reject or take down reviews and photos; they never edit customer text.
- The existing accounts, login page notes, admin access rules, photo checking used for product
  photos, catalog refresh timing and product card and page layouts (which already leave room for a
  reviews area) are reused.
