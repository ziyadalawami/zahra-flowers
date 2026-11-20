-- AlterTable
ALTER TABLE "product_images" ADD COLUMN     "is_hover" BOOLEAN NOT NULL DEFAULT false;

-- Existing products keep their card: the second photo is the hover photo
-- (specs/010-product-extras FR-027, research R1).
UPDATE "product_images" SET "is_hover" = true WHERE "position" = 2;

-- The main photo (position 1) is never the hover photo.
ALTER TABLE "product_images"
  ADD CONSTRAINT "product_images_hover_not_main" CHECK (NOT ("is_hover" AND "position" = 1));

-- At most one hover photo per product. "Exactly one" is kept by arrangePhotos
-- (src/lib/admin/photo-roles.ts), the only admin write path, and by the seed.
CREATE UNIQUE INDEX "product_images_one_hover" ON "product_images" ("product_id") WHERE "is_hover";
