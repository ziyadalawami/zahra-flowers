-- CreateEnum
CREATE TYPE "ProductColor" AS ENUM ('WHITE', 'PINK', 'RED', 'ORANGE', 'YELLOW', 'PURPLE', 'BLUE', 'GREEN');

-- AlterTable
-- Existing rows get a placeholder color so the CHECK below holds; the default is dropped at the
-- end of this migration and `npm run db:seed` writes the real colors (005 data-model.md).
ALTER TABLE "products" ADD COLUMN     "colors" "ProductColor"[] DEFAULT ARRAY['GREEN']::"ProductColor"[],
ADD COLUMN     "featured" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "occasions" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name_en" TEXT NOT NULL,
    "name_ar" TEXT NOT NULL,
    "description_en" TEXT NOT NULL,
    "description_ar" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "occasions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_occasions" (
    "product_id" TEXT NOT NULL,
    "occasion_id" TEXT NOT NULL,

    CONSTRAINT "product_occasions_pkey" PRIMARY KEY ("product_id","occasion_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "occasions_slug_key" ON "occasions"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "occasions_position_key" ON "occasions"("position");

-- CreateIndex
CREATE INDEX "product_occasions_occasion_id_idx" ON "product_occasions"("occasion_id");

-- CreateIndex
CREATE INDEX "products_featured_position_idx" ON "products"("featured", "position");

-- AddForeignKey
ALTER TABLE "product_occasions" ADD CONSTRAINT "product_occasions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_occasions" ADD CONSTRAINT "product_occasions_occasion_id_fkey" FOREIGN KEY ("occasion_id") REFERENCES "occasions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Added by hand (005 data-model.md): Prisma's schema language cannot express CHECK constraints.
-- Prisma creates list columns without NOT NULL, so the check also rejects a missing value.
ALTER TABLE "products" ADD CONSTRAINT "products_colors_not_empty" CHECK ("colors" IS NOT NULL AND cardinality("colors") >= 1);
ALTER TABLE "products" ALTER COLUMN "colors" DROP DEFAULT;
