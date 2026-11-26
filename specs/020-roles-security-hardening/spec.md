# Feature Specification: Roles and Security Hardening

**Feature Branch**: `020-roles-security-hardening`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Roles and security hardening. Requirements: two roles, admin and
customer, with every admin page and admin action protected on the server, not just hidden in the
UI; customers can only access their own data (orders, addresses, wishlist, reviews); rate limiting
on login, sign up, password reset, and coupon attempts; review that all forms and actions validate
input on the server; secure session and cookie settings. Out of scope: extra roles (like staff or
courier), two-factor authentication, and an admin page for managing roles."

## Context

Much of the protection this feature asks for already exists in earlier features: the admin panel
checks the admin flag (008), customers' saved addresses are private (009), login is limited per
device and per email address (002), and coupon codes are limited per customer (018). This feature
does not rebuild those parts. It turns them into one consistent, complete and tested set of rules,
and closes the gaps that remain: limits on sign-up and on password-reset requests, a full audit of
every page, action and data route, and explicit session and cookie rules.

## Clarifications

### Session 2026-11-26

- Q: Should this feature add a strict content security policy, or stop at basic browser
  protections? → A: Basic protections only (no framing by other websites, no content-type
  guessing, encrypted connections only on the live site). A strict content security policy is
  out of scope and may get its own feature later.
- Q: Should the auth forms that can leave the server stuck when sent without JavaScript be fixed
  here? → A: Yes. The login, sign-up, forgot-password, reset-password and resend-verification
  forms are brought in line with every other form (FR-036).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Only admins can use the admin panel (Priority: P1)

A store owner relies on the admin panel being closed to everyone else. A customer who guesses an
admin address, or who sends an admin change directly without using the page, is refused by the
server every time, whether or not any admin link is visible to them.

**Why this priority**: The admin panel can change prices, stock, orders, coupons and customer data.
A single unprotected admin page or action exposes the whole store.

**Independent Test**: Make a list of every admin page and every admin action. As a guest, as a
logged-in customer, and as an admin whose login is older than 12 hours, open every page and send
every action directly. Each is refused and nothing changes. As a current admin, each works.

**Acceptance Scenarios**:

1. **Given** a guest, **When** they open any admin page, **Then** they are sent to the login page
   and, after logging in as an admin, return to the page they asked for.
2. **Given** a logged-in customer, **When** they open any admin page, **Then** they are sent to the
   home page and no admin content, count or name is shown.
3. **Given** a logged-in customer or a guest, **When** they send any admin action directly (without
   using the admin page), **Then** the server refuses it and no data changes.
4. **Given** an admin whose login is older than 12 hours, **When** they open an admin page or send
   an admin action, **Then** they are asked to log in again and the action is not carried out.
5. **Given** an admin whose admin role has just been removed, **When** they open their next admin
   page or send their next admin action, **Then** they are treated as a customer and refused.
6. **Given** a customer, **When** they send a sign-up, profile or any other form with an extra field
   that tries to make them an admin, **Then** the field is ignored and they stay a customer.

---

### User Story 2 - Customers see and change only their own data (Priority: P1)

A customer's orders, delivery addresses, gift messages, wishlist and reviews are private. Changing
an order number, address, review or other identifier in a link or in a form never shows or changes
another customer's data.

**Why this priority**: These records hold names, phone numbers, home addresses and personal gift
messages. Leaking them harms customers directly and breaks the store's trust.

**Independent Test**: Create two customers, A and B, each with an order, a saved address, a
wishlist and a review. Logged in as A, use B's identifiers in every customer page, action and data
route. Each attempt behaves exactly as if the record did not exist, and B's data is unchanged.

**Acceptance Scenarios**:

1. **Given** customer A, **When** they open customer B's order page by its order number, **Then**
   they see the same "not found" page as for an order number that doesn't exist.
2. **Given** customer A, **When** they try to cancel, pay for, or review customer B's order,
   **Then** the action is refused with the same message as for a missing order, and B's order is
   unchanged.
3. **Given** customer A, **When** they try to view, edit, delete or set as default customer B's
   saved address, **Then** it is refused as "not found" and B's address is unchanged.
