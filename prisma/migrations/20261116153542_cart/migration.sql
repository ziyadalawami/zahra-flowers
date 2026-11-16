-- CreateEnum
CREATE TYPE "cart_notice" AS ENUM ('MERGE_QUANTITY_CAPPED', 'MERGE_LINES_DROPPED');

-- CreateTable
CREATE TABLE "carts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "guest_token_hash" TEXT,
    "pending_notices" "cart_notice"[] DEFAULT ARRAY[]::"cart_notice"[],
    "device_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" TEXT NOT NULL,
    "cart_id" TEXT NOT NULL,
    "product_id" TEXT,
    "quantity" INTEGER NOT NULL,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "carts_user_id_key" ON "carts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "carts_guest_token_hash_key" ON "carts"("guest_token_hash");

-- CreateIndex
CREATE INDEX "carts_guest_token_hash_updated_at_idx" ON "carts"("guest_token_hash", "updated_at");

-- CreateIndex
CREATE INDEX "carts_device_key_created_at_idx" ON "carts"("device_key", "created_at");

-- CreateIndex
CREATE INDEX "cart_items_cart_id_added_at_idx" ON "cart_items"("cart_id", "added_at");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_cart_id_product_id_key" ON "cart_items"("cart_id", "product_id");

-- AddForeignKey
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Added by hand (006 data-model.md): Prisma's schema language cannot express CHECK constraints.
-- Exactly one owner per cart: a user or a guest token, never both or neither.
ALTER TABLE "carts" ADD CONSTRAINT "carts_one_owner" CHECK (("user_id" IS NULL) <> ("guest_token_hash" IS NULL));
-- Prisma creates list columns without NOT NULL.
ALTER TABLE "carts" ADD CONSTRAINT "carts_pending_notices_not_null" CHECK ("pending_notices" IS NOT NULL);
-- Quantity 1–10 (FR-015). Kept in step with MAX_QUANTITY_PER_PRODUCT in src/lib/cart/cart-rules.ts.
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_quantity_range" CHECK ("quantity" BETWEEN 1 AND 10);
