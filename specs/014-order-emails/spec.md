# Feature Specification: Order Email Notifications

**Feature Branch**: `014-order-emails`

**Created**: 2026-11-22

**Status**: Draft

**Input**: User description: "Order email notifications. Order confirmation email with the order summary. Email on every order status change. Emails sent in the customer's language. Branded email design matching the site, including the Zahra logo. Existing auth emails restyled to match. Out of scope: SMS, newsletters, and marketing emails."

## Context: what already exists

- The store already sends three account emails: email verification, password reset, and "password changed". Each comes in English or Arabic (right-to-left), with a plain-text version, through one shared layout: the store name as plain text, a greeting, paragraphs, one button, the link written out, a sign-off and a footer line. That layout doesn't use the site's fonts, colors, illustrations or logo.
- Customers check out with cash on delivery (007). An order has a number (`XXXX-XXXX`), items with names, prices and quantities, a subtotal, a delivery fee (0 shows "Free delivery"), a total, a recipient who may be someone else, an address, a delivery date and slot (012; older orders have no slot), and an optional gift message.
- Orders have five statuses (013): Pending, Preparing, Out for delivery, Delivered, Cancelled. Staff can move an order between any two. Customers can cancel their own Pending order. Every change is recorded with who made it (staff or customer).
- Today no email is sent about orders at all.
- The account records the language used at sign-up. Orders don't record a language.

## Clarifications

### Session 2026-11-22

- Q: When an order email fails to send, what should happen to it? → A: Try once, log the failure (ids only), no retry.
- Q: When staff change an order's status, can they skip the customer email for that change? → A: Yes. The staff confirmation step has a "Notify the customer by email" box, ticked by default; customer cancellations always send their email.
- Q: Which language should status emails use? → A: The order's language: the checkout page's language, saved with the order and never changed afterwards; older orders use the sign-up language, then English.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Customers get an order confirmation (Priority: P1)

A customer places an order. Within a minute they get an email confirming it, in the language of the page they placed it from. It shows the order number, what they ordered, the prices, the delivery fee and total, how they'll pay (cash on delivery, with the amount to have ready), who the flowers go to and where, the delivery date and time slot, and the gift message if there is one. A button opens the order page on the site.

**Why this priority**: The confirmation is the email customers expect most. Without it, someone sending flowers to another person has no record outside the site that the order went through.

**Independent Test**: Place an order in English and another in Arabic. Each produces exactly one confirmation in the matching language, with every detail matching the order page, and its button opens that order page.

**Acceptance Scenarios**:

1. **Given** a logged-in customer on the English review page, **When** they place an order, **Then** they get one confirmation email in English, sent to their account email, with the order number in its subject.
2. **Given** a customer on the Arabic review page, **When** they place an order, **Then** the confirmation is in Arabic, laid out right to left, with prices, dates and the slot written the way the Arabic site writes them.
3. **Given** an order with a delivery fee of 0, **When** the confirmation is sent, **Then** it shows "Free delivery" as the site does.
4. **Given** an order with no gift message, **When** the confirmation is sent, **Then** it has no gift message section.
5. **Given** a customer who presses "Place order" twice or in two tabs (which places one order), **When** the order is saved, **Then** exactly one confirmation is sent.
6. **Given** placing an order is refused (sold out, full slot, changed cart, limits), **When** the customer sees the refusal, **Then** no email is sent.

---

### User Story 2 - Customers hear about every status change (Priority: P1)

Whenever an order's status changes, the customer gets an email (unless staff chose not to notify them for that change, such as when correcting a mistake) saying what the new status means for them: their order is being prepared, it's out for delivery today, it was delivered, or it was cancelled. A cancellation email says who cancelled it (the customer or the store) and that there is nothing to pay. If the store reopens a cancelled order, the email says the order is active again and gives its current status. Each email has a button to the order page, where the timeline shows the full history.

**Why this priority**: Status emails are what makes tracking useful without the customer having to keep checking the site, especially on the delivery day.

**Independent Test**: As staff, move one order through Preparing, Out for delivery and Delivered; cancel another as the customer; cancel and then reopen a third as staff. Each change produces exactly one email with the right status and wording, in the order's language.

**Acceptance Scenarios**:

