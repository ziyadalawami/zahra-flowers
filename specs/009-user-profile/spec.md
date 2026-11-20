# Feature Specification: User Profile, Saved Addresses and Change Password

**Feature Branch**: `009-user-profile`

**Created**: 2026-11-20

**Status**: Draft

**Input**: User description: "User profile: personal info, saved addresses, and change password.
Requirements: users can edit their name and phone number; saved addresses: add, edit, delete, and
set a default; at checkout, users can pick a saved address or enter a new one; change password,
requiring the current password. Out of scope: changing email, deleting the account, and login with
Google."

## Clarifications

### Session 2026-11-20

- Q: Should each saved address also store the recipient's name and phone, or only the place? → A:
  It stores the recipient's name and phone plus the place, with an optional label; choosing it at
  checkout fills in everything.
- Q: Should the store email the account holder when their password is changed? → A: Yes, a
  "password changed" email in the account's language, with the time and a link to reset the
  password; it never contains the password.
- Q: Should "Save to my addresses" start ticked or unticked when a new address is typed at
  checkout? → A: Unticked; the address is saved only if the customer ticks it.
- Q: Should changing the password log the customer out on their other devices? → A: Yes; the
  current browser stays logged in and every other session of the account ends.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Edit my name and phone number (Priority: P1)

A logged-in customer opens "My account" from the account menu. They see their name, their email
address (shown, not editable) and their phone number (empty until they add one). They change their
name or phone and save. A short translated message confirms the change, and the header's account
menu shows the new name straight away.

**Why this priority**: It is the entry point to the whole profile: the account page that holds the
other parts, and the one place customers can fix a misspelt name or add a phone the store can use.

**Independent Test**: Logged in, in English and Arabic, open "My account", change the name to an
Arabic name and add a phone number with Arabic-Indic digits; confirm the success message, the new
name in the account menu, and the phone stored in Western digits. Then submit an empty name and a
too-short phone and confirm both are refused with messages next to the fields.

**Acceptance Scenarios**:

1. **Given** a logged-in customer, **When** they choose "My account" in the account menu, **Then**
   they see the account page with sections for personal details, saved addresses and password, and
   the personal details form filled with their current name and phone.
2. **Given** the personal details form, **When** the customer changes the name and saves, **Then**
   the new name is stored, a translated success message appears, and the header account menu shows
   the new name.
3. **Given** the form, **When** the customer adds, changes or clears the phone number and saves,
   **Then** the phone is stored (or removed) and a success message appears.
4. **Given** an empty name, a name over 100 characters, or a phone that is not a valid number,
   **When** the customer saves, **Then** nothing is changed, each invalid field shows a translated
   message next to it, focus moves to the first invalid field, and everything typed is kept.
5. **Given** the account page, **When** the customer looks at the email address, **Then** it is shown
   read-only, with no way to change it.
6. **Given** a logged-out visitor, **When** they open the account page address, **Then** they are
   sent to log in and return to the account page afterwards.
7. **Given** scripts are turned off, **When** the customer edits and saves their details, **Then**
   it works through an ordinary form submission with the same messages.

---

### User Story 2 - Manage saved addresses (Priority: P1)

On the account page the customer keeps a list of delivery addresses: their own home, their office,
their mother's house. Each one holds who receives the flowers there (name and phone) and where
(street and building, area, city, optional notes), with an optional short label such as "Mum". They
can add, edit and delete addresses and mark one as the default.

**Why this priority**: Saved addresses are the main new value of this feature; flower customers
send to the same few people again and again, and retyping a full address on a phone is the slowest
part of checkout.

**Independent Test**: Add three addresses (one in Arabic), mark the second as default, edit the
third, delete the default, and confirm after each step that the list shows the right addresses in
the right order with exactly one default.

**Acceptance Scenarios**:

1. **Given** a customer with no saved addresses, **When** they open the addresses section, **Then**
   a translated message says they have no saved addresses, with an "Add address" button.
2. **Given** the "Add address" form, **When** the customer fills in the recipient name, phone,
   street and building, area and city (label and notes optional) and saves, **Then** the address
   appears in the list. The first address a customer saves becomes the default automatically.
3. **Given** a saved address, **When** the customer edits it and saves, **Then** the list shows the
   new details; orders already placed with the old details are unchanged.
4. **Given** a saved address, **When** the customer presses "Delete", **Then** they are asked to
   confirm; after confirming, the address is removed. Orders already placed to it are unchanged.
5. **Given** several saved addresses, **When** the customer chooses "Set as default" on one,
   **Then** that address is marked as the default and no other address is.
6. **Given** the default address is deleted and other addresses remain, **When** the list
   refreshes, **Then** the most recently added remaining address becomes the default, and a notice
   says which one.
