# Feature Specification: Login with Google

**Feature Branch**: `021-google-login`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Login with Google. A 'Continue with Google' button on the login and
sign-up pages; if a Google email matches an existing account, it links to that account instead of
creating a duplicate; Google accounts skip email verification; works in both languages; the button
and the 'or' divider fit the existing auth page design, in both languages and on mobile. Out of
scope: other providers like Apple or Facebook."

## Clarifications

### Session 2026-11-26

- Q: Where on the login and sign-up cards should the Google button go? → A: At the top of the
  card on both pages, then the "or" divider, then the email form.
- Q: When someone logs in with Google using the email of an account that was never verified, what
  happens? → A: Google is linked, the account becomes verified, and its unverified password is
  removed (the owner can set one with "Forgot your password?").
- Q: When Google is linked to an account that already existed, should the owner get an email? →
  A: Yes, a "Google login was added to your account" email in the account's language, saying what
  to do if it was not them.
- Q: What should the "My account" password section offer a customer whose account has no password?
  → A: A note that they log in with Google and a "Set a password" button that emails them a
  password link (the existing reset email).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create an account with Google (Priority: P1)

A new visitor opens the sign-up page (or the login page) and selects the Google button. They
choose their Google account and agree on Google's screen. They come back to the store already
logged in, with an account named after their Google name. There is no "check your email" step and
no password to invent.

**Why this priority**: This is the main reason for the feature: a faster way in for new
customers, especially on phones, where typing a password is slow.

**Independent Test**: With a Google account whose email has no store account, select the Google
button on the sign-up page in English; confirm you return logged in, the header shows your
name, and no verification email was sent. Repeat in Arabic and confirm every store page and message
in the flow is in Arabic and right-to-left.

**Acceptance Scenarios**:

1. **Given** a visitor on the sign-up or login page, **When** they select the Google button
   and approve on Google's screen with an email that has no store account, **Then** a new verified
   account is created with that email and their Google name, they are logged in, and they return
   to the page they were on before opening the login or sign-up page (the Home page if there was
   none).
2. **Given** a new account created through Google, **When** it is created, **Then** no
   verification email is sent and the owner is never asked to verify the email address.
3. **Given** a new account created through Google from the Arabic site, **When** the store later
   sends this customer an account or order email that follows the account's language, **Then** it
   is in Arabic.
4. **Given** a visitor on Google's screen, **When** they cancel or deny access, **Then** they
   return to the store page they started from, still logged out, with a translated message that
   Google login was cancelled and they can try again or use their email and password.

---

### User Story 2 - Log in with Google to an account that already exists (Priority: P1)

A customer who signed up earlier with their email address and a password selects the Google button
using a Google account with the same email address. The store recognises the email,
connects Google to their existing account, and logs them in. Their orders, saved addresses,
wishlist, reviews and cart are all there. From then on they can log in either way.

**Why this priority**: Without this, existing customers would get a second, empty account and
lose sight of their orders. The requirement to never create duplicates is part of the minimum.

**Independent Test**: Sign up with email and password, verify, place an order, log out; then
log in with the Google button using a Google account that has the same email (different letter
case); confirm you are logged in to the same account (the order is listed), that only one account
exists for that address, and that the password still works afterwards.

**Acceptance Scenarios**:

1. **Given** a verified account created with email and password, **When** its owner continues
   with a Google account whose email is the same address (ignoring letter case and surrounding
   spaces), **Then** Google is linked to that account, the owner is logged in to it, no second
   account is created, and their name, language, orders, addresses, wishlist and reviews are
   unchanged.
2. **Given** an account already linked to Google, **When** its owner continues with the same
   Google account again, **Then** they are logged in to that account, even if the email on the
   Google account has changed since it was linked.
3. **Given** an account linked to Google that also has a password, **When** its owner logs in with
   email and password, **Then** that still works.
4. **Given** an account created with email and password that was never verified, **When** someone
   continues with a Google account with that email, **Then** the account becomes verified, it is
   linked to Google and logged in, and its existing password stops working (the owner can set a
   new one with "Forgot your password?"), so that whoever typed that unverified password cannot
   use it.
5. **Given** a guest with items in their cart or a heart they pressed before logging in, **When**
   they log in with Google, **Then** the cart is merged and the heart is saved exactly as after an
   email-and-password login.
