# Feature Specification: User Authentication (Sign Up, Login, Email Verification, Password Reset)

**Feature Branch**: `002-user-auth`

**Created**: 2026-11-14

**Status**: Draft

**Input**: User description: "User authentication: sign up, login, logout, forgot/reset password,
and email verification. Sign up with name, email, and password; users must verify their email
before they can log in; login and logout, and the header login link shows the user's account menu
when logged in; forgot password sends a reset link by email; clear error messages (wrong password,
email already used, expired link); all auth pages and emails in English and Arabic. Out of scope:
login with Google, profile editing, and admin roles."

## Clarifications

### Session 2026-11-14

- Q: When someone fails to log in, should the store say which part was wrong, or show one combined
  message? → A: One combined message, "The email or password is incorrect", with a link to reset
  the password; the login page never reveals whether an email has an account.
- Q: After a new user selects the verification link in their email, should they be logged in
  automatically? → A: No. They see "Your email is verified" with a link to log in, and log in with
  their password.
- Q: How long should a customer stay logged in before they have to log in again? → A: 30 days
  from login, not extended by activity, with no "remember me" option.
- Q: After a password is reset, should the store send the account owner a "your password was
  changed" email? → A: Yes. A translated notification email is sent, saying what to do if the
  owner did not make the change.
- Q: After repeated failed logins, should the store block that email address, or only the device
  trying it? → A: Both, at different thresholds. A device is blocked for 15 minutes after 5
  failures within 15 minutes; an email address is blocked for 15 minutes after 20 failures within
  1 hour from any devices.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create an account and verify the email address (Priority: P1)

A new visitor selects the login link in the header, chooses to create an account, and enters
their name, email address, and a password. The store tells them to check their inbox. They receive
an email, in the language they were using, with a verification link. Selecting the link confirms
their address, and the store tells them their account is ready and they can now log in.

**Why this priority**: No one can log in until accounts exist and are verified; every other story
depends on this one.

**Independent Test**: Sign up with a new email address in English, open the verification email,
select the link, and confirm the store reports the account as verified. Repeat in Arabic and
confirm the pages and the email are in Arabic and right-to-left.

**Acceptance Scenarios**:

1. **Given** a visitor on the sign-up page, **When** they submit a valid name, email address, and
   password, **Then** an account is created as unverified, a verification email is sent, and a
   "check your email" page is shown naming the address it was sent to.
2. **Given** a visitor who just signed up, **When** they open the verification email, **Then** it
   is in the language they used to sign up, greets them by name, and contains a verification link
   with its expiry time stated.
3. **Given** an unverified account, **When** the owner selects a valid verification link,
   **Then** the account becomes verified and a confirmation page invites them to log in.
4. **Given** a visitor on the sign-up page, **When** they enter an email address that already
   belongs to an account, **Then** they see "An account with this email already exists" with a
   link to log in and a link to reset the password, and no new account is created.
5. **Given** a visitor on the sign-up page, **When** they leave a field empty, enter an invalid
   email address, or enter a password that does not meet the rules, **Then** a translated message
   appears next to each problem field, their other entries are kept (except the password), and no
   account is created.
6. **Given** a verification link older than its expiry time, **When** it is selected, **Then** a
   page explains the link has expired and offers to send a new one.

---

### User Story 2 - Log in and see the account menu (Priority: P1)

A visitor with a verified account selects the login link in the header and enters their email
address and password. They are logged in and returned to the page they were on. The header no
longer shows the login link; in its place is an account menu showing their name, which they can
open to log out.

**Why this priority**: Logging in is the reason accounts exist; together with Story 1 it forms
the minimum useful slice.

**Independent Test**: With a verified account, log in from the Shop page and confirm you return to
the Shop page, the header shows your name in an account menu, and the login link is gone; reload
the page and open a new tab and confirm you are still logged in.

**Acceptance Scenarios**:

1. **Given** a verified account, **When** the owner submits the correct email address and
   password, **Then** they are logged in and taken back to the page they were on before opening
   the login page (the Home page if there was none).
2. **Given** a logged-in user, **When** any page loads, **Then** the header shows an account
   menu labelled with their name in place of the login link, on all screen sizes including inside
   the collapsed mobile menu.
3. **Given** a visitor on the login page, **When** they submit a password that does not match the
   email address, or an email address with no account, **Then** they see "The email or password is
   incorrect" with a link to reset the password, and remain logged out.
4. **Given** an account that has not been verified, **When** its owner submits the correct email
   address and password, **Then** they are not logged in, and are told their email address must be
   verified first, with an option to resend the verification email.
5. **Given** a logged-in user, **When** they close the browser and return within the session
   period, **Then** they are still logged in.
6. **Given** a logged-in user, **When** they open the login, sign-up, or forgot-password page,
   **Then** they are taken to the Home page instead.

---

### User Story 3 - Log out (Priority: P1)

A logged-in user opens the account menu in the header and selects "Log out". They are logged out
on that browser, returned to the Home page, and the header shows the login link again.

**Why this priority**: Users, especially on shared devices, must be able to end their session.
It is small but required for login to be safe.

**Independent Test**: While logged in, log out from the account menu and confirm the header shows
the login link, and that using the browser's back button does not show a logged-in state.

**Acceptance Scenarios**:

1. **Given** a logged-in user, **When** they select "Log out" in the account menu, **Then** their
   session on that browser ends, they are taken to the Home page in their current language, and
   the header shows the login link.
2. **Given** a user who has just logged out, **When** they go back to a previously viewed page,
   **Then** the page shows them as logged out.
3. **Given** a user logged in on two browsers, **When** they log out on one, **Then** they remain
   logged in on the other.

---

### User Story 4 - Reset a forgotten password (Priority: P2)

A user who has forgotten their password selects "Forgot your password?" on the login page and
enters their email address. The store says that if an account exists for that address, a reset
link has been sent. They receive an email in their language with a reset link, choose a new
password, and can then log in with it.

**Why this priority**: Without self-service reset, a forgotten password locks a customer out
permanently, but it only matters once accounts exist and are in use.

**Independent Test**: Request a reset for a verified account, open the email, set a new password,
and confirm the old password no longer works and the new one does.

**Acceptance Scenarios**:

1. **Given** a visitor on the forgot-password page, **When** they submit an email address,
   **Then** the same confirmation message is shown whether or not an account exists for it, and a
   reset email is sent only if one does.
2. **Given** a reset email, **When** the user opens it, **Then** it is in the language they used
   to request it, and contains a reset link with its expiry time stated.
3. **Given** a valid reset link, **When** the user submits a new password that meets the rules
   (entered twice, matching), **Then** the password is changed, the user is told it was changed
   and invited to log in, and the link can no longer be used.
4. **Given** a password has just been reset, **When** the old password is used to log in,
   **Then** it is rejected; **and** any sessions that were logged in on other browsers are logged
   out.
5. **Given** a reset link that has expired or has already been used, **When** it is selected,
   **Then** a page explains the link is no longer valid and offers to request a new one.
6. **Given** a reset completed for an account that was never verified, **When** the password is
   changed, **Then** the account also becomes verified, since the user has proved they own the
   email address.
7. **Given** a password has just been reset, **When** the change is saved, **Then** a "your
   password was changed" email is sent to the account's address, in the language of the reset
   page, with a link to reset the password again if the owner did not make the change.

---

### User Story 5 - Resend the verification email (Priority: P3)

A user who did not receive their verification email, or whose link expired, asks the store to
send a new one, from the "check your email" page, the expired-link page, or the login page after
an unverified login attempt.

**Why this priority**: Emails get lost or filtered as spam; without a resend option an
unverified user is stuck. It is a recovery path rather than the main flow.