7. **Given** the list, **When** it is shown, **Then** the default address comes first, followed by
   the others from newest to oldest, each showing its label (if any), recipient name, phone and
   address, with the default clearly marked.
8. **Given** a customer with 10 saved addresses, **When** they try to add another, **Then** it is
   refused with a translated message asking them to delete one first; the "Add address" link is
   replaced by a message explaining the limit.
9. **Given** invalid input in the address form, **When** the customer saves, **Then** the same
   rules and messages as the checkout's delivery details apply (required fields, lengths, phone
   format), and everything typed is kept.
10. **Given** scripts are turned off, **When** the customer adds, edits, deletes (with its
    confirmation step) or sets a default address, **Then** each action works through ordinary form
    submissions.

---

### User Story 3 - Use a saved address at checkout (Priority: P1)

At checkout, a customer with saved addresses sees them as choices above the delivery details. Their
default address is already selected, so the recipient and address are filled in. They can choose
another saved address or "A new address" and type one in, optionally saving it to their account for
next time.

**Why this priority**: This is where saved addresses pay off; without it they are a list nobody
uses.

**Independent Test**: With two saved addresses, start checkout and confirm the default is selected
and its details appear in the summary; switch to the other one and place the order; then check out
again with "A new address" and "Save to my addresses" ticked and confirm the new address is saved
and the order has the details typed.

**Acceptance Scenarios**:

1. **Given** a customer with saved addresses, **When** they open checkout, **Then** they see their
   saved addresses as choices (default first and pre-selected) plus "A new address", and the
   recipient and address fields hold the chosen address's details.
2. **Given** the checkout form, **When** the customer chooses another saved address, **Then** the
   recipient name, phone and address fields change to that address's details.
3. **Given** a saved address is chosen, **When** the customer changes one of its fields for this
   order only and continues, **Then** the order uses the changed details and the saved address
   stays as it was.
4. **Given** the customer chooses "A new address", **When** they fill in the fields, **Then** they
   may tick "Save to my addresses" (unticked by default); if ticked, the address is added to their
   account when they continue to the summary, and becomes the default if they had none.
5. **Given** "Save to my addresses" is ticked but the customer already has 10 addresses, **When**
   they continue, **Then** checkout continues with the details typed, and a notice says the
   address was not saved because the limit was reached.
6. **Given** a customer with no saved addresses, **When** they open checkout, **Then** the form looks
   as it does today, with empty fields and the "Save to my addresses" option.
7. **Given** a customer returns to "Edit details" from the summary, **When** the form shows again,
   **Then** the details they entered are kept, not replaced by the default address.
8. **Given** "I'm the recipient" (feature 007), **When** the customer chooses it, **Then** it fills
   the recipient name and, if the profile has one, the phone number from their profile.
9. **Given** a saved address is edited or deleted in another tab while checkout is open, **When**
   the customer continues, **Then** the order uses the details shown in the form; nothing breaks
   because the saved address changed.
10. **Given** scripts are turned off, **When** the customer chooses a saved address, **Then** they
    can still pick it (for example by choosing it and pressing a "Use this address" button that
    reloads the form filled with it) and complete checkout.

---

### User Story 4 - Change my password (Priority: P2)

On the account page, the customer enters their current password and a new one. If the current
password is right, the password changes, they stay logged in on this device, they are logged out
everywhere else, and they receive an email saying their password was changed.

**Why this priority**: Important for account safety, but customers can already set a new password
through "Forgot password", so the store works without it.

**Independent Test**: Logged in on two browsers, change the password on one with the right current
password; confirm the first browser is still logged in, the second is logged out, the old password
no longer works, the new one does, and a "password changed" email arrived in the account's
language. Then try with a wrong current password and confirm it is refused.

**Acceptance Scenarios**:

1. **Given** the change password form, **When** it is shown, **Then** it has a "Current password"
   field and a "New password" field, each with a show/hide control, and the password rules (8 to
   128 characters) are shown before submitting.
2. **Given** the right current password and a valid new password, **When** the customer submits,
   **Then** the password changes, a translated success message appears, the customer stays logged
   in on this browser, and every other session of the account ends.
3. **Given** a wrong current password, **When** the customer submits, **Then** nothing changes and a
   translated message next to the current password field says it is incorrect; both fields are
   cleared.
4. **Given** a new password that breaks the rules, or is the same as the current one, **When** the
   customer submits, **Then** nothing changes and a translated message says why.
5. **Given** 5 wrong current passwords for the same account within 15 minutes, **When** the
   customer tries again, **Then** the form refuses further attempts for 15 minutes and says when
   they can try again; "Forgot password" stays available.