1. **Given** a Pending order, **When** staff change it to Preparing, **Then** the customer gets one "being prepared" email naming the order number and the delivery date and slot.
2. **Given** an order, **When** staff change it to Out for delivery, **Then** the email says it is on its way and names the recipient and the delivery slot.
3. **Given** an order, **When** staff change it to Delivered, **Then** the email says it was delivered.
4. **Given** a Pending order, **When** the customer cancels it, **Then** they get one email confirming they cancelled it and that nothing is owed.
5. **Given** an order, **When** staff cancel it, **Then** the email says the store cancelled it, nothing is owed, and how to contact the store; it never names the staff member.
6. **Given** a Cancelled order, **When** staff move it back to another status, **Then** the customer gets an email saying the order is active again, with its new status.
7. **Given** staff move an order from one status to another and back with "Notify the customer by email" left ticked, **When** each change is saved, **Then** one email is sent for each change, in the order the changes were made.
8. **Given** staff picked the wrong status and are correcting it, **When** they untick "Notify the customer by email" on the confirmation step and confirm, **Then** the status changes and no email is sent for that change.
9. **Given** a status change that is refused (stale, or not enough stock to reopen), **When** staff or the customer see the refusal, **Then** no email is sent.

---

### User Story 3 - Every email looks like Zahra Flowers (Priority: P2)

Every email from the store, order and account emails alike, shares one branded design that matches the site's "garden" look: the Zahra logo at the top, the site's colors and type feel, a delicate botanical touch, a clear main button, and a footer with the store name, a link to the site and a link to the contact page. It reads well on a phone and on a desktop, in English and in Arabic, and in common email apps, including when the app blocks images or uses dark mode.

**Why this priority**: The emails work without the new design, but a plain email that doesn't look like the site is easy to mistake for spam and doesn't earn trust.

**Independent Test**: Open each email type in both languages in the main email apps, on a phone and a desktop, with images on and off, and in dark mode. The logo (or the store name when images are off) is at the top, nothing overflows, Arabic reads right to left, and the button is easy to tap.

**Acceptance Scenarios**:

1. **Given** any store email, **When** it is opened with images allowed, **Then** the Zahra logo appears at the top.
2. **Given** an email app that blocks images, **When** the email is opened, **Then** the store name still appears in the header as text, and every piece of information and every link is still there.
3. **Given** an Arabic email, **When** it is opened, **Then** the whole layout (logo area, text, tables of items, prices, button, footer) reads right to left, and Arabic text is never letter-spaced.
4. **Given** a phone screen 320 pixels wide, **When** any email is opened, **Then** nothing needs sideways scrolling and the button can be tapped easily.
5. **Given** an email app in dark mode, **When** any email is opened, **Then** all text stays readable.
6. **Given** any email, **When** viewed as plain text, **Then** it holds the same information and links as the designed version.

---

### User Story 4 - Account emails move to the new design (Priority: P2)

The verification, password reset and "password changed" emails switch to the branded design. Their wording, links, expiry times, language rules and when they are sent all stay the same.

**Why this priority**: Customers get these first, so they set the impression, but the change is visual only.

**Independent Test**: Sign up, ask for a password reset, and change a password in each language. Each email arrives as before, with the same links working, now in the branded design.

**Acceptance Scenarios**:

1. **Given** a new sign-up, **When** the verification email arrives, **Then** it uses the branded design and its link verifies the account as before.
2. **Given** a password reset request, **When** the email arrives, **Then** it uses the branded design, its link works and expires as before, and the answers on the site are still the same whether or not the address has an account.
3. **Given** a password change, **When** the "password changed" email arrives, **Then** it uses the branded design and still shows the time of the change in the store's time zone.

---

### Edge Cases

