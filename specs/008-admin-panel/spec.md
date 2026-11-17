# Feature Specification: Basic Admin Panel

**Feature Branch**: `008-admin-panel`

**Created**: 2026-11-17

**Status**: Draft

**Input**: User description: "Basic admin panel for managing the store. Requirements: only admin
users can access the admin panel; others are redirected. Manage products: add, edit, delete, with
English and Arabic fields, images, price, categories, occasions, and flower info. Manage categories
and occasions in both languages. View all orders with their details. Change order status. A way to
create the first admin user (for example, through seed data). Out of scope: dashboard statistics,
coupons, delivery settings, customer management, and full role management."

## Clarifications

### Session 2026-11-17

- Q: Can the admin add, delete or reorder categories and occasions, or only edit their text? → A:
  Edit text only (names, and descriptions for occasions); the four categories and eight occasions
  stay fixed.
- Q: What should running the sample-data loader again do once admins edit the catalog? → A: Load
  sample products only when the store has no products; create missing categories and occasions but
  never overwrite their existing text.
- Q: Should admins have to log in again more often than customers? → A: Yes; admin pages and
  changes need a login from the last 12 hours, otherwise the admin logs in again and returns to the
  same page; storefront shopping is unaffected.
- Q: What happens to an uploaded photo that is not 4:5? → A: Any shape is accepted; the store fills
  the 4:5 frame by trimming the edges evenly around the centre, and the preview shows exactly that
  view (no cropping tool).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Only admins get in (Priority: P1)

A store owner logs in with their normal account, which has been marked as an admin, and opens the
admin panel from the account menu. Anyone else who tries the admin address is turned away: a
logged-out visitor is sent to log in, and a logged-in customer who is not an admin is sent to the
home page. The very first admin is created by a one-off setup step run by whoever operates the
store, because there is no admin yet who could grant the role.

**Why this priority**: Every other story depends on it, and an admin panel open to the wrong people
would let anyone change prices or read customers' addresses.

**Independent Test**: Run the setup step for an existing account; log in as that account and open
the panel in both languages; then try every admin address and every admin action while logged out
and while logged in as an ordinary customer, and confirm each is refused.

**Acceptance Scenarios**:

1. **Given** an existing, verified customer account and no admin yet, **When** the operator runs the
   setup step naming that account's email, **Then** the account becomes an admin and the step
   reports success, without printing or storing any password.
2. **Given** the setup step names an email with no account, or an account whose email is not
   verified, **When** it runs, **Then** nothing changes and the step explains why.
3. **Given** a logged-in admin, **When** they open the account menu, **Then** it shows an "Admin
   panel" link; ordinary customers never see this link.
4. **Given** a logged-in admin, **When** they open the admin panel, **Then** they see its home with
   links to Products, Categories, Occasions and Orders, in the current language and reading
   direction.
5. **Given** a logged-out visitor, **When** they open any admin address, **Then** they are sent to
   the login page and, after logging in as an admin, return to the address they asked for.
6. **Given** a logged-in customer who is not an admin, **When** they open any admin address,
   **Then** they are sent to the home page and see no admin content.
