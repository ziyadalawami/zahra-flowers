-- CreateEnum
CREATE TYPE "coupon_kind" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');

-- AlterTable
ALTER TABLE "checkout_drafts" ADD COLUMN     "coupon_id" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "coupon_amount_minor" INTEGER,
ADD COLUMN     "coupon_code" TEXT,
ADD COLUMN     "coupon_id" TEXT,
ADD COLUMN     "coupon_kind" "coupon_kind",
ADD COLUMN     "coupon_max_discount_minor" INTEGER,
ADD COLUMN     "coupon_percent" INTEGER,
ADD COLUMN     "discount_minor" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "coupons" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "coupon_kind" NOT NULL,
    "percent" INTEGER,
    "amount_minor" INTEGER,
    "max_discount_minor" INTEGER,
    "min_order_minor" INTEGER,
    "expires_on" DATE NOT NULL,
    "usage_limit" INTEGER NOT NULL,
    "per_customer_limit" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon_attempt_failures" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupon_attempt_failures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "coupons_created_at_idx" ON "coupons"("created_at" DESC);

-- CreateIndex
CREATE INDEX "coupon_attempt_failures_user_id_created_at_idx" ON "coupon_attempt_failures"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "checkout_drafts_coupon_id_idx" ON "checkout_drafts"("coupon_id");

-- CreateIndex
CREATE INDEX "orders_coupon_id_status_idx" ON "orders"("coupon_id", "status");

-- CreateIndex
CREATE INDEX "orders_coupon_code_placed_at_idx" ON "orders"("coupon_code", "placed_at" DESC);

-- AddForeignKey
ALTER TABLE "checkout_drafts" ADD CONSTRAINT "checkout_drafts_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_attempt_failures" ADD CONSTRAINT "coupon_attempt_failures_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Added by hand (specs/018-discount-coupons data-model.md).
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_code_format" CHECK ("code" ~ '^[A-Z0-9-]{3,32}$');
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_kind_value" CHECK (
  ("kind" = 'PERCENTAGE' AND "percent" BETWEEN 1 AND 100 AND "amount_minor" IS NULL)
  OR ("kind" = 'FIXED_AMOUNT' AND "amount_minor" > 0 AND "percent" IS NULL AND "max_discount_minor" IS NULL));
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_max_discount_positive"
  CHECK ("max_discount_minor" IS NULL OR "max_discount_minor" > 0);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_min_order_positive"
  CHECK ("min_order_minor" IS NULL OR "min_order_minor" > 0);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_limits"
  CHECK ("usage_limit" BETWEEN 1 AND 1000000 AND "per_customer_limit" BETWEEN 1 AND "usage_limit");

-- A 100% coupon with free delivery leaves nothing to pay (clarification Q4, research R4).
ALTER TABLE "orders" DROP CONSTRAINT "orders_total_positive";
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_nonnegative" CHECK ("total_minor" >= 0);
ALTER TABLE "orders" DROP CONSTRAINT "orders_total_parts";
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_parts"
  CHECK ("total_minor" = "subtotal_minor" - "discount_minor" + "delivery_fee_minor");
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_range"
  CHECK ("discount_minor" BETWEEN 0 AND "subtotal_minor");
ALTER TABLE "orders" ADD CONSTRAINT "orders_coupon_complete" CHECK (
  ("coupon_id" IS NULL AND "coupon_code" IS NULL AND "coupon_kind" IS NULL AND "discount_minor" = 0)
  OR ("coupon_id" IS NOT NULL AND "coupon_code" IS NOT NULL AND "coupon_kind" IS NOT NULL));