6. **Given** Google has just been linked to an existing account, **When** the link is saved,
   **Then** an email in the account's language tells the owner that Google login was added, when,
   and what to do if it was not them. Later Google logins to the same account send no email.

---

### User Story 3 - The Google button fits the auth pages in both languages and on mobile (Priority: P2)

On the login and sign-up pages, the customer sees a Google button and an "or"
divider separating it from the email form. Both look like part of the store's centred auth card:
the same widths, spacing, corners and type, in English and Arabic, from a narrow phone to a
desktop screen.

**Why this priority**: The button works without polish, but an out-of-place or broken layout,
especially in Arabic or on a phone, makes the store look untrustworthy at the moment it asks for
an account.

**Independent Test**: Open the login and sign-up pages in English and Arabic at 320px, 768px and
1280px widths; confirm the button and divider sit inside the card, line up with the form fields,
never cause horizontal scrolling, and that the button can be reached and used with the keyboard.

**Acceptance Scenarios**:

1. **Given** the login or sign-up page, **When** it loads, **Then** the Google button appears above the email form, followed by an "or" divider (a line on each side of the
   word), and the button is as wide as the form fields.
2. **Given** the Arabic site, **When** the login or sign-up page loads, **Then** the button text
   and divider are in Arabic, the layout is mirrored right-to-left, and the Google logo sits at the
   start of the button text on the reading side.
3. **Given** a keyboard user, **When** they tab through the login or sign-up page, **Then** the
   Google button receives a visible focus mark in a logical order and can be activated with Enter
   or Space; screen readers announce it by its translated label.
4. **Given** a customer who has selected the Google button, **When** the store is preparing to
   send them to Google, **Then** the button shows that it is working and cannot be pressed a
   second time.
5. **Given** a browser with JavaScript turned off, **When** the customer selects the Google
   button, **Then** the Google login still works.

---

### User Story 4 - Customers who only use Google can still manage their account (Priority: P3)

A customer whose account was created through Google has no password. They open "My account" and
see that they log in with Google. If they want a password too, the store tells them how to set one,
and "Forgot your password?" works for them like for anyone else.

**Why this priority**: Rare, and the account works fully without a password. It only avoids a
confusing "current password" form for people who never had one.

**Independent Test**: Create an account through Google, open "My account", confirm the password
section explains that the account uses Google and offers a way to set a password; follow it,
receive the reset email, set a password and log in with email and password.

**Acceptance Scenarios**:

1. **Given** a logged-in customer whose account has no password, **When** they open "My account",
   **Then** the password section says they log in with Google and offers a "set a password" action
   that sends a password link to their email, instead of asking for a current password.
2. **Given** an account with no password, **When** someone requests a password reset for its
   email, **Then** a reset email is sent as for any account, and completing it adds a password.
3. **Given** an account with no password, **When** someone tries to log in with its email and any
   password, **Then** they see the usual "The email or password is incorrect" message, which does
   not reveal that the account uses Google.

---

### Edge Cases

- **Google email not verified by Google**: the store refuses to log in or create an account with
  it and shows a translated message to use another Google account or sign up with email.
- **Different Google account, same email**: an account already linked to one Google account is
  not linked to a second one. The store refuses with a translated message to log in with the
  original Google account or with email and password ("Forgot your password?" stays available).
- **Google returns no name**: the account name is the part of the email before the "@". A Google
  name longer than 100 characters is shortened to 100. Names in any script are kept as they are.
  The customer can change the name later in "My account".