7. **Given** a non-admin or logged-out visitor, **When** they send an admin change directly
   (without the panel's pages), **Then** the store refuses it and changes nothing.
8. **Given** an admin whose admin role is removed while they are logged in, **When** they next load
   an admin page or submit an admin change, **Then** they are treated as a non-admin.
9. **Given** an admin whose login is more than 12 hours old, **When** they open an admin page or
   submit an admin change, **Then** nothing is changed, they are sent to the login page with a
   translated note asking them to log in again, and after logging in they return to the admin
   address they asked for; on the storefront the same login keeps working as usual.

---

### User Story 2 - See every order and update its status (Priority: P1)

The admin opens Orders and sees all customers' orders, newest first. They open an order to see
everything needed to prepare and deliver it — products, quantities, prices, total, recipient,
phone, address, delivery date, gift message and the customer who placed it — and change its status
when it is delivered or cancelled.

**Why this priority**: Orders are already arriving (feature 007) and today their status can only be
changed directly in the database. Customers at the 5-pending-orders limit stay blocked until an
order leaves "pending", so this is the most urgent day-to-day need.

**Independent Test**: Place orders as two different customers; as an admin, find both in the list,
open one, mark it delivered and the other cancelled; confirm the customers' "My orders" pages show
the new statuses and that the first customer can place a new order again if they were at the limit.

**Acceptance Scenarios**:

1. **Given** orders from several customers, **When** the admin opens Orders, **Then** they see every
   order, newest first, each with order number, date placed, delivery date, recipient name, total
   and status, all formatted for the current language, 25 orders per page with links to the
   next and previous pages.
2. **Given** the order list, **When** the admin chooses a status (pending, delivered, cancelled) or
   "all", **Then** only orders with that status are listed, and the choice is kept in the page
   address so it can be bookmarked.
3. **Given** the order list, **When** the admin types an order number (with or without the dash,
   in any letter case), **Then** that order is found and shown.
4. **Given** the order list, **When** the admin opens an order, **Then** they see the order number,
   status, dates placed and of delivery, each line's product name (in the current language, as
   copied when ordered), quantity, unit price and line total, the order total, payment method,
   recipient name and phone, full delivery address with notes, the gift message (or that there is
   none), and the customer's account name and email.
5. **Given** an order's page, **When** the admin chooses a new status and confirms, **Then** the
   status changes, a translated confirmation appears, and the customer's own order pages show the
   new status.
6. **Given** an order whose status another admin changed after this page was opened, **When** the
   admin saves a status change, **Then** nothing is changed and a translated message shows the
   current status and asks them to check before trying again.
7. **Given** an order line whose product has since been deleted, **When** the admin views the
   order, **Then** the line still shows the name, quantity and price copied when it was ordered.

---

### User Story 3 - Edit an existing product (Priority: P1)

The admin finds a product in the product list and changes any of its details: names and
descriptions in both languages, price, category, occasions, colors, flower info, whether it is
featured, its web address name, and its photos. After saving, the shop shows the change.

**Why this priority**: Prices and descriptions change often, and today any change needs a
developer. Editing is the most frequent catalog task.

**Independent Test**: Edit one product's Arabic name, price, occasions and second photo; confirm
the change shows on its product page, its category page, the occasion pages and the home page (if
featured) in both languages within one minute, and that existing orders keep their old prices.

**Acceptance Scenarios**:

1. **Given** the admin opens Products, **When** the list loads, **Then** every product is listed in
   the store's display order with its main photo, name in the current language, category, price and
   whether it is featured, and the admin can search the list by name in either language and narrow
   it by category.
2. **Given** the admin opens a product, **When** the edit form loads, **Then** every field shows its
   current value, with English and Arabic fields side by side or in clearly labelled pairs, and
   Arabic fields typed right to left.
3. **Given** valid changes, **When** the admin saves, **Then** a translated confirmation appears and
   the storefront (shop, category, occasion, product and home pages, and search) shows the change
   within one minute.
4. **Given** invalid input (for example an empty Arabic name, a price of zero, care tips with a
   different number in each language, or a shortest lifespan longer than the longest), **When** the
   admin saves, **Then** nothing is saved, each invalid field shows a translated message next to it,
   focus moves to the first one, and everything typed is kept.
5. **Given** a product's price changes, **When** the admin saves, **Then** carts show the new price
   and existing orders keep the price they were placed with.
6. **Given** another admin saved the same product after this form was opened, **When** the admin
   saves, **Then** nothing is overwritten and a translated message asks them to reload the product
   and make their changes again.

---

### User Story 4 - Add a new product (Priority: P2)

The admin adds a product with everything a shopper sees: names, description, price, category,
occasions, colors, flower info and at least two photos, each with a text alternative in both
languages. Once saved, it appears in the shop.

**Why this priority**: Growing the catalog matters, but the store already has a full sample
catalog; editing and order handling come first.