**Independent Test**: Sign up, do not verify, request a new verification email, and confirm the
new link works and the earlier link no longer does.

**Acceptance Scenarios**:

1. **Given** an unverified account, **When** the owner requests a new verification email, **Then**
   a new email is sent, and only the newest link verifies the account.
2. **Given** a verification email was sent less than 60 seconds ago, **When** the user requests
   another, **Then** they are told to wait and how long, and no email is sent.
3. **Given** an address that has no account or is already verified, **When** a resend is
   requested for it, **Then** the same neutral confirmation is shown and no verification email is
   sent.

---

### Edge Cases

- A user selects a verification link for an account that is already verified: they see a
  message that the account is already verified, with a link to log in, not an error.
- A user selects a malformed or tampered link (verification or reset): they see the same
  "link is not valid" page as for an expired link, with the option to request a new one.
- A user enters their email address with capital letters or surrounding spaces: it is treated as
  the same address (`Sara@Example.com ` = `sara@example.com`), both at sign-up and login.
- Someone signs up with an address that already has an *unverified* account: they see the
  "account already exists" message, with an option to resend the verification email.
- Repeated failed login attempts from one device (5 within 15 minutes): that device's login
  attempts are refused for 15 minutes with a translated message saying when to try again; the
  account owner on another device can still log in.
- Many failed login attempts for one email address from several devices (20 within 1 hour): all
  login attempts for that address are refused for 15 minutes with the same message, and the account
  owner can still use password reset.
- A user switches language while on an auth page, including one opened from an email link: they
  stay on the same page in the other language, and the link in the address remains usable.
- A user requests several reset emails: only the newest reset link works.
- A logged-in user opens a password reset link (e.g. for their own account): the reset still
  works, and completing it logs out their other sessions.
- A user submits a form twice by double-tapping: only one account is created and only one email
  is sent.
- An email fails to send: the user sees a translated message that the email could not be sent and
  can try again; for sign-up, the account is still created and can be verified via resend.
- A user's name contains Arabic, Latin, or mixed script: it is accepted and displayed correctly in
  the account menu and emails in both languages.
- A user logged in on a phone opens the collapsed menu: the account menu (with their name and
  log out) is reachable there.

## Requirements *(mandatory)*

### Functional Requirements

**Sign up**

- **FR-001**: Visitors MUST be able to create an account by providing a name, an email address,
  and a password. The sign-up page MUST be reachable from the login page and the login page from
  the sign-up page.
- **FR-002**: The name MUST be 1 to 100 characters after trimming surrounding spaces, and MAY use
  any script (Arabic, Latin, or mixed).
- **FR-003**: The email address MUST be a valid address format. Email addresses MUST be compared
  without regard to letter case or surrounding spaces, and each address MAY belong to only one
  account.
- **FR-004**: The password MUST be at least 8 and at most 128 characters. The password rules MUST
  be shown on the sign-up and reset pages before the user submits.
- **FR-005**: Password fields MUST offer a control to show or hide the typed password.
- **FR-006**: A new account MUST start as unverified, and the system MUST send a verification
  email immediately after sign-up.
- **FR-007**: Signing up with an email address that already belongs to an account (verified or
  not) MUST show "an account with this email already exists", with links to log in and to reset
  the password (and to resend verification if that account is unverified), and MUST NOT create a
  second account.

**Email verification**

- **FR-008**: A verification link MUST expire 24 hours after it is sent, MUST work only once, and
  MUST stop working when a newer verification link is sent for the same account.
- **FR-009**: Selecting a valid verification link MUST mark the account as verified and show a
  confirmation with a link to log in. It MUST NOT log the user in.
- **FR-010**: Users MUST be able to request a new verification email from the "check your email"
  page, the invalid-link page, and the login page after an unverified login attempt. Requests for
  the same account MUST be limited to one every 60 seconds.
- **FR-011**: Accounts that are not verified MUST NOT be able to log in.

**Login and logout**

