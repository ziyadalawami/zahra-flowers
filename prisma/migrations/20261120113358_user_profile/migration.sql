-- AlterEnum
ALTER TYPE "AuthThrottleKind" ADD VALUE 'PASSWORD_CHANGE_FAILURE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "saved_addresses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "label" TEXT,
    "recipient_name" TEXT NOT NULL,
    "recipient_phone" TEXT NOT NULL,
    "address_street" TEXT NOT NULL,
    "address_area" TEXT NOT NULL,
    "address_city" TEXT NOT NULL,
    "address_notes" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "saved_addresses_user_id_created_at_idx" ON "saved_addresses"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "saved_addresses" ADD CONSTRAINT "saved_addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- At most one default address per user (specs/009-user-profile research R3). "At least one when
-- any exist" is kept by src/lib/account/address-store.ts, which writes under a user-row lock.
CREATE UNIQUE INDEX "saved_addresses_one_default" ON "saved_addresses" ("user_id") WHERE "is_default";