**Independent Test**: Add a product with three uploaded photos in both languages; confirm it
appears at the end of the shop in both languages, on its category and occasion pages, in search,
and that it can be added to the cart and ordered.

**Acceptance Scenarios**:

1. **Given** the product list, **When** the admin chooses "Add product", **Then** an empty form
   opens with the same fields as the edit form.
2. **Given** the admin types the English name, **When** the web address name is still empty,
   **Then** one is suggested from the English name, and the admin may change it.
3. **Given** the admin uploads photos, **When** each finishes, **Then** it shows as a preview in the
   shop's photo shape (4:5), and the admin can reorder the photos (the first is the main photo, the
   second the hover photo), remove any, and enter its text alternative in both languages. A
   reminder states that photos must show only flowers, plants or still life, never people, in the
   shop's one consistent style, with bouquets photographed from above (flat lay).
4. **Given** a complete, valid form, **When** the admin saves, **Then** the product is created,
   placed at the end of the store's display order, and appears on the storefront within one minute.
5. **Given** a web address name already used by another product, **When** the admin saves, **Then**
   nothing is saved and the field explains that the name is taken.
6. **Given** a photo of the wrong type, too large, or too small, **When** the admin uploads it,
   **Then** it is refused with a translated message stating the accepted types and sizes, and the
   rest of the form is kept.

---

### User Story 5 - Delete a product (Priority: P2)

The admin removes a product the store no longer sells. It disappears from the storefront; carts
that held it show the existing "no longer available" notice; past orders keep their lines.

**Why this priority**: Needed to keep the shop accurate, but less frequent than editing and adding.

**Independent Test**: Put a product in a guest cart and in a past order; delete it as admin;
confirm it is gone from every storefront page and search, its address shows "not found", the cart
shows the removal notice, and the past order still shows the line.

**Acceptance Scenarios**:

1. **Given** a product's edit page, **When** the admin chooses "Delete", **Then** a confirmation asks
   them to confirm, naming the product and saying the action cannot be undone.
2. **Given** the admin confirms, **When** the deletion finishes, **Then** they return to the product
   list with a translated confirmation, and within one minute the product is gone from the shop,
   category, occasion and home pages and search, and its address shows the "not found" page.
3. **Given** the product was in customers' carts, **When** they next open their cart, **Then** the
   existing feature 006 notice tells them it is no longer available.
4. **Given** the product appears in past orders, **When** anyone views those orders, **Then** the
   lines still show the name, quantity and price copied at ordering.
5. **Given** the admin cancels the confirmation, **When** it closes, **Then** nothing changes.

---

### User Story 6 - Edit categories and occasions (Priority: P3)

The admin corrects or improves the names of the categories and the names and descriptions of the
occasions, in English and Arabic.

**Why this priority**: These texts rarely change, and they are already complete from the sample
data.

**Independent Test**: Change one category's Arabic name and one occasion's English description;
confirm the shop's category choices, the filters, the occasion pages and the home page show the new
text within one minute.

**Acceptance Scenarios**:

1. **Given** the admin opens Categories, **When** the list loads, **Then** every category is shown
   in its display order with its English and Arabic names and how many products it holds.
2. **Given** the admin edits a category's names, **When** they save valid names, **Then** the
   storefront shows them within one minute.
3. **Given** the admin opens Occasions, **When** the list loads, **Then** every occasion is shown in
   its display order with its names, its illustration and how many products it holds.
4. **Given** the admin edits an occasion's names and description in both languages, **When** they
   save valid text, **Then** the storefront shows it within one minute.
5. **Given** either form, **When** a name is empty in either language or too long, **Then** nothing
   is saved and the field shows a translated message.
6. **Given** the Categories or Occasions page, **When** the admin looks for actions, **Then** there
   is no way to add, delete or reorder them, and their web address names cannot be changed: the four
   categories (feature 004 FR-001, FR-003) and the eight occasions with their illustrations
   (constitution Principle VII) stay fixed.

---

### Edge Cases

- **Admin panel in Arabic**: every admin page, label, message and confirmation exists in both
  languages and lays out right to left; product data is entered in both languages regardless of
  the panel's language.