- **Something fails between Google and the store** (Google unavailable, an expired or tampered
  return from Google, the visitor waits too long on Google's screen): the visitor returns logged
  out to the login page with a translated message that Google login did not work and they can try
  again or use email and password. No account is created and no technical error is shown.
- **The Google return is reused or comes from a flow the visitor did not start** (for example, a
  link sent by someone else): it is refused, and nobody is logged in.
- **Language switched during the flow**: the visitor returns in the language of the page where
  they selected the button.
- **Return address**: the page the customer returns to after Google is limited to pages of this
  store, as for the password login.
- **Logged-in customer**: as today, a logged-in customer who opens the login or sign-up page is
  taken to the Home page, so they never see the Google button.
- **Login limits**: the failed-password limits (per device and per email) do not block a Google
  login, because Google proves who the customer is. A device that starts Google login many times
  in a short period is limited (FR-018).
- **Admins**: an admin may log in with Google. The same admin rules apply as for a password login:
  admin work requires a login no older than 12 hours. Google login never grants or removes admin
  rights.
- **Sign-up with a password for an email that already has a Google-created account**: the
  existing "An account with this email already exists" message is shown, with the link to log in
  (where the Google button is) and to reset the password.
- **Double tap on the Google button**: only one Google flow starts.
- **Google profile photo**: it is never stored or shown (store content rules forbid faces).

## Requirements *(mandatory)*

### Functional Requirements

**Button and layout**

- **FR-001**: The login page and the sign-up page MUST show a Google login button at the
  top of the auth card, above the email form, followed by an "or" divider separating it from the email form. No other page
  shows the button.
- **FR-002**: The button MUST look like part of the store's auth card, not a pasted-in Google
  widget: the same width as the form fields, and the store's corner radius, spacing, fonts and
  colors, in both languages. Fitting the design comes first. The wording is not fixed: any short,
  translated label that says the customer is using Google is acceptable (for example "Continue
  with Google", or "Log in with Google" / "Sign up with Google" to match each page). The button
  MUST show the Google logo, kept as Google provides it, as the only Google-styled element.
- **FR-003**: The button and divider MUST be mirrored correctly in Arabic (right-to-left), and MUST
  fit without horizontal scrolling or clipped text at widths from 320px up, in both languages.
- **FR-004**: The button MUST be keyboard-accessible with a visible focus mark and a translated
  accessible label, MUST show a working state after it is selected, and MUST prevent a second
  press until the visitor has left for Google.
- **FR-005**: The Google login MUST work with JavaScript turned off in the browser.
- **FR-006**: When the store has not been set up to use Google, the button and the divider MUST NOT
  be shown, and the login and sign-up pages MUST look and work as they do today.

**Accounts and linking**

- **FR-007**: Continuing with a Google account that is not yet linked, whose email has no store
  account, MUST create one account with that email address, the Google name (see FR-008), the
  current page's language as the account's language, and the account marked as verified. No
  verification email is sent.
- **FR-008**: The account name MUST be the name Google provides, trimmed and shortened to at most
  100 characters, or the part of the email address before the "@" when Google provides no name.
- **FR-009**: When the Google email matches an existing account's email (ignoring letter case and
  surrounding spaces), the store MUST link Google to that account and log the customer in to it.
  It MUST NOT create a second account for the same email address.
- **FR-010**: Linking MUST NOT change the account's name, language, password (except as in
  FR-011), orders, addresses, cart, wishlist, reviews or admin rights.
- **FR-011**: When Google is linked to an account that was not verified, the account MUST become
  verified and its existing password MUST be removed, so that only the email's owner can set one
  (through "Forgot your password?").
- **FR-012**: Once linked, the store MUST recognise the customer by their Google account, not by
  the email address, so that the customer still reaches the same account if the email on their
  Google account later changes.
- **FR-013**: A store account MUST be linked to at most one Google account, and a Google account to
  at most one store account. A different Google account with the email of an account already
  linked to Google MUST be refused with a translated, actionable message.
- **FR-014**: The store MUST accept only Google accounts whose email address Google reports as
  verified.
- **FR-015**: The store MUST use only the name, email address and its verified status from Google.
  It MUST NOT store or show the Google profile photo.

**Logging in**

- **FR-016**: A Google login MUST give the same result as a successful password login: a 30-day
  session that is not extended by use, the return to the page the customer was on (only pages of
  this store, the Home page if none), the guest cart merged into the account, a pending wishlist
  heart saved, and the header showing the account menu.
- **FR-017**: Accounts with and without a password MUST both be able to log in with Google once
  linked; accounts that also have a password MUST still be able to log in with it.
- **FR-018**: A device MUST be limited to 20 Google login starts within 15 minutes; further starts
  are refused with a translated message saying when to try again. Failed-password limits MUST NOT
  block a Google login.
- **FR-019**: The return from Google MUST be accepted only once, only on the browser that started
  the flow, and only within a short time after it started. Anything else MUST be refused without
  logging anyone in.

**Errors and language**

- **FR-020**: Every way the Google login can fail MUST show a translated message in the language
  of the page where the button was selected, saying what happened and what to do next, with no
  technical details. At minimum: cancelled by the customer, Google email not verified, Google
  account already linked elsewhere or different from the linked one, too many attempts (with when
  to retry), and a general "Google login did not work" for anything else.
