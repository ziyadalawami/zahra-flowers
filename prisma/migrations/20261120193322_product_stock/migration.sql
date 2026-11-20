-- specs/011-product-inventory data-model.md §1, research R1, R2, R7.

-- Every product that exists before this feature starts with 20 units (clarification Q2). The
-- default then becomes 0, so a write that forgets the field creates an unsellable product.
ALTER TABLE "products" ADD COLUMN "stock" INTEGER NOT NULL DEFAULT 20;
ALTER TABLE "products" ALTER COLUMN "stock" SET DEFAULT 0;

-- Added by hand: stock never goes below 0 or above 9999 (FR-001, FR-015).
ALTER TABLE "products" ADD CONSTRAINT "products_stock_range" CHECK ("stock" >= 0 AND "stock" <= 9999);

-- Whether an order's units are currently out of stock (research R7).
ALTER TABLE "orders" ADD COLUMN "stock_held" BOOLEAN NOT NULL DEFAULT true;
UPDATE "orders" SET "stock_held" = ("status" <> 'CANCELLED');
