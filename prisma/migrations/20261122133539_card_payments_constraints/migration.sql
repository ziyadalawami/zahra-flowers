-- specs/015-card-payments data-model.md: constraints and indexes added by hand. A separate
-- migration because PostgreSQL can't use the enum values added in 20261122133538_card_payments
-- (CARD, SYSTEM) inside the same transaction.

-- Backfill (research R8): delivered cash orders were paid in cash to the courier.
UPDATE "orders" o
SET "payment_status" = 'PAID',
    "paid_at" = COALESCE(
      (SELECT max(c."changed_at") FROM "order_status_changes" c
        WHERE c."order_id" = o."id" AND c."to_status" = 'DELIVERED'),
      o."updated_at")
WHERE o."status" = 'DELIVERED' AND o."payment_method" = 'CASH_ON_DELIVERY';

ALTER TABLE "orders" ADD CONSTRAINT "orders_paid_at_matches"
  CHECK (("payment_status" = 'PAID') = ("paid_at" IS NOT NULL));
ALTER TABLE "orders" ADD CONSTRAINT "orders_deadline_card_only"
  CHECK ("payment_deadline" IS NULL OR "payment_method" = 'CARD');
ALTER TABLE "orders" ADD CONSTRAINT "orders_refund_needs_payment"
  CHECK ("refund_state" = 'NONE' OR "payment_method" = 'CARD');
ALTER TABLE "orders" ADD CONSTRAINT "orders_refunded_at_matches"
  CHECK (("refund_state" = 'REFUNDED') = ("refunded_at" IS NOT NULL));

ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_amount_positive"
  CHECK ("amount_minor" > 0);

-- One open session and one success per order (research R10, FR-007).
CREATE UNIQUE INDEX "payment_attempts_one_open" ON "payment_attempts" ("order_id") WHERE "status" = 'OPEN';
CREATE UNIQUE INDEX "payment_attempts_one_success" ON "payment_attempts" ("order_id") WHERE "status" = 'SUCCEEDED';

-- The expiry sweep (research R9).
CREATE INDEX "orders_payment_due" ON "orders" ("payment_deadline")
  WHERE "status" = 'PENDING' AND "payment_method" = 'CARD' AND "payment_status" <> 'PAID';

-- SYSTEM changes have no person behind them.
ALTER TABLE "order_status_changes" ADD CONSTRAINT "order_status_changes_system_no_user"
  CHECK ("actor" <> 'SYSTEM' OR "changed_by_id" IS NULL);
