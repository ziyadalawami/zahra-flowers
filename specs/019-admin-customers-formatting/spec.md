# Feature Specification: Admin Customer List and Language Formatting Review

**Feature Branch**: `019-admin-customers-formatting`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "Admin customer list and language formatting review. Requirements:
admin customer list with joined date, order count, and total spent; customer detail page showing
their orders; search customers by name or email; check that all prices, numbers, and dates across
the site and emails are formatted correctly for each language. Out of scope: editing or deleting
customers and role management."

## Clarifications

### Session 2026-11-23

- Q: Which orders count toward a customer's "total spent"? → A: Only orders with payment status
  Paid that are not marked refunded (a cash order once delivered, a card order once paid).
- Q: Should Arabic pages and emails use Western digits (0–9) or Arabic-Indic digits (٠–٩)? → A:
  Western digits everywhere in Arabic: storefront, admin panel and emails.
- Q: Which accounts appear in the admin customer list? → A: Every account, with "Staff" and "Not
  verified" labels; no account-type filter.
- Q: Should the admin customer page show the customer's saved delivery addresses? → A: No; the
  page shows name, email, phone, joined date, language, labels, summary figures and orders, and
  addresses stay visible only on each order's own admin page.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff see the list of customers (Priority: P1)

A staff member opens "Customers" in the admin panel. They see every account in the store, newest
first, with the name, email, the date the account was created, how many orders the customer has
placed and how much they have spent. They can sort the list by most orders or highest spending to
find the store's best customers, and move through the pages.

**Why this priority**: Staff currently have no way to see who their customers are, except one
order at a time. The list is the base the other stories build on.

**Independent Test**: With several accounts (one without orders, one with a delivered cash order,
one with a paid card order, one with only a cancelled order, one staff account, one unverified
account), open `/admin/customers` in English and in Arabic as an admin and check each row's
values, the three sort orders and the page links; open it as a customer and as a guest and check
access is refused.

**Acceptance Scenarios**:

1. **Given** an admin, **When** they open the admin panel, **Then** the admin navigation has a
   "Customers" item that leads to the customer list.
2. **Given** the customer list, **When** it loads, **Then** each row shows the name, the email,
   the joined date, the number of orders and the total spent, newest account first, with
   25 rows per page.
3. **Given** a customer with one delivered cash order of 80.00, one paid card order of 50.00 and
   one cancelled unpaid order of 30.00, **When** the list shows them, **Then** their order count
   is 3 and their total spent is 130.00.
4. **Given** a staff account or an account whose email is not verified, **When** it appears in
   the list, **Then** it carries a "Staff" or "Not verified" label.
5. **Given** the list, **When** the admin chooses "Most orders" or "Highest spending", **Then**
   the rows are reordered accordingly (ties broken by newest account) and the choice is kept
   when changing page.
6. **Given** a customer or a logged-out visitor, **When** they open the customer list, **Then**
   they are refused in the same way as every other admin page.

---

### User Story 2 - Staff find a customer by name or email (Priority: P1)

A customer phones the store. The staff member types part of their name or email into the search
box on the customer list and finds them in a few seconds.

**Why this priority**: Finding one specific customer is the most common reason to open the list;
with more than a page of accounts the list is unusable without search.

**Independent Test**: With accounts named "Sara Ahmed", "سارة علي" and "Omar" (email
`omar.k@example.com`), search for "sara", "SARA", "سارة", "omar.k" and "example.com" and check the
results; search for a term nothing matches and check the empty message.

**Acceptance Scenarios**:

1. **Given** the customer list, **When** the admin searches for part of a name, in either
   language and in any letter case, **Then** only accounts whose name contains it are listed.
2. **Given** the customer list, **When** the admin searches for part of an email, **Then**
   accounts whose email contains it are listed.
3. **Given** a search with no matches, **When** the results load, **Then** a translated "No
   customers match" message is shown with a way to clear the search.
4. **Given** a search, **When** the admin sorts or changes page, **Then** the search is kept.

---

### User Story 3 - Staff open a customer's details and orders (Priority: P1)

From the list, the staff member opens a customer. They see the customer's name, email, phone (if
given), joined date, language and labels, the summary figures (orders placed, total spent), and
every order the customer has placed, newest first, with its number, date, status, payment status
and total. Each order links to its existing admin order page.

**Why this priority**: The customer list only answers "who"; the detail page answers "what have
they ordered", which is what staff need when helping a customer.

**Independent Test**: Open the customer from User Story 1 and check the figures match the list,
that all three orders appear with the right status and payment status, and that each links to the
admin order page. Open an unknown customer id and check the 404 page.

**Acceptance Scenarios**:

1. **Given** the customer list, **When** the admin selects a customer, **Then** the customer page
   shows the name, email, phone or "Not given", joined date, account language, labels, order
   count and total spent.
2. **Given** a customer with orders, **When** their page loads, **Then** every order is listed,
   newest first, with order number, date placed, status, payment status and total, and each
   links to the admin order page.