- **Sending fails**: the order or status change is still saved and shown to the user as successful. The failure is recorded for staff to see in the logs, without the customer's email address or other personal details. No error is shown to the customer or staff member, and the action is not undone.
- **The email service is slow**: placing an order or changing a status is not held up by more than a moment waiting for the email.
- **Staff make several changes quickly**: one email per change that staff left "Notify the customer by email" ticked for, in order. Emails are not merged or delayed.
- **Correcting a mistaken status**: staff untick "Notify the customer by email" on the confirmation step, so the correction (and, if they did the same for it, the mistaken change) sends nothing. An email already sent for the mistake is not recalled.
- **Orders placed before this feature**: no confirmation is sent after the fact. Their status changes do send emails, in the customer's sign-up language (no order language was recorded then). Orders without a slot leave the slot out.
- **The customer switches language after ordering**: later status emails for that order stay in the order's language; a new order placed in the other language gets its emails in that language.
- **A product is renamed or deleted after the order**: emails show the names and prices copied into the order, never the current catalog.
- **The recipient is someone else**: emails go only to the customer's account email, never to the recipient.
- **Long text**: long names, addresses, gift messages and product names wrap instead of widening the email. Text typed by customers or staff is shown as text, never as formatting or links.
- **Mixed scripts**: an English name in an Arabic email (or the other way round), and the Western-digit order number, phone and prices, keep their own reading direction inside the surrounding text.
- **The customer's account email changes**: not possible today (email changes are out of scope), so emails always go to the account's current email.

## Requirements *(mandatory)*

### Functional Requirements

**Order confirmation**

- **FR-001**: When an order is placed, the system MUST send exactly one confirmation email to the account email of the customer who placed it. A repeated or second-tab "Place order" that returns the existing order MUST NOT send another.
- **FR-002**: The confirmation MUST show: the order number; the date it was placed; each item's name, quantity, unit price and line price; the subtotal; the delivery fee (or "Free delivery"); the total; the payment method (cash on delivery) with the amount to pay on delivery; the recipient's name and phone; the delivery address; the delivery date and slot with its times; and the gift message when there is one.
- **FR-003**: Every amount, date, time and slot in an email MUST be the values stored with the order and MUST be written the way the order page writes them in that language (same currency formatting, Western digits, store time zone).
- **FR-004**: No email MUST be sent when placing an order is refused for any reason.

**Status change emails**

