-- CreateEnum
CREATE TYPE "review_status" AS ENUM ('PENDING', 'PUBLISHED', 'REJECTED');

-- CreateEnum
CREATE TYPE "review_photo_state" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "review_reject_reason" AS ENUM ('CONTENT_RULES', 'NOT_ABOUT_PRODUCT', 'OFFENSIVE_LANGUAGE', 'PERSONAL_INFORMATION', 'SPAM');

-- CreateEnum
CREATE TYPE "review_moderation_action" AS ENUM ('PUBLISHED', 'REJECTED', 'TAKEN_DOWN', 'PHOTO_APPROVED', 'PHOTO_REJECTED');

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "rating_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rating_sum" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "reviews" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "status" "review_status" NOT NULL DEFAULT 'PENDING',
    "reject_reason" "review_reject_reason",
    "submitted_at" TIMESTAMP(3) NOT NULL,
    "published_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_photos" (
    "id" TEXT NOT NULL,
    "review_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "state" "review_photo_state" NOT NULL DEFAULT 'PENDING',
    "bytes" BYTEA NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "thumb_bytes" BYTEA NOT NULL,
    "thumb_width" INTEGER NOT NULL,
    "thumb_height" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_moderation_events" (
    "id" TEXT NOT NULL,
    "review_id" TEXT NOT NULL,
    "action" "review_moderation_action" NOT NULL,
    "reason" "review_reject_reason",
    "photo_id" TEXT,
    "admin_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_moderation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_submissions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reviews_product_id_status_published_at_idx" ON "reviews"("product_id", "status", "published_at" DESC);

-- CreateIndex
CREATE INDEX "reviews_status_submitted_at_idx" ON "reviews"("status", "submitted_at");

-- CreateIndex
CREATE INDEX "reviews_user_id_submitted_at_idx" ON "reviews"("user_id", "submitted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "reviews_user_id_product_id_key" ON "reviews"("user_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_photos_review_id_position_key" ON "review_photos"("review_id", "position");

-- CreateIndex
CREATE INDEX "review_moderation_events_review_id_created_at_idx" ON "review_moderation_events"("review_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "review_submissions_user_id_created_at_idx" ON "review_submissions"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_photos" ADD CONSTRAINT "review_photos_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_moderation_events" ADD CONSTRAINT "review_moderation_events_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_moderation_events" ADD CONSTRAINT "review_moderation_events_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_submissions" ADD CONSTRAINT "review_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written CHECK constraints (specs/017-product-reviews data-model.md).
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_range"
  CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_body_length"
  CHECK (char_length("body") BETWEEN 10 AND 2000);
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reason_matches"
  CHECK (("status" = 'REJECTED') = ("reject_reason" IS NOT NULL));
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_published_at_matches"
  CHECK (("status" = 'PUBLISHED') = ("published_at" IS NOT NULL));
ALTER TABLE "review_photos" ADD CONSTRAINT "review_photos_position_range"
  CHECK ("position" BETWEEN 1 AND 4);
ALTER TABLE "review_photos" ADD CONSTRAINT "review_photos_byte_size_positive"
  CHECK ("byte_size" > 0);
ALTER TABLE "review_moderation_events" ADD CONSTRAINT "review_moderation_events_reason"
  CHECK (("action" IN ('REJECTED', 'TAKEN_DOWN')) = ("reason" IS NOT NULL));
ALTER TABLE "products" ADD CONSTRAINT "products_rating_valid"
  CHECK ("rating_count" >= 0 AND "rating_sum" BETWEEN "rating_count" AND 5 * "rating_count");