3. **Given** a customer with no orders, **When** their page loads, **Then** a translated "No
   orders yet" message is shown.
4. **Given** an id that matches no account, **When** the admin opens it, **Then** the admin panel's
   not-found page is shown.
5. **Given** the admin order page, **When** it shows the customer's name, **Then** the name links
   to that customer's page.

---

### User Story 4 - Every price, number and date reads correctly in both languages (Priority: P2)

A customer reading the store in Arabic sees prices, quantities, counts, dates and times written
the same way everywhere: on the shop, cart, checkout, orders, account and reviews pages, in the
admin panel and in every email. Today these are formatted call by call, and some places (for
example sentences with a number inside a translated message) can show Arabic-Indic digits while the
rest of the page shows Western digits, or show a date in a different style from the next page.
This story reviews every place and makes them follow one set of rules.

**Why this priority**: Prices and dates already show correctly in most places; this closes the
remaining inconsistencies, which matter for trust but do not block ordering.

**Independent Test**: Walk through the review list (FR-020) in both languages, including emails
from the test outbox, and check each value against the formatting rules (FR-014 to FR-019). The
automated checks (FR-021) fail if a value is formatted outside the shared rules.

**Acceptance Scenarios**:

1. **Given** any page or email in Arabic, **When** it shows a price, quantity, count, page number,
   rating, phone number, order number, date or time, **Then** its digits are Western (0–9), as the
   store already does for prices.
2. **Given** any price in either language, **When** it is shown, **Then** it uses the store
   currency through the shared price format for that language (symbol or code position, decimal
   and group separators), including amounts of 0, discounts and delivery fees.
