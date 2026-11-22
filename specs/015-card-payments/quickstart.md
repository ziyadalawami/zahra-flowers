# Quickstart: Online Card Payments (Test Mode)

**Feature**: [spec.md](./spec.md) | **Contracts**: [contracts/](./contracts/)

## Setup

```bash
docker compose up -d db
npm install                 # adds the pinned `stripe` package
npm run db:migrate          # card_payments migration
```

Add to `.env.local` (see `.env.example`):

- **Offline (fake gateway):** `PAYMENT_PROVIDER=fake` and `PAYMENT_WEBHOOK_SECRET=<32+ chars>`.
- **Stripe test mode:**
  - set `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY=sk_test_…` and
    `STRIPE_WEBHOOK_SECRET=whsec_…`;
  - run `stripe listen --forward-to localhost:3000/api/payments/webhook`, which prints the
    `whsec_` value;
  - test cards: `4242 4242 4242 4242` succeeds, `4000 0000 0000 0002` is declined,
    `4000 0025 0000 3155` asks for 3-D Secure, and `4000 0000 0000 9995` fails with
    insufficient funds.

Then run `npm run dev`. In deployment, the expiry cron runs once a day (Vercel Hobby fails the deployment for more frequent crons); page visits do most of the expiring (research R9). Automated checks are `npm run test` (payment rules and signal mapping) and
`npx playwright test tests/e2e/card-payments.spec.ts` (fake gateway).

## Scenarios

| # | Steps | Expected |
|---|---|---|
| 1 | Review page: card is offered, cash is default; switch the radios with and without JavaScript | The text and button follow the choice; the test-mode notice is shown; the cash box appears only for cash. |
| 2 | Choose card, place the order, pay with the success card | Provider page for exactly the total; back on the order page it says "Paid", nothing due on delivery; one confirmation email saying paid; under 2 minutes (SC-001). |
| 3 | As 2, but close the provider tab after paying (Stripe: webhook only) | Within 1 minute the order is Paid and the email arrives (SC-002). |
| 4 | Use the declined card, return | "Payment failed" with the reason; "Try paying again" with the success card makes it Paid; one success in the admin attempts (SC-004). |
| 5 | Press "Cancel" / back on the provider page | "Payment not completed", order still Pending and Unpaid, retry works. |
| 6 | On an unpaid card order choose "Pay cash on delivery instead" and confirm | Cash wording everywhere; the cash confirmation email is sent; no payment can start any more. |
| 7 | Leave a card order unpaid; set its `payment_deadline` into the past in psql; call `curl -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/payments/expire` | Order Cancelled by SYSTEM, stock and slot released, store-cancellation email; the order page explains why (SC-005). |
| 8 | Replay a webhook (`stripe events resend evt_…`, or send the fake event twice) and post a body with a wrong signature | Replay: no change, no second email. Wrong signature: `400` (SC-003). |
| 9 | Pay a card order, then cancel it as the customer | Cancel confirmation and email mention the refund; admin shows "refund needed"; "Mark as refunded" records the time. |
| 10 | Admin order list: filter by Paid, Unpaid and Failed; open a card order | Method and status on every row (SC-007); payment panel with reference and attempts; status form warns on an unpaid card order. |
| 11 | Cash order: mark Delivered, then move back to Out for delivery | Payment Paid, then Unpaid. |
| 11a | Restore the order expired in scenario 7 as staff | The confirm step warns it becomes cash on delivery; afterwards it is a Pending cash order, Unpaid, with no deadline, and running the expiry route again leaves it alone (FR-017a). |
| 12 | Repeat 1–4 in `/ar` | All store pages and emails in Arabic RTL; the provider page in Arabic if Stripe supports it, otherwise in the browser language (R15). |
| 13 | Start the server with `STRIPE_SECRET_KEY=sk_live_x` | The server refuses to start (FR-008, SC-008). |