4. **Given** customer A, **When** they try to add, remove or read customer B's wishlist items,
   **Then** they only ever see and change their own wishlist.
5. **Given** customer A, **When** they try to edit, delete or see the pending status of customer
   B's review, **Then** it is refused as "not found"; only reviews that staff have approved are
   visible to other people.
6. **Given** a guest, **When** they open any customer-only page or send any customer-only action,
   **Then** they are sent to the login page (pages) or refused (actions and data routes), and no
   customer data is returned.
7. **Given** a guest with a cart, **When** another visitor sends a different guest cart identifier,
   **Then** they cannot read or change the first guest's cart.

---

### User Story 3 - Repeated attempts are slowed down (Priority: P2)

Someone trying to guess passwords, coupon codes, or which email addresses have accounts, or trying
to flood customers with emails, is stopped after a small number of attempts. A real customer who
mistypes a few times is never blocked and, if they do reach a limit, is told in their language
when they can try again.

**Why this priority**: Guessing attacks are cheap to run. Login and coupon limits exist already;
sign-up and password-reset requests are still open.

**Independent Test**: From one device, repeat each of login, sign-up, password-reset request,
verification-email resend and coupon entry until the limit is reached. The next attempt is refused
with a translated "try again in N minutes" message, and works again after the wait.

**Acceptance Scenarios**:

1. **Given** the existing login limits (5 failures per device in 15 minutes; 20 failures per email
   address in 1 hour), **When** a limit is reached, **Then** login is refused for 15 minutes with a
   message saying when to try again (unchanged from 002).
2. **Given** a device that has sent 5 sign-up requests within 1 hour, **When** it sends another,
   **Then** the request is refused with a message saying when to try again, and no account is
   created and no email is sent.
3. **Given** a device that has sent 5 password-reset requests within 15 minutes, for any addresses,
   **When** it sends another, **Then** it is refused with a message saying when to try again, and
   no email is sent.
4. **Given** a password-reset request for an address with no account, **When** it is refused or
   accepted, **Then** the message is exactly the same as for an address that has an account.
5. **Given** a customer with 10 unsuccessful coupon attempts in 15 minutes, **When** they try
   another code, **Then** it is refused with a message saying when to try again (unchanged from
   018).
6. **Given** a device with 30 unsuccessful coupon attempts in 15 minutes across any accounts,
   **When** any account on that device tries another code, **Then** it is refused in the same way.
7. **Given** a refused attempt, **When** the user reads the message, **Then** it is translated in
   the page's language, gives the wait in minutes, and never says which limit was reached.

---

### User Story 4 - Every form and action checks its input on the server (Priority: P2)

Every piece of information sent to the store (forms, actions, links with search options, data
routes, uploads and the payment notification route) is checked by the server before it is used.
Broken, oversized or tampered input never changes data, never crashes a page, and never shows a
technical error.

**Why this priority**: Browser checks are easy to skip. The constitution already requires server
checks; this story makes sure none was missed and records the review.

**Independent Test**: Use the written list of input entry points. For each, send missing fields,
wrong types, values that are too long, unknown options and extra fields directly to the server.
Each is refused with a translated error (or ignored, for extra fields), and no data changes.

**Acceptance Scenarios**:

1. **Given** any form, **When** a required field is missing or a value is too long or of the wrong
   kind, **Then** the server refuses it with a translated, field-level message and keeps the
   customer's other entries.
2. **Given** any form or action, **When** it carries extra fields such as a price, total, user,
   role, stock count or payment status, **Then** the server ignores them and uses only its own
   values.
3. **Given** a shop or search link with unknown or malformed options (sort, page, price range,
   filters, search text), **When** it is opened, **Then** the page loads with those options
   ignored or reset, and never shows an error page.
4. **Given** a photo upload that is too large, not an image, or a disguised file, **When** it is
   sent, **Then** it is refused with a translated message and nothing is stored.
5. **Given** a payment notification that is unsigned, wrongly signed or malformed, **When** it
   reaches the store, **Then** it is refused and no order or payment status changes.
6. **Given** the review is finished, **When** anyone reads the input list, **Then** every entry
   point is listed with what it accepts, how it is checked, and who may use it.