- **FR-021**: All new text (button, divider, messages, "My account" password section text) MUST
  exist in English and Arabic. The store SHOULD ask Google to show its own screens in the active
  language.

**Accounts without a password**

- **FR-022**: For an account with no password, the "My account" password section MUST say that the
  customer logs in with Google and offer a "set a password" action that sends a password link to
  the account's email (the existing reset email), instead of the change-password form. The
  action MUST show a translated confirmation, and it counts toward the existing password-reset
  limits (one email every 60 seconds per address, 5 requests per 15 minutes per device).
- **FR-023**: Password reset MUST work for accounts with no password, adding a password. A password
  login attempt on an account with no password MUST show the usual "The email or password is
  incorrect" message.
- **FR-024**: No page or message MUST reveal whether an email address has an account or whether an
  account uses Google, beyond what the existing sign-up "email already used" message reveals.

**Notification email**

- **FR-025**: When Google is linked to an account that already existed (FR-009), the store MUST
  send one "Google login was added to your account" email to the account's address, in the
  account's language, using the store's branded email design. It MUST say when Google was added
  and, if the owner did not do this, to reset their password with a link to the "Forgot your
  password?" page and contact the store. It MUST contain no login or reset link of its own and no
  Google account details beyond the fact that Google was added.
- **FR-026**: The email MUST be sent only after the link is saved, MUST NOT delay or block the
  login, and a failure to send it MUST NOT undo the link or show an error to the customer. Accounts
  created through Google (FR-007) and later Google logins to an already linked account send no
  email.

### Key Entities

- **User Account** (existing): gains two facts: whether it has a password (accounts created through
  Google start without one), and its linked Google account, if any.
- **Google Link**: the connection between one store account and one Google account. Identified by
  Google's permanent account identifier (not the email). Has a creation time. A store account has
  at most one.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new customer can go from opening the sign-up page to being logged in with Google in
  under 30 seconds, not counting time spent typing on Google's own screens.
- **SC-002**: 0 duplicate accounts: every email address belongs to at most one store account after
  any mix of password sign-ups and Google logins.
- **SC-003**: 0 accounts created through Google receive a verification email or are asked to verify.
- **SC-004**: 0 existing customers lose access to their orders, addresses, wishlist or reviews by
  logging in with Google.
- **SC-005**: 100% of the failure cases in FR-020 show a specific, translated message; 0 show a
  technical error.
- **SC-006**: 0 untranslated strings appear in the Google login flow on the store's pages in either
  language, and all Arabic pages read right-to-left.
- **SC-007**: The login and sign-up pages, with the Google button and divider, display without
  horizontal scrolling at 320px, 768px and 1280px widths in both languages, and the button can be
  used with the keyboard alone.
- **SC-008**: 0 previously typed passwords on unverified accounts still work after Google is linked
  to those accounts.
- **SC-009**: 100% of links to existing accounts send exactly one "Google login was added" email in
  the account's language; 0 Google sign-ups or repeat Google logins send one.

## Assumptions

- Google is the only provider. Apple, Facebook and others are out of scope, as are Google One Tap,
  "sign in with Google" prompts on other pages, and showing or removing the Google link in "My
  account" (unlinking).
- The only new email is the "Google login was added" notice (FR-025). Sign-up through Google sends
  no welcome email, as password sign-up sends none.
- Accepting only Google-verified emails (FR-014) is what makes linking by email safe: Google has
  proved that the person owns the address, which is the same proof the store's own verification
  email gives.
- The store registers itself with Google and keeps its Google credentials in its environment
  settings, like other secrets. The button stays hidden until this is done (FR-006), so local
  development and existing tests keep working without Google.
- Automated tests do not reach the real Google; how they stand in for it is left to the plan, as
  for card payments in 015.
- The Google logo is a brand mark that Google asks sign-in buttons to show, so it is an accepted
  exception to the store's Lucide-only icon rule. It contains no faces. Apart from the logo, the
  button follows the store's design rather than Google's default button look; the exact label is
  chosen during design (FR-002).
- The 20-starts-per-15-minutes device limit is a default chosen to be far above normal use, like the
  other device limits in 020, and can be adjusted during planning.
- The account's language is set once, at creation; linking Google to an existing account keeps its
  language.