- **FR-012**: Users with a verified account MUST be able to log in with their email address and
  password.
- **FR-013**: When the email address or the password is wrong, the system MUST show one message,
  "The email or password is incorrect", without revealing which of the two was wrong or whether
  the address has an account.
- **FR-014**: When the email and password are correct but the account is unverified, the system
  MUST say that the email address must be verified first and offer to resend the verification
  email.
- **FR-015**: Failed logins MUST be limited at two levels, each refusal telling the user when they
  can try again:
  - After 5 failed login attempts from the same device within 15 minutes, the system MUST refuse
    further login attempts from that device for 15 minutes, for any email address.
  - After 20 failed login attempts for the same email address within 1 hour, from any devices, the
    system MUST refuse further login attempts for that address for 15 minutes.
  The refusal message MUST NOT reveal whether the email address has an account. Password reset
  MUST remain available while a block is in force.
- **FR-016**: After logging in, the user MUST be returned to the page they were on before opening
  the login page, or the Home page if there is none. The return address MUST only ever point to a
  page of this store.
- **FR-017**: A login session MUST last 30 days from login, including across browser restarts,
  unless the user logs out or resets their password. Using the site MUST NOT extend it, and there
  is no "remember me" option.
- **FR-018**: A logged-in user who opens the login, sign-up, or forgot-password page MUST be taken
  to the Home page.
- **FR-019**: Logged-in users MUST be able to log out from the account menu. Logging out MUST end
  the session on that browser only and take the user to the Home page in their current language.

**Header account menu**

- **FR-020**: When a user is logged in, the header MUST show an account menu, labelled with the
  user's name, in place of the login link; when logged out, it MUST show the login link. This
  MUST apply on every page and in the collapsed mobile menu.
- **FR-021**: The account menu MUST show the user's name and email address and a "Log out"
  action. It MUST be opened, used, and closed by keyboard as well as by pointer, and MUST close
  when the user selects outside it or presses Escape.
- **FR-022**: Long names MUST be shortened in the header label without breaking the header layout
  on narrow screens; the full name MUST be shown inside the menu.

**Forgot and reset password**

- **FR-023**: Users MUST be able to request a password reset by entering their email address. The
  system MUST show the same confirmation whether or not an account exists, and send a reset email
  only when one does.
- **FR-024**: A reset link MUST expire 1 hour after it is sent, MUST work only once, and MUST stop
  working when a newer reset link is sent for the same account. Reset requests for the same
  address MUST be limited to one every 60 seconds.
- **FR-025**: The reset page MUST ask for the new password twice and MUST reject it if the two do
  not match or it does not meet the password rules (FR-004).
- **FR-026**: Completing a reset MUST change the password, end all existing sessions for that
  account on every browser, mark the account as verified if it was not, show a confirmation with
  a link to log in, and send a "your password was changed" notification email to the account's
  address. The notification MUST contain no reset link of its own; it MUST link to the
  forgot-password page so an owner who did not make the change can reset the password again.

**Error messages**

- **FR-027**: Every error MUST be shown in the active language, say what went wrong, and say what
  the user can do next. Field problems MUST appear next to the field they concern, and form-wide
  problems at the top of the form. At minimum, the store MUST have distinct messages for: wrong
  email or password, email already used, email not verified, expired or invalid link, passwords
  that do not match, password that does not meet the rules, invalid email address, required field
  missing, too many attempts (with when to retry), and email could not be sent.
- **FR-028**: When a form is rejected, the user's entries MUST be kept, except password fields,
  which MUST be cleared.
- **FR-029**: Every form MUST show that it is working while a submission is in progress and MUST
  prevent a second submission until the first one finishes.

**Language**

- **FR-030**: All auth pages (sign up, check your email, verification result, login, forgot
  password, reset password, invalid link) and all messages MUST exist in English and Arabic and
  follow the active language and text direction, as every other page does.
