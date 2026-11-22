-- Order email notifications (specs/014-order-emails data-model "Order (changed)").

-- The language of the page an order was placed from (research R2). Nullable: orders placed before
-- this feature have none, and their emails fall back to the account's sign-up language.
ALTER TABLE "orders" ADD COLUMN "locale" TEXT;

-- Added by hand: only the two site languages.
ALTER TABLE "orders" ADD CONSTRAINT "orders_locale_valid" CHECK ("locale" IS NULL OR "locale" IN ('en', 'ar'));
