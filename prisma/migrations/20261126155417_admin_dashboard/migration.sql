-- CreateIndex
CREATE INDEX "orders_placed_on_store_date_status_idx" ON "orders"("placed_on_store_date", "status");

-- CreateIndex
CREATE INDEX "users_created_at_idx" ON "users"("created_at");

-- Sales on the admin dashboard: paid, non-cancelled orders by the moment they were paid
-- (specs/022-admin-dashboard research R1, R4; data-model.md "New indexes"). Prisma can't express
-- a partial index, so it is written by hand, like orders_payment_due.
CREATE INDEX "orders_sales_paid_at_idx" ON "orders" ("paid_at")
  WHERE "payment_status" = 'PAID' AND "status" <> 'CANCELLED';