- **No JavaScript**: every admin form (editing text, prices, statuses, deleting with confirmation)
  works through ordinary form submissions. Photo upload and reordering may need scripts; without
  them the admin can still upload photos one at a time and set their order with number fields.
  Without scripts, the hosting platform may refuse a single photo below the 10 MB limit (about
  4 MB on Vercel, plan research R6); the form's no-script hint states that lower limit.
- **Price entry**: the admin types the price in the store currency's normal units (for example
  45 or 45.50 for USD); the store converts it to whole minor units. A price with more decimal
  places than the currency allows, zero, a negative price, or more than 100,000 in normal units is
  rejected with a translated message. Arabic-Indic digits are accepted.
- **Web address name** (slug): lowercase Latin letters, digits and single dashes, 3–80 characters,
  unique among products. Changing it changes the product's address; the old address then shows
  "not found", and the form warns about this before saving.
- **Care tips**: 1 to 6 tips, the same number in English and Arabic; empty tips are ignored.
- **Colors and occasions**: at least one color is required; occasions are optional (a product may
  suit none).
- **Photos**: 2 to 8 per product (FR-034 of feature 004 requires at least two). JPEG, PNG or WebP,
  at most 10 MB each, at least 800 × 1000 pixels. Removing photos below two blocks saving.
- **Photo shape**: photos of any shape (square, landscape, portrait) are accepted. The store fills
  the 4:5 frame by trimming the edges evenly around the centre; the admin's preview shows exactly
  the trimmed view shoppers will see. There is no cropping tool; to change what is shown, the admin
  uploads a different photo.
- **Uploaded photo but form not saved**: a photo uploaded to a form that is then abandoned never
  appears on the storefront and is cleaned up later.
- **Featured products**: the home page shows featured products as feature 005 defines; un-featuring
  the last featured product leaves the home page section following its existing empty rules.
- **Deleting the last product of a category or occasion**: allowed; that page shows its existing
  empty message.
- **An admin deletes a product another admin is editing**: the other admin's save fails with a
  translated message that the product no longer exists.
- **Order status changes**: any status can change to any other, after a confirmation. Moving an
  order back to "pending" counts toward that customer's 5-pending-orders limit again; admins are
  not blocked by it. No message is sent to the customer.
- **Order numbers in search**: in the admin order search, letters that look alike are read as the
  characters order numbers use (I and L as 1, O as 0). Customer order addresses (feature 007) are
  unchanged by this feature.
- **Admin's own customer account**: an admin is still a normal customer on the storefront and can
  shop and order as usual.
- **Search engines**: admin pages are never indexed and appear in no sitemap or public navigation.
- **Session expires while editing** (including passing the 12-hour admin login limit, FR-003a):
  saving sends the admin to log in; unsaved changes may be lost.

## Requirements *(mandatory)*

### Functional Requirements

**Access**

- **FR-001**: The store MUST have an admin role that a customer account either has or does not
  have. There is one level of admin; finer roles and permissions are out of scope.
- **FR-002**: Every admin page and every admin change MUST be checked by the store on each request
  for a logged-in account that currently has the admin role (constitution Principle VI); hiding
  links is not enough.
- **FR-003**: A logged-out visitor opening an admin address MUST be sent to the login page and
  returned to that address after logging in. A logged-in non-admin MUST be sent to the home page in
  the current language. Admin changes sent by anyone else MUST be refused without changing anything.
- **FR-003a**: Admin pages and admin changes MUST also require that the admin's login happened
  within the last 12 hours. An older login MUST be treated like a logged-out visitor for the panel
  (sent to log in again, with a translated note, and returned afterwards; changes refused) while
  it stays valid on the storefront.
- **FR-004**: The account menu MUST show an "Admin panel" link only to admins.
- **FR-005**: The first admin MUST be created by a one-off setup step run by the store operator,
  which gives the admin role to an existing account with a verified email, named by its email
  address. The step MUST NOT create passwords, MUST NOT need any password in configuration or
  sample data, and MUST be safe to run again (an account that is already an admin stays one). The
  same step MUST be able to remove the role from an account. Granting or removing the role from
  inside the panel is out of scope.
