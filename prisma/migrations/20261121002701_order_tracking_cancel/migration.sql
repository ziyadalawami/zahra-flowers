-- Order status tracking and cancellation (specs/013-order-tracking-cancel data-model §1).

-- Two new statuses, placed before DELIVERED so the enum's sort order is the progress order (R1).
-- They are not used in this migration, so adding them inside its transaction is safe.
ALTER TYPE "order_status" ADD VALUE 'PREPARING' BEFORE 'DELIVERED';
ALTER TYPE "order_status" ADD VALUE 'OUT_FOR_DELIVERY' BEFORE 'DELIVERED';

-- Who made each status change (R2).
CREATE TYPE "status_change_actor" AS ENUM ('STAFF', 'CUSTOMER');

-- Every existing change was made by an admin through the panel (008), so they are backfilled as
-- STAFF; the default is then dropped so every new row states its actor.
ALTER TABLE "order_status_changes" ADD COLUMN "actor" "status_change_actor" NOT NULL DEFAULT 'STAFF';
ALTER TABLE "order_status_changes" ALTER COLUMN "actor" DROP DEFAULT;