7. **Given** a visitor with JavaScript turned off, **When** they submit the login, sign-up,
   forgot-password, reset-password or resend-verification form, **Then** they get a normal result
   or error page, and the server is not left busy with the request.

---

### User Story 5 - Sessions and cookies are safe by default (Priority: P3)

A customer's login cannot be read by page scripts, sent over an unencrypted connection, or used by
another website to act on their behalf. Logging out, resetting the password or changing it ends
logins as the customer expects.

**Why this priority**: The current settings are mostly safe already; this story writes them down as
rules, closes any gaps and adds tests so a later change can't weaken them silently.

**Independent Test**: In a production build, log in and inspect the cookies the store sets; log
out and reuse the old login cookie; submit a store form from another website. Each check behaves
as the requirements describe.

**Acceptance Scenarios**:

1. **Given** a logged-in customer on the live site, **When** the login cookie is inspected, **Then**
   it is hidden from page scripts, sent only over encrypted connections, and not sent with requests
   started by other websites (other than ordinary link clicks).
2. **Given** a customer who logs out, **When** the old login cookie is sent again, **Then** the
   server treats the request as a guest.
3. **Given** a customer who resets or changes their password, **When** their other devices make
   their next request, **Then** those devices are logged out (unchanged from 002 and 009).
4. **Given** a login older than 30 days (or 12 hours for admin work), **When** it is used, **Then**
   it is refused; using the site never extends it.
5. **Given** a form on another website that posts to a store action, **When** a logged-in customer
   submits it, **Then** the store refuses it and nothing changes.
6. **Given** the guest cart cookie, **When** it is inspected, **Then** it follows the same rules as
   the login cookie, and its value can't be guessed from another guest's value.

---

### Edge Cases

- **Role removed during work**: an admin whose role is removed while an admin page is open is
  refused on their next page or action; a form they had already opened is not carried out.
- **Admin as a shopper**: an admin can shop like any customer and is held to the same customer
  rules and limits on the storefront.
- **Shared networks**: many real customers may share one network address (an office or mobile
  network). Per-device limits are set high enough that ordinary use never reaches them, and
  account-based limits only affect that account.
- **Unknown network address**: when the server can't tell the device's address, all such requests
  share one device limit rather than skipping it.
- **Sign-up and existing emails**: the sign-up page still says when an email is already used
  (002 FR-035); the sign-up limit keeps this from being used to check many addresses.
- **Guest becomes customer**: when a guest logs in, their guest cart joins their account cart
  (006); the guest cart identifier then stops working.
- **Order numbers and other identifiers**: identifiers that can be guessed in order are never
  enough on their own; ownership is always checked on the server.
- **Old open forms after logout**: a form opened before logging out and submitted afterwards is
  refused as a guest request.
- **Very large requests**: requests far larger than any form needs are refused before they are
  processed (photo uploads keep their existing 10 MB limit).
- **Errors**: no refusal message reveals stack traces, internal names, whether a record exists
  for someone else, or which limit was reached.

## Requirements *(mandatory)*

### Functional Requirements

**Roles**

- **FR-001**: Every account MUST have exactly one role: customer (the default) or admin. A visitor
  who isn't logged in is a guest and has no role.
- **FR-002**: The role MUST be changed only by the store's command-line tools for granting and
  revoking admin. No page, form, action or data route MUST be able to set or change it.
- **FR-003**: A change of role MUST take effect on the account's next request, on every device,
  without the user logging out.
- **FR-004**: An admin MUST be able to use the storefront as a customer, under the same rules and
  limits as any customer.

**Admin protection**

- **FR-005**: Every admin page MUST check on the server, before showing anything, that the visitor
  is an admin whose login is no older than 12 hours. Guests MUST be sent to login (with a return
  path), customers to the home page, and admins with an older login to log in again.
- **FR-006**: Every admin action (any change made from the admin panel) MUST make the same check
  on the server before reading its input or changing anything, and MUST refuse the action when the
  check fails.
- **FR-007**: Admin-only data (customer lists, stock counts, order details of other customers,
  unapproved reviews, coupon codes and usage) MUST NOT be returned by any page, action or data
  route to a non-admin.
- **FR-008**: The project MUST keep a list of every admin page and admin action, and automated
  tests MUST confirm that each one refuses guests and customers. A new admin page or action that
  is not on the list or lacks the check MUST fail the tests.

