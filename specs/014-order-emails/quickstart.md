# Quickstart: Order Email Notifications

**Feature**: [spec.md](./spec.md) | **Contracts**: [emails](./contracts/emails.md), [status notify](./contracts/admin-status-notify.md)

## Setup

```bash
docker compose up -d db
npm run db:migrate            # adds orders.locale
npm run db:seed
npm run email:logo            # only if the logo changed: rewrites public/email/logo-mark.png
```

In `.env.local`, use `EMAIL_TRANSPORT=file` to read emails from `.outbox/`, or `log` to see them in the server console. Start the app with `npm run dev`.

You need a verified customer account and an admin (`npm run admin:grant -- <email>`).

## Automated checks

```bash
npm run typecheck && npm run lint && npm run test
npx vitest run tests/unit/email-layout.test.ts tests/unit/order-email-templates.test.ts
npx playwright test tests/e2e/order-emails.spec.ts
npm run test:e2e              # full run: the auth email specs must still pass (SC-007)
```

## Manual scenarios

| # | Do | Expect |
|---|----|--------|
| 1 | As the customer on `/en`, place an order with a gift message and a fee of 0 | One `orderConfirmation` file in `.outbox/`, English, subject with the order number; items, "Free delivery", total, slot and gift message match `/en/orders/{n}`; the button opens that page (US1, FR-002, FR-003) |
| 2 | Place an order from `/ar` | Arabic confirmation, right to left, Western-digit prices and order number in the right place (US1-2, FR-010) |
| 3 | Press "Place order" twice quickly | One order, one confirmation (FR-001) |
| 4 | Make an order fail (sell out a product in the admin panel first) | No email (FR-004) |
| 5 | As admin, change the Arabic order to Preparing, box ticked | Notice "The customer was emailed"; one Arabic `orderStatus` email "being prepared" with date and slot (US2-1, FR-009) |
| 6 | Switch the site to English, then change the same order to Out for delivery | The email is still Arabic (clarification Q3) |
| 7 | Change it to Delivered with the box unticked | Notice "No email was sent"; no new email; log line `order email skipped` (FR-005a) |
| 8 | As the customer, cancel a Pending order | One "You cancelled" email saying nothing is owed (US2-4) |
| 9 | As admin, cancel an order, then restore it; then move another order from Preparing back to Pending | "cancelled by the store" email with a contact link and no staff name; then "active again" with the new status (US2-5, US2-6); the Preparing → Pending email says the status was updated, with no mention of a cancellation (FR-006) |
| 10 | Sign up and reset a password in both languages | Same wording, links and timing as before, in the new design (US4) |
| 11 | With the log or file transport, sign up as `x@send-fail.test`, mark it verified in psql (`UPDATE users SET email_verified = true WHERE email = 'x@send-fail.test';`), then place an order and change its status | Both succeed normally; logs show `order email failed` with ids only (FR-020, SC-006) |
| 12 | With the log transport and the browser network panel, time "Place order" and a staff status change for a normal account and for an `@send-fail.test` account, and compare with `main` | Both responses are no more than 0.5 s slower than on `main`, and the failing email doesn't slow them (SC-004) |

## Email app check (SC-005)

Send each of the five types in both languages to real inboxes (`EMAIL_TRANSPORT=resend` with a test sender), or paste the HTML from `.outbox/` into a preview service, and check in Gmail (web, Android/iOS app), Apple Mail (Mac, iPhone) and Outlook (web, Windows):

- The logo (flower mark over "ZAHRA / FLOWERS", or "زهرة / للزهور") shows at the top; with images blocked, the name still shows as text in the header.
- No sideways scrolling at 320 px; the button is easy to tap.
- Dark mode: all text readable, the logo still visible on its band.
- Arabic: everything right to left, no letter-spacing, order number and prices not jumbled.
- Long names, addresses and gift messages wrap.

The logo URL uses `BETTER_AUTH_URL`, so images only load in real inboxes when that origin is publicly reachable (a preview deployment, or a tunnel to localhost).