- **FR-005**: Every saved status change MUST send exactly one email to the customer, except a staff change confirmed with "Notify the customer by email" unticked, which MUST send none. A refused or stale change MUST NOT send one.
- **FR-005a**: The staff status confirmation step MUST show a "Notify the customer by email" checkbox, ticked by default, in both languages and without JavaScript. Its state applies only to that one change. Customer cancellations have no such choice and always send their email.
- **FR-006**: Each status email MUST name the order number and the new status, and explain it in plain words:
  - Preparing: the order is being prepared, with the delivery date and slot.
  - Out for delivery: it is on its way, with the recipient's name and the slot.
  - Delivered: it was delivered to the recipient.
  - Cancelled: who cancelled it ("you" or "the store", never a staff member's name), that nothing is owed, and for a store cancellation a link to the contact page.
  - From Cancelled to any status: the order is active again, with its new status.
  - Moved back to Pending from Preparing, Out for delivery or Delivered: the order's status was updated and it is now Pending, without suggesting it had been cancelled.
- **FR-007**: Status emails MUST be scheduled in the order the changes were made, one per change, without merging. Each MUST state the new status and the time of its change, so a customer can tell which is the latest even if two emails sent seconds apart arrive in a different order.

**Language**

- **FR-008**: The system MUST record the language of the page an order is placed from, with the order. It MUST NOT change afterwards, whatever language the customer later uses on the site.
- **FR-009**: The confirmation and every status email for an order MUST use the order's recorded language. For orders without one (placed before this feature), they MUST use the customer's sign-up language, and English if that is missing.
- **FR-010**: Every email MUST be fully in one language, including the subject, the logo text when images are off, the footer, labels, status names and the plain-text version, with Arabic laid out right to left. Product, category and other catalog names MUST come from the order's copied names in that language.
- **FR-011**: Account emails MUST keep their existing language rules unchanged.

**Branded design (all emails)**

- **FR-012**: Every email the store sends (the order confirmation, the status emails, verification, password reset and "password changed") MUST use one shared branded design: the Zahra logo at the top, the site's colors and type feel, a light botanical touch, a clear main button, and a footer with the store name, a link to the home page, a link to the contact page, and one line saying why the customer received the email.
- **FR-013**: The logo MUST be built like the site's: the flower mark as an image that displays in common email apps, with the store name beneath it as real text (not part of the image). When images are blocked, the store name MUST therefore still appear in the header, and no information or link may depend on an image.
- **FR-014**: The design MUST read well at widths from 320 pixels up, without sideways scrolling, and MUST stay readable in email apps that use dark mode.
- **FR-015**: Every email MUST include a plain-text version with the same information and links.
- **FR-016**: Every link in an email MUST be absolute, point to the page in the email's language, and open the right page (the order page for order emails).
- **FR-017**: All email text MUST come from both message files (English and Arabic). Text typed by customers or staff (names, addresses, gift messages) MUST be shown as plain text, never interpreted as formatting.
- **FR-018**: Images and illustrations in emails MUST follow the content rules (no religious themes; no facial details).
- **FR-019**: Moving the account emails to the new design MUST NOT change their body wording, action links (verify, reset, forgot password), expiry times, sending rules, the 60-second resend wait, or the rule that the site never reveals whether an email address has an account.

**Reliability and privacy**

- **FR-020**: Each order email MUST be attempted exactly once, with no retry, queue or resend. An email that fails to send MUST NOT undo or block the order or status change, and MUST NOT show an error to the customer or staff member. The failure MUST be logged with ids, order number and email type only.
- **FR-021**: Placing an order or changing a status MUST NOT wait noticeably longer because of sending an email.
- **FR-022**: Order emails MUST go only to the customer's account email, never to the recipient or anyone else.
- **FR-023**: Logs about order emails MUST NOT contain email addresses, names, phones, addresses or gift messages.
- **FR-024**: Order emails are service messages about the customer's own order: they MUST contain no promotions, product suggestions or marketing content, and they have no unsubscribe option.
- **FR-025**: In the test email modes, every order email MUST be recorded the same way as the account emails, with its type, language and links, so automated tests can check it.

### Key Entities

- **Order (changed)**: gains the language of the page it was placed from (English or Arabic). Orders placed before this feature have none.
- **Email type**: the kinds of email the store sends: verification, password reset, password changed, order confirmation, and order status change (with the new status).
- **Email layout**: the one branded design every email type is rendered in: logo, content area, main button, footer, and the matching plain-text version.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every order placed produces exactly one confirmation email, delivered to the email service within one minute of placing.
- **SC-002**: Every saved status change produces exactly one email to the customer, except staff changes confirmed with "Notify the customer by email" unticked; those and refused changes produce none.
- **SC-003**: 100% of order emails are in the order's language, with every amount, date and slot matching the order page.
- **SC-004**: Placing an order and changing a status take no more than half a second longer than before this feature, even when the email service is failing.
- **SC-005**: All five email types display the logo (and the store name as text with images off), need no sideways scrolling at 320 pixels wide, and stay readable in dark mode, in both languages, in the latest versions of Gmail (web and phone app), Apple Mail (Mac and iPhone) and Outlook (web and Windows).
- **SC-006**: When the email service fails, 100% of orders and status changes are still saved and the user sees the normal success result.
- **SC-007**: All existing account email tests still pass after the redesign, with no change in wording, links or timing.

## Assumptions

- "The customer's language" means the language of the page the order was placed from. There is no language preference setting on the account, and adding one is out of scope; the sign-up language is only the fallback for older orders.
- A cancellation by the customer also gets an email, since it is a status change; it doubles as the record of the cancellation.
- Staff don't receive any emails (no "new order" alert). Staff and customers can't view or resend sent emails from the site, and no email history is kept beyond the logs.
- Failed emails are not retried or queued (clarified 2026-11-22); the order page and its timeline remain the customer's full record, and a later status change still sends its own email.
- Emails use web-safe fallback fonts where email apps can't load the site's fonts; matching the site means the logo, colors, layout and feel, not identical type in every app.
- The logo is the existing Zahra flower mark, prepared as an image suitable for email and hosted at the site's own address, with the wordmark ("ZAHRA / FLOWERS", "زهرة / للزهور") set as text beneath it in the closest available font.
- No delivery-day reminders, review requests, abandoned-cart emails, SMS, newsletters or marketing emails are included.
- The email service already used for account emails is used for order emails; no new provider is added.
