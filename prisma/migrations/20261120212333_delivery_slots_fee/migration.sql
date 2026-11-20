-- Delivery time slots and delivery fee (specs/012-delivery-slots-fee data-model.md §1).

-- CreateEnum
CREATE TYPE "DeliverySlotKey" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');

-- AlterTable
ALTER TABLE "checkout_drafts" ADD COLUMN     "delivery_slot" "DeliverySlotKey";

-- AlterTable: subtotal_minor is added nullable, backfilled from total_minor (older orders have no
-- fee, FR-015), then made required.
ALTER TABLE "orders" ADD COLUMN     "delivery_fee_minor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "delivery_slot" "DeliverySlotKey",
ADD COLUMN     "slot_end_minute" INTEGER,
ADD COLUMN     "slot_start_minute" INTEGER,
ADD COLUMN     "subtotal_minor" INTEGER;

UPDATE "orders" SET "subtotal_minor" = "total_minor";

ALTER TABLE "orders" ALTER COLUMN "subtotal_minor" SET NOT NULL;

-- CreateTable
CREATE TABLE "delivery_slots" (
    "key" "DeliverySlotKey" NOT NULL,
    "position" INTEGER NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_slots_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "delivery_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "fee_minor" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "orders_delivery_date_delivery_slot_status_idx" ON "orders"("delivery_date", "delivery_slot", "status");

-- Starting rows (FR-002, FR-011, research R1). Inserted here, not by the seed, so a deploy works
-- without running it.
INSERT INTO "delivery_slots" ("key", "position", "start_minute", "end_minute", "capacity", "enabled", "updated_at") VALUES
  ('MORNING', 1, 540, 720, 10, true, now()),
  ('AFTERNOON', 2, 720, 960, 10, true, now()),
  ('EVENING', 3, 960, 1200, 10, true, now());

INSERT INTO "delivery_settings" ("id", "fee_minor", "version", "updated_at") VALUES (1, 0, 1, now());

-- CHECKs (added by hand; Prisma doesn't model them).
ALTER TABLE "delivery_slots" ADD CONSTRAINT "delivery_slots_time_range"
  CHECK ("start_minute" >= 0 AND "end_minute" <= 1410 AND "start_minute" < "end_minute"
    AND "start_minute" % 30 = 0 AND "end_minute" % 30 = 0);
ALTER TABLE "delivery_slots" ADD CONSTRAINT "delivery_slots_capacity_range"
  CHECK ("capacity" BETWEEN 0 AND 999);
ALTER TABLE "delivery_settings" ADD CONSTRAINT "delivery_settings_single_row" CHECK ("id" = 1);
ALTER TABLE "delivery_settings" ADD CONSTRAINT "delivery_settings_fee_range" CHECK ("fee_minor" >= 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_fee_nonnegative" CHECK ("delivery_fee_minor" >= 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_parts"
  CHECK ("total_minor" = "subtotal_minor" + "delivery_fee_minor");
ALTER TABLE "orders" ADD CONSTRAINT "orders_slot_complete"
  CHECK (("delivery_slot" IS NULL AND "slot_start_minute" IS NULL AND "slot_end_minute" IS NULL)
    OR ("delivery_slot" IS NOT NULL AND "slot_start_minute" IS NOT NULL AND "slot_end_minute" IS NOT NULL));