6. **Given** the password was changed, **When** the change completes, **Then** an email in the
   language the customer is using (as for every account email) tells the account holder their password was changed, at what time, and to
   reset it at once if it was not them, with a link to the "Forgot password" page; the email
   contains no password.
7. **Given** the form after any submission, **When** it is shown again, **Then** no password is
   ever filled back in.

---

### Edge Cases

- **Name in any script**: names may be Arabic, Latin or mixed, as at sign-up; surrounding spaces
  are removed, and a name of only spaces counts as empty.
- **Phone format**: the profile phone and saved address phones follow the checkout's rule: digits
  with an optional leading "+", spaces and dashes allowed and ignored; 7 to 15 digits after removing
  them; Arabic-Indic digits are accepted and stored as Western digits.
- **Clearing the phone**: an empty phone field removes the stored phone; the profile phone is
  optional.
- **Two tabs editing the same address**: the last save wins; neither tab shows an error. Editing or
  setting as default an address that was deleted in another tab shows a translated "this address
  no longer exists" message and the refreshed list.
- **Deleting the only address**: allowed; the customer then has no default and checkout shows empty
  fields.
- **Duplicate addresses**: saving the same details twice is allowed; the store does not merge them.
- **Another customer's address**: trying to view, edit, delete or set as default an address that
  belongs to someone else behaves exactly like an address that does not exist.
- **Session expires** while editing: saving sends the customer to log in and back to the page they
  were on; unsaved changes may be lost.
- **Changing the password while other devices are mid-checkout**: those sessions end; their carts
  and drafts follow the existing rules for logged-out users and are not lost from the account.
- **Admins**: staff accounts use the same account page; changing an admin's password also ends
  their other sessions, so they log in again where they were logged in elsewhere.
- **Language**: the saved address text is kept exactly as typed, in whichever language, and shown
  in its own text direction on both language versions of the site.
- **Email stays fixed**: no path in this feature changes the email address.

## Requirements *(mandatory)*

### Functional Requirements

**Account page and access**

- **FR-001**: Logged-in customers MUST have an account page, linked as "My account" from the
  account menu, with three sections: personal details, saved addresses and change password.
- **FR-002**: The account page and every action on it MUST be available only to the logged-in owner
  of the account, enforced by the store on every request (constitution Principle VI). Logged-out
  visitors opening it MUST be sent to log in and returned to it afterwards in the same language.
- **FR-003**: The account page MUST NOT be indexed by search engines.

**Personal details**

- **FR-004**: Customers MUST be able to change their name. The name MUST be 1 to 100 characters
  after trimming and MAY use any script (same rule as sign-up).
- **FR-005**: Customers MUST be able to add, change or remove a phone number on their profile. The
  phone is optional and follows the checkout phone rule (see Edge Cases).
- **FR-006**: The email address MUST be shown on the account page but MUST NOT be editable.
- **FR-007**: After a name change, the account menu MUST show the new name without the customer
  logging in again.
- **FR-008**: "I'm the recipient" at checkout MUST fill the recipient name from the profile name and,
  when the profile has a phone, the recipient phone from the profile phone. Both stay editable.

**Saved addresses**

- **FR-009**: A saved address MUST hold: an optional label (up to 40 characters), recipient name,
  recipient phone, street and building, area, city, and optional delivery notes, with the same
  required fields, lengths and phone rule as the checkout's delivery details (feature 007 FR-005,
  FR-007, FR-008).
- **FR-010**: Customers MUST be able to add, edit and delete their saved addresses. Deleting MUST ask
  for confirmation first.
- **FR-011**: A customer MUST have at most 10 saved addresses. Adding an 11th MUST be refused with a
  translated message, on the account page and at checkout.
- **FR-012**: When a customer has at least one saved address, exactly one MUST be the default. The
  first address saved becomes the default; the customer can make any other address the default; if
  the default is deleted, the most recently added remaining address becomes the default.
- **FR-013**: The address list MUST show the default address first, then the rest from newest to
  oldest, each with its label (if any), recipient name, phone and address, and the default clearly
  marked.
- **FR-014**: Editing or deleting a saved address MUST NOT change any order already placed or any
  checkout details already entered.

**Checkout**

- **FR-015**: The checkout form MUST show the customer's saved addresses as choices, default first
  and pre-selected when the form is first opened, plus a "A new address" choice. Choosing a saved
  address MUST fill the recipient name, phone and address fields with its details.
- **FR-016**: Fields filled from a saved address MUST stay editable; changes apply to that order only
  and MUST NOT change the saved address.
- **FR-017**: When entering a new address, the customer MUST be able to tick "Save to my addresses"
  (unticked by default). If ticked and the details are valid, the address MUST be added to the
  account when the customer continues to the summary; if the 10-address limit is reached, checkout
  continues without saving and shows a translated notice.