**Customer data ownership**

- **FR-009**: Every customer page, action and data route that reads or changes orders, saved
  addresses, wishlist items, reviews, the account cart or profile details MUST check on the server
  that the record belongs to the logged-in customer.
- **FR-010**: A request for another customer's record MUST get exactly the same response as a
  request for a record that does not exist, and MUST change nothing.
- **FR-011**: Customer-only pages MUST send guests to login; customer-only actions and data routes
  MUST refuse guests without returning any customer data.
- **FR-012**: Pages and data routes that other visitors can see (product pages, approved reviews)
  MUST show only public details: a reviewer's display name as set by the reviews feature, never
  their email, phone, address or order details.
- **FR-013**: A guest cart MUST be reachable only through its own unguessable identifier, held in
  that guest's cookie.

**Rate limits**

- **FR-014**: The existing login limits MUST remain: 5 failed logins from one device within 15
  minutes, or 20 failed logins for one email address within 1 hour, block further logins for that
  device or address for 15 minutes.
- **FR-015**: A device MUST be able to send at most 5 sign-up requests within 1 hour; further
  requests MUST be refused until fewer than 5 fall within the last hour. A refused request MUST NOT
  create an account or send an email.
- **FR-016**: A device MUST be able to send at most 5 password-reset requests within 15 minutes,
  for any addresses; the existing limit of one reset email per address every 60 seconds MUST
  remain. A refused request MUST NOT send an email.
- **FR-017**: Verification-email resend requests MUST follow the same device limit as password-reset
  requests, in addition to the existing one email per address every 60 seconds.
- **FR-018**: The existing coupon limit MUST remain (10 unsuccessful codes per customer within 15
  minutes), and a device MUST additionally be limited to 30 unsuccessful codes within 15 minutes
  across all accounts.
- **FR-019**: Every refusal by a limit MUST show a translated message that says how many minutes
  to wait, MUST NOT say which limit was reached, and for password-reset and verification requests
  MUST be identical whether or not the email address has an account.
- **FR-020**: Limits MUST be enforced on the server and keep working without JavaScript, across
  server restarts, and across several server instances.
- **FR-021**: Records used to count attempts MUST NOT hold readable email addresses or network
  addresses, and MUST be deleted once they are no longer needed for any limit (within 24 hours).

**Server input checks**

- **FR-022**: Every form, action, data route, search option and upload MUST be checked on the
  server against a defined shape (required fields, types, allowed values, lengths) before use.
- **FR-023**: Values the server owns (prices, totals, fees, discounts, stock, order status, payment
  status, user and role) MUST be taken from the store's own data and never from the request.
- **FR-024**: Invalid input MUST be refused with a translated, actionable message (field-level for
  forms), MUST NOT change any data, and MUST NOT show a technical error.
- **FR-025**: Invalid search options in shop, search and occasion links MUST be ignored or reset
  to their defaults instead of producing an error.
- **FR-026**: Requests larger than their entry point allows MUST be refused before they are
  processed; photo uploads keep their existing 10 MB limit and image-content check.
- **FR-027**: The payment notification route MUST accept only correctly signed notifications and
  MUST ignore any it has already processed.
- **FR-028**: The feature MUST produce a written list of every input entry point, stating what it
  accepts, how it is checked, who may use it and which limit applies. Every gap found MUST be fixed
  as part of this feature.

**Sessions and cookies**

- **FR-029**: The login cookie MUST be hidden from page scripts, sent only over encrypted
  connections on the live site, and not sent with requests started by other websites except
  ordinary top-level link clicks.
- **FR-030**: Logins MUST last at most 30 days from login and MUST never be extended by use; admin
  work MUST additionally require a login no older than 12 hours (unchanged from 002 and 008).
- **FR-031**: Logging out MUST end the login on the server, so the old cookie no longer works.
  Resetting or changing a password MUST end the account's other logins (unchanged from 002 and 009).
- **FR-032**: Every action that changes data MUST be refused when it is started from another
  website.
- **FR-033**: The guest cart cookie MUST follow the login cookie's rules (FR-029) and hold only an
  unguessable identifier. The language cookie holds no personal data and MAY be readable by scripts.