- **FR-031**: Every email MUST be written in the language the user was using when the action that
  triggered it happened: the sign-up language for the verification email after sign-up, and the
  language of the page where the request was made for resent verification, reset, and
  password-changed emails. Arabic emails MUST read right-to-left.
- **FR-032**: Each email MUST have a translated subject, greet the user by name, and say what to do
  if the user did not make the request or change. Verification and reset emails MUST also state
  what the link does and when it expires.
- **FR-033**: Links in emails MUST open the matching page in the language of the email.

**Privacy and security**

- **FR-034**: Passwords MUST never be shown, sent by email, or stored in a readable form.
- **FR-035**: Apart from the sign-up "email already used" message, no page or message MUST reveal
  whether an email address has an account.

### Key Entities

- **User Account**: A registered customer. Has a name, an email address (unique, case-insensitive),
  a password (never stored readably), a verification status (unverified or verified, with when it
  was verified), a preferred language (the language used at sign-up), and a creation date.
- **Session**: A logged-in state for one account on one browser. Has a start time and an expiry
  (30 days). One account can have several sessions at once; all end when the password is reset.
- **Verification Link**: A single-use link that proves ownership of an account's email address.
  Belongs to one account, expires after 24 hours, and is replaced by any newer one.
- **Password Reset Link**: A single-use link that allows setting a new password. Belongs to one
  account, expires after 1 hour, and is replaced by any newer one.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new visitor can complete sign-up (form submitted) in under 2 minutes, and from
  sign-up to a verified, logged-in account in under 5 minutes when the email arrives promptly.
- **SC-002**: 95% of verification and reset emails arrive in the user's inbox within 1 minute of
  the request.
- **SC-003**: A returning user can log in, from opening the login page, in under 30 seconds.
- **SC-004**: 100% of the error situations listed in FR-027 show a specific, translated message
  that tells the user what to do next; 0 show a generic or technical error.
- **SC-005**: 0 untranslated strings appear on any auth page or in any auth email in either
  language, and all Arabic pages and emails read right-to-left.
- **SC-006**: 0 expired, used, or replaced links succeed in verifying an account or changing a
  password.
- **SC-007**: 0 accounts that are not verified are able to log in.
- **SC-008**: The account menu, login, logout, and every auth form can be completed using only the
  keyboard, and display without horizontal scrolling at 320px, 768px, and 1280px widths in both
  languages.
- **SC-009**: Fewer than 5% of users who start sign-up need more than one verification email to
  verify their account.

## Assumptions

- The header's login link, which currently leads to a "coming soon" page, now leads to the real
  login page. The cart remains a placeholder.
- This is the first feature that stores data and sends email, so it introduces a store of user
  accounts and an email-sending service. Choosing them is left to the plan.
- The account menu contains only the user's name, email, and "Log out". Links to orders, profile,
  or settings will be added by the features that create those pages (profile editing is out of
  scope).
- The requirement "wrong password" is met by a single "email or password is incorrect" message
  (confirmed in Clarifications), so that the login page does not reveal which addresses have
  accounts. "Email already used" is shown
  on sign-up as requested, which reveals that one address has an account; this is accepted as a
  normal trade-off for a store.
- Verifying an email address does not log the user in automatically; they log in afterwards
  (confirmed in Clarifications). This avoids logging in whoever opens a forwarded email.
- Unverified accounts are kept indefinitely; automatic clean-up of abandoned accounts is not part
  of this feature.
- There is no "remember me" option; every login lasts 30 days unless the user logs out.
- No page in this feature requires being logged in. Protecting pages such as orders or checkout
  will be specified with those features.
- There is a single kind of user (customer). Admin roles, login with Google or other providers,
  changing the email address or password while logged in, and deleting an account are out of
  scope.
- Link expiry times (24 hours for verification, 1 hour for reset), the 60-second resend limit, and
  the login limits in FR-015 are standard values that can be adjusted during
  planning without changing the user experience described here.