- **FR-018**: Returning to the form from the summary MUST keep the details already entered rather
  than re-selecting the default address.
- **FR-019**: All existing checkout rules (feature 007) continue to apply unchanged to the details
  submitted, whether they came from a saved address or were typed.

**Change password**

- **FR-020**: Customers MUST be able to change their password by entering their current password and
  a new one. The new password MUST follow the existing rules (8 to 128 characters), which are shown
  before submitting, and MUST differ from the current one. Both fields MUST have a show/hide
  control.
- **FR-021**: A wrong current password MUST leave the password unchanged and show a translated
  message. After 5 wrong current passwords for the same account within 15 minutes, further
  attempts MUST be refused for 15 minutes with a message saying when to try again.
- **FR-022**: A successful change MUST keep the customer logged in on the current browser and end
  every other session of the account.
- **FR-023**: A successful change MUST send an email, in the language of the page the change was
  made from (as for every account email, feature 002), saying the password
  was changed (with the time, formatted for that language) and a link to the "Forgot password" page
  to use if the change was not theirs. The email MUST NOT contain the password.
- **FR-024**: Passwords MUST never be sent back to the form or shown after submission, and MUST NOT
  appear in logs.

**Quality**

- **FR-025**: Every form on the account page MUST be validated by the store on submission; invalid
  submissions MUST show translated, field-specific messages, keep what was typed (except
  passwords), and move focus to the first invalid field. Every save MUST show a pending state and a
  translated success or failure message.
- **FR-026**: All new text (labels, hints, buttons, messages, the password-changed email) MUST exist
  in English and Arabic, and every new screen MUST lay out correctly right to left.
- **FR-027**: Every action in this feature MUST work with a keyboard alone and without scripts, with
  translated accessible labels on all controls.
- **FR-028**: Logs MUST NOT contain names, phone numbers, addresses or passwords; they refer to
  accounts and addresses by identifiers only.
- **FR-029**: Input validation, the address limit, the default-address rules, the checkout choice of
  saved address, the current-password check with its attempt limit, and the ending of other sessions
  MUST be covered by automated tests (constitution Principle IV).

### Key Entities

- **Customer account** (existing, feature 002): gains an optional phone number. Its name becomes
  editable; its email stays fixed.
- **Saved address**: A delivery destination kept on one customer account for reuse: optional
  label, recipient name and phone, street and building, area, city, optional notes, whether it is
  the account's default, and when it was added. Belongs to exactly one account; at most 10 per
  account, exactly one default when any exist.
- **Order and checkout details** (existing, feature 007): keep their own copy of the recipient and
  address; they are filled from a saved address but never linked to it, so later edits never reach
  them.
- **Session** (existing): all of an account's sessions except the current one end when the password
  is changed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A returning customer with a saved default address can go from pressing "Checkout" to
  the order summary without typing any recipient or address details, in under 1 minute on a phone.
- **SC-002**: A customer can change their name or phone, or add a saved address, in under 1 minute
  on a phone.
- **SC-003**: In 100% of test cases an account with saved addresses has exactly one default, after
  every add, edit, delete and set-default action.
- **SC-004**: 100% of attempts to view or change another customer's saved address, or to use the
  account page while logged out, are refused without revealing whether the address exists.
- **SC-005**: 100% of password changes with a wrong current password are refused, and after a
  successful change the old password no longer works and every other session is logged out in
  100% of test cases.
- **SC-006**: Editing or deleting a saved address changes no existing order in 100% of test cases.
- **SC-007**: Every action in this feature can be completed with a keyboard alone and with scripts
  turned off, and automated accessibility checks of the account page and the checkout form report
  no serious issues in either language.

## Assumptions

- Changing the email address, deleting the account, login with Google (or any other provider),
  two-factor authentication and an account activity list are out of scope.
- The profile phone is optional and not verified; it only pre-fills checkout. Feature 007's phone
  rule is reused so a profile phone is always valid at checkout.
- A saved address includes the recipient's name and phone, because customers often send flowers to
  the same people; a customer's own home is saved with their own name.
- 10 saved addresses is enough for a flower store customer; the limit keeps the list readable on a
  phone and can change later without affecting the design.
- The limit on wrong current passwords (5 in 15 minutes) matches the existing login limit per
  device; reaching it does not lock normal login or password reset.
- The password-changed email is a security notice, not an order email, so it does not conflict with
  feature 007's "no order emails" rule; it uses the existing email setup and the account's
  language.
- The store delivers within one service area, so saved addresses, like checkout, have no country
  field and are not checked against a delivery area.
- Saved addresses are kept until the customer deletes them; there is no automatic expiry.
- The existing login with return path, account menu, email delivery, password rules and checkout
  (features 002 and 007) are reused.