- **FR-006**: Admin pages MUST NOT be indexed by search engines and MUST NOT appear in the public
  navigation or sitemap.

**Products**

- **FR-007**: Admins MUST be able to list all products in the store's display order, search them by
  name in either language, and narrow the list by category.
- **FR-008**: Admins MUST be able to add and edit a product with these fields: English and Arabic
  name (required, up to 100 characters each); English and Arabic description (required, up to 2,000
  characters each, paragraphs separated by blank lines); web address name (see Edge Cases); price
  (see Edge Cases); exactly one category; any number of occasions; one or more colors from the
  store's fixed color list; featured or not; scent level (none, light, medium, strong); English and
  Arabic meaning (required, up to 300 characters each); care tips in both languages (1–6, same
  count, up to 200 characters each); how long it lasts (shortest and longest whole number, 1–999,
  shortest not more than longest, with one unit: days, weeks, months or years); and 2–8 photos,
  each with an English and Arabic text alternative (required, up to 150 characters each).
- **FR-009**: Every field MUST be validated by the store when saved, regardless of browser checks.
  Invalid input MUST show a translated, field-specific message, keep everything typed and move focus
  to the first invalid field. Text is trimmed; required text that is empty after trimming is
  invalid.
- **FR-010**: Admins MUST be able to upload photos from their device. The store MUST accept only
  JPEG, PNG or WebP images up to 10 MB and at least 800 × 1000 pixels, in any shape. It MUST fit
  each to the shop's 4:5 photo shape by trimming the edges evenly around the centre, MUST show the
  admin a preview of exactly that view, and MUST serve them to shoppers at sizes suited to their
  screen like the existing product photos. The 10 MB limit holds whenever scripts run; without
  scripts the hosting platform's lower request limit may apply first (see Edge Cases "No
  JavaScript").
- **FR-011**: A new product MUST be placed at the end of the store's display order. Changing the
  display order of products is out of scope.
- **FR-012**: Admins MUST be able to delete a product after an explicit confirmation. Deleting MUST
  remove it from every storefront page and search; its address MUST show "not found"; cart lines
  holding it MUST behave as feature 006 defines for deleted products; and order lines MUST keep
  their copied names and prices (feature 007 FR-027).
- **FR-013**: When two admins change the same product, a save based on an out-of-date copy MUST be
  refused with a translated message, never silently overwrite the newer change.

**Categories and occasions**

- **FR-014**: Admins MUST be able to edit each category's English and Arabic names (required, up to
  50 characters each).
- **FR-015**: Admins MUST be able to edit each occasion's English and Arabic names (required, up to
  50 characters each) and descriptions (required, up to 300 characters each).
- **FR-016**: Category and occasion pages in the panel MUST show how many products each one holds.
- **FR-017**: Admins MUST only be able to edit the text of categories and occasions. They MUST NOT be
  able to add, delete or reorder them or change their web address names: the four categories and
  their order stay fixed (feature 004 FR-001, FR-003), and so do the eight occasions, each with its
  own illustration (constitution Principle VII). All text an admin enters (product, category and
  occasion names, descriptions, meanings, care tips and photo text alternatives, in both
  languages) MUST still follow the content rules (no religious occasions or birthdays); text that
  breaks them MUST be refused with a translated, field-specific message.

**Orders**

- **FR-018**: Admins MUST be able to list all orders from all customers, newest first, 25 per page,
  each showing order number, date placed, delivery date, recipient name, total and status; narrow
  the list by status; and find an order by its number.
- **FR-019**: Admins MUST be able to open any order and see every detail stored with it (FR-023 of
  feature 007), plus the name and email of the account that placed it.
- **FR-020**: Admins MUST be able to change an order's status among "pending", "delivered" and
  "cancelled" after a confirmation. A change based on an out-of-date view MUST be refused (as in
  FR-013). The new status MUST show on the customer's order pages immediately.