3. **Given** a translated sentence that contains a number (for example "3 products", "Only 2
   available", "Show 12 products"), **When** it is shown in Arabic, **Then** the number uses
   Western digits and the wording follows Arabic plural forms (zero, one, two, few, many, other).
4. **Given** any calendar date (delivery date, order date, joined date, coupon expiry), **When** it
   is shown, **Then** it uses the Gregorian calendar, the month name in the page's language and
   the same style for the same kind of date everywhere.
5. **Given** any time of day (delivery slot times, payment deadline, status change times), **When**
   it is shown, **Then** it is in the store's time zone with the page language's AM/PM wording.
6. **Given** an Arabic page or email with Western values inside Arabic text (amounts, order
   numbers, phone numbers, emails), **When** it is shown, **Then** each value keeps its own
   reading order and does not swap places with the words around it.

---

### Edge Cases

- A customer whose name is in Arabic and email in Latin letters: the row shows each in its own
  reading direction without the columns mixing up, in both page languages.
- A customer with only cancelled orders: order count includes them; total spent is 0.00.
- A paid card order that was cancelled and marked refunded: counted as an order, not as money
  spent. One cancelled and paid but not yet refunded: counted as spent until marked refunded.
- An unpaid card order still within its 30-minute window: counted as an order, not as spent.
- An order placed before the account was renamed: the list shows the current account name; the
  order keeps its own recipient details.
- A search term with surrounding spaces, or only spaces: spaces are trimmed; an empty search
  shows the full list.
- A search term over 100 characters: refused with a translated message, the full list stays.
- A page number past the end: goes to the last page, as on the admin order list.
- A very long name or email: wrapped or shortened in the row without breaking the layout on a
  phone; the full value is on the customer page.
- Amounts with no fraction, such as 0 or a whole fee: shown with the currency's usual decimals.
- Large counts (over 999) and large totals: grouped by the language's thousands separator.
- An order with no slot (placed before delivery slots existed): no slot text and no blank.
- The page works without JavaScript: search, sort and pages are plain links and a GET form.

## Requirements *(mandatory)*

### Functional Requirements

**Access**

- **FR-001**: The customer list and customer pages MUST be available only to staff, with the same
  access rules as the rest of the admin panel (logged-out visitors sent to log in, customers
  refused, stale staff logins asked to log in again).
- **FR-002**: The admin navigation MUST include a "Customers" item in both languages.
- **FR-003**: The customer pages MUST be read-only: no editing, deleting, disabling or role
  changes, and they MUST NOT be indexed by search engines.

**Customer list**

- **FR-004**: The list MUST show every account (customers and staff, verified or not), 25 per
  page, with name, email, joined date (account creation date in store time), order count and total
  spent.
- **FR-005**: Order count MUST count every order the account has placed, whatever its status.
- **FR-006**: Total spent MUST be the sum of the totals (after discount, with delivery fee) of the
  account's orders whose payment status is Paid and that have not been marked as refunded.
- **FR-007**: Staff accounts and accounts with an unverified email MUST carry a "Staff" or "Not
  verified" label in the list and on the customer page.
- **FR-008**: The list MUST offer three sort orders: newest joined (default), most orders and
  highest spending, each with newest joined as the tie-breaker.
- **FR-009**: Search MUST match accounts whose name or email contains the search term, ignoring
  letter case and surrounding spaces, in English and Arabic; terms over 100 characters MUST be
  refused with a translated message.
- **FR-010**: Search term, sort and page MUST be kept in the page address, so a view can be
  bookmarked and works without JavaScript; changing the search or sort MUST return to page 1.

**Customer page**

- **FR-011**: The customer page MUST show name, email, phone (or "Not given"), joined date,
  account language, labels, order count and total spent, using the same definitions as the list.
- **FR-012**: The customer page MUST list all of the customer's orders, newest first, with order
  number, date placed, status, payment status and total, each linking to the admin order page; it
  MUST show a translated message when there are none. Lists of more than 25 orders MUST be paged.
- **FR-013**: The admin order page MUST link the ordering account's name to its customer page.

**Formatting rules (whole store and all emails)**

- **FR-014**: Every number, including prices, quantities, counts, page numbers, ratings, stock
  figures, capacities, percentages, order numbers and phone numbers, MUST use Western digits
  (0–9) in both languages, including numbers placed inside translated sentences.
- **FR-015**: Every amount of money MUST be shown through the one shared price format for the page
  or email language and the store currency; no amount may be assembled by hand.
- **FR-016**: Translated sentences with a count MUST use the plural forms of their language
  (Arabic: zero, one, two, few, many, other; English: one, other).
- **FR-017**: Every date MUST use the Gregorian calendar with month names in the page or email
  language, and each kind of date MUST use one style everywhere it appears (for example the
  delivery date always in full form with the weekday, order and joined dates always as a short
  date with the month name, such as "Nov 23, 2026" / "23 نوفمبر 2026").
- **FR-018**: Every time of day and every date that depends on the clock MUST be shown in the
  store's time zone; calendar-only dates (delivery dates, coupon expiry) MUST never shift by a day
  because of time zones.
- **FR-019**: Western values inside Arabic text (amounts, order numbers, phone numbers, emails,
  codes) MUST keep their own reading order on pages and in emails.
- **FR-020**: The review MUST cover, in both languages: the header (cart and wishlist counts),
  shop, category, occasion and search pages (prices, result counts, page numbers, price filter),
  product pages (price, stock notices, ratings and review counts, review dates), cart, checkout
  (date picker, slot times, fees, discount, totals), order pages and My orders, account, wishlist
  and reviews pages, every admin page (including the new customer pages), and every email
  (account emails, order confirmation and status emails). Each finding MUST be fixed or recorded
  with the reason it is correct as it is.
- **FR-021**: The formatting rules MUST be applied by default rather than repeated at every place
  a value is shown, and automated checks MUST fail when an Arabic page or email shows Arabic-Indic
  digits or when a price is built outside the shared price format.

**Privacy**

- **FR-022**: Customer pages MUST show only the details listed above (no saved addresses,
  passwords, sessions or payment card details), and logs about them MUST carry ids only.

### Key Entities

- **Customer (account)**: an existing store account; this feature reads its name, email, phone,
  language, staff flag, verification state and creation date, and changes nothing.
- **Customer summary**: figures derived from the account's orders, never stored: order count
  (all orders) and total spent (paid, not refunded orders).
- **Formatting rules**: the store's single set of rules for numbers, prices, plurals, dates and
  times per language, used by pages and emails alike.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Staff can find any customer by part of their name or email and open their orders in
  under 20 seconds.
- **SC-002**: A customer's order count and total spent are the same on the list, the customer
  page and the sum of their orders shown in the admin order list, in 100% of checked cases.
- **SC-003**: The customer list shows its first page in under 2 seconds with 10,000 accounts and
  50,000 orders.
- **SC-004**: Across every page and email in the review list, 0 Arabic-Indic digits appear in
  Arabic and 0 prices are formatted outside the shared price format.
- **SC-005**: Every date kind in the review list appears in a single style in each language, and
  no delivery date is shown one day off in any time zone used by the store.
- **SC-006**: Customers and logged-out visitors are refused on 100% of customer page requests.

## Assumptions

- **Scope**: editing, deleting or disabling customers, changing roles, exporting the list,
  messaging customers, notes about customers, filters other than search, and showing saved
  addresses are out of scope.
- **Who is listed**: every account, including staff and unverified accounts, with labels, so the
  list matches the accounts that exist. Guests are not customers here: checkout requires an
  account.
- **Total spent**: only money the store has received and kept counts (payment status Paid, not
  marked refunded). This means a cash order counts once it is delivered, and a card order once it
  is paid. Order count, by contrast, counts every order placed, so staff can see cancelled
  attempts too.
- **Search**: a plain "contains" match on name and email, case-insensitive; Arabic search is not
  normalized for diacritics or letter forms, because names are typed as given (product search
  normalization is not reused).
- **Digits**: Western digits are used in Arabic too, matching the store's existing choice for
  prices, page numbers and dates. Switching the store to Arabic-Indic digits is not part of this
  feature.
- **Page size**: 25 rows per page, the same as the admin order list.
- **Existing features reused**: admin access rules, the admin panel's list, search and paging
  patterns, order and payment statuses with their badges, the shared price format and the email
  layout.
