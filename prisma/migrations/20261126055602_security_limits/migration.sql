-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuthThrottleKind" ADD VALUE 'SIGN_UP_REQUEST';
ALTER TYPE "AuthThrottleKind" ADD VALUE 'RESET_REQUEST';
ALTER TYPE "AuthThrottleKind" ADD VALUE 'VERIFICATION_REQUEST';

-- AlterTable
ALTER TABLE "coupon_attempt_failures" ADD COLUMN     "device_key" TEXT;

-- CreateIndex
CREATE INDEX "coupon_attempt_failures_device_key_created_at_idx" ON "coupon_attempt_failures"("device_key", "created_at");