- **FR-021**: Admins MUST NOT be able to change an order's products, prices, total, recipient,
  address, delivery date or gift message in this feature.
- **FR-022**: Every status change MUST record when it happened and which admin made it, and that
  record MUST be shown on the order's admin page.

**Storefront updates**

- **FR-023**: Every saved change to products, categories or occasions MUST appear on all storefront
  pages that show them (shop, category, occasion, product and home pages, search and filters) within
  one minute, in both languages.
- **FR-029**: Running the sample-data loader MUST NOT undo admin work. It MUST add sample products
  only when the store has no products at all; otherwise it leaves products and photos untouched
  (it never updates, recreates or deletes them). It MUST create any missing category or occasion,
  but MUST NOT overwrite the text of one that already exists. It MUST never touch orders.

**Quality**

- **FR-024**: All admin text (labels, hints, buttons, confirmations, errors, statuses) MUST exist in
  English and Arabic, and every admin page MUST lay out correctly right to left (constitution
  Principle I).
- **FR-025**: Every admin save, upload, delete and status change MUST show a pending state while in
  progress and a translated success or actionable error message when done.
- **FR-026**: Every admin page MUST be usable with a keyboard alone, with translated accessible
  labels on all controls, and usable on a phone-sized screen.
- **FR-027**: Logs MUST record admin changes by account, product and order identifiers only; they
  MUST NOT contain customers' names, phones, addresses, emails or gift messages.
- **FR-028**: Access checks, product input validation (including price conversion and the
  care-tips rule) and order status changes MUST be covered by automated tests (constitution
  Principle IV).

### Key Entities

- **Admin role**: A mark on an existing customer account that lets it use the admin panel. Given
  and removed only by the operator's setup step.
- **Product** (existing, feature 004/005): gains nothing new for shoppers; its fields become
  editable by admins. Needs a way to detect that it changed since an admin opened it.
- **Product photo** (existing): now also uploaded by admins; has an order, a text alternative in
  both languages, and an uploaded image file.
- **Category** and **Occasion** (existing): their names (and occasion descriptions) become editable.
- **Order** (existing, feature 007): its status becomes changeable by admins.
- **Order status change**: one change of an order's status: the order, the old and new status, the
  admin who made it, and when.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of attempts to open an admin page or make an admin change while logged out or as
  a non-admin are refused, including changes sent without using the panel's pages.
- **SC-002**: An admin can find a given order by its number and mark it delivered in under 30
  seconds.
- **SC-003**: An admin can change a product's price and see the new price on its storefront page
  within one minute of saving, in both languages.
- **SC-004**: An admin can add a complete new product with two photos in under 10 minutes.
- **SC-005**: In every test case, a price entered in normal currency units is stored and shown
  exactly, with no rounding difference.
- **SC-006**: In every test case, editing or deleting a product never changes an existing order's
  lines, prices or total.
- **SC-007**: Every admin page can be used with a keyboard alone, and automated accessibility checks
  of the admin pages report no serious issues in either language.
- **SC-008**: After a status change, a customer at the 5-pending-orders limit can place an order
  again without any database work by staff.

## Assumptions

- Dashboard statistics, coupons, delivery settings, customer management, editing order contents,
  messages to customers on status changes, and roles beyond a single admin level are out of scope.
- Admins are a small number of trusted staff, so the panel needs no throttling beyond the existing
  login rules, and lists other than orders show everything on one page.
- The admin panel lives under each language's address like the rest of the store, so admins can
  work in English or Arabic.
- Uploaded photos need storage that survives deployments; the store's hosting does not keep files
  written at run time, so the plan chooses a storage service. Existing sample photos stay where
  they are.
- Admins are trusted to follow the content rules for photos (constitution Principle VII); the store
  shows a reminder but does not check photos automatically.
- Loading the sample data is a setup step for an empty store (FR-029).
- Product display order, product composition, stock levels and bulk import or export are out of
  scope.
- The existing login, account menu, catalog, cart and order features are reused unchanged except
  where this spec says otherwise.