- **FR-034**: The store MUST send browser protections against being shown inside other websites
  and against content-type guessing, and MUST tell browsers to use only encrypted connections on
  the live site. A strict content security policy (which pages may load which scripts, styles and
  images) is out of scope for this feature.

**Forms without JavaScript**

- **FR-036**: Every form MUST be safe to submit with JavaScript turned off: the server MUST answer
  each submission with a normal page (the result or a translated error) within the usual response
  time, and MUST NOT be left working on it afterwards. This MUST cover the login, sign-up,
  forgot-password, reset-password and resend-verification forms, which today can leave the server
  stuck. Repeated submissions MUST NOT slow down the site for other visitors.

**Logging**

- **FR-035**: Refused admin access, refused ownership checks and reached limits MUST be logged with
  ids and reason keys only, never emails, names, phones, addresses, gift messages, tokens or card
  details.

### Key Entities *(include if feature involves data)*

- **Account role**: customer or admin, held on the account. Changed only by the command-line tools.
- **Login (session)**: one logged-in device. Has a start time, an end time 30 days later, and ends
  early on logout or a password reset or change.
- **Attempt record**: one counted attempt (failed login, sign-up request, reset request, resend
  request, unsuccessful coupon code). Holds the kind, a time, and a one-way key for the device and,
  where relevant, the email address or account. Deleted within 24 hours.
- **Input entry point list**: the written review of every form, action, data route, search option
  and upload, with its accepted shape, checks, allowed users and limit.
- **Admin entry list**: every admin page and admin action, used by the tests in FR-008.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of admin pages and admin actions on the admin entry list refuse guests and
  customers in automated tests, and the tests fail when an unlisted or unchecked admin entry is
  added.
- **SC-002**: 100% of attempts, in automated tests, to read or change another customer's order,
  address, wishlist, review or cart get the same response as a missing record and change no data.
- **SC-003**: Each limit refuses exactly the first attempt over its threshold and allows attempts
  again once the wait has passed, in automated tests for login, sign-up, password reset,
  verification resend and coupons.
- **SC-004**: A customer making up to 3 mistakes in a row on any limited form is never refused.
- **SC-005**: 100% of input entry points appear on the written list, each with a passing test for
  missing, malformed, oversized and tampered input, and no tampered input changes any data.
- **SC-006**: 0 pages show a technical error or stack trace for any input tried in the review.
- **SC-007**: In a production build, the login and guest cart cookies pass all of the FR-029 checks,
  an old cookie stops working immediately after logout, and a form posted from another website
  changes nothing.
- **SC-008**: Every refusal message from this feature exists in both English and Arabic.
- **SC-009**: Each of the five auth forms, submitted 20 times in a row with JavaScript turned off,
  answers every submission normally, and the server's workload returns to idle afterwards.

## Assumptions

- **No new roles**: staff, courier and other roles, two-factor login, and a role-management page
  are out of scope. The existing admin flag is the admin role; "customer" is any other account.
- **Role tools stay as they are**: the existing grant and revoke commands remain the only way to
  change a role; this feature only confirms nothing else can.
- **Device means network address**: as in 002, a "device" is identified by its network address as
  reported by the hosting platform. This is a practical limit, not a guarantee against attackers
  with many addresses.
- **Limit values**: sign-up (5 per hour per device), reset and resend requests (5 per 15 minutes
  per device) and the coupon device limit (30 per 15 minutes) are defaults chosen to be far above
  normal use; existing login and coupon limits are unchanged.
- **Sign-up wording stays**: the sign-up page keeps saying when an email is already used (002
  FR-035); this feature limits it rather than changing it.
- **Existing protections are reused**: the admin checks (008), address ownership (009), login and
  password-change limits (002, 009), coupon limits (018) and the signed payment notifications (015)
  are kept and covered by the new tests rather than redesigned.
- **Reviews**: other visitors see only approved reviews with the public details the reviews
  feature already shows (017).
- **Fixes found by the review**: any missing check found during the input or ownership review is
  fixed in this feature, even if it belongs to an earlier feature's pages.
- **Hosting**: the live site runs only over encrypted connections, and local development may use
  plain connections (so the "encrypted only" cookie rule applies to the live site).
