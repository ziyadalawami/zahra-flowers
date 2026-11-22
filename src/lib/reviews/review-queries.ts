import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { paginate } from "@/lib/catalog/pagination";
import { prisma } from "@/lib/db";
import { REVIEW_PHOTO_SELECT, REVIEW_SELECT, toReviewView, type ReviewView } from "./localize-review";
import { REVIEWS_PER_PAGE } from "./review-rules";

/**
 * Public review reads (specs/017-product-reviews FR-021, FR-023, research R4). Only PUBLISHED
 * reviews and APPROVED photos, newest publication first. Views are plain JSON (dates as ISO
 * strings), so they can sit in `unstable_cache`; the `catalog` tag is expired by every
 * moderation that changes public content.
 */

const PUBLIC_REVIEW_SELECT = {
  ...REVIEW_SELECT,
  photos: { where: { state: "APPROVED" }, orderBy: { position: "asc" }, select: REVIEW_PHOTO_SELECT },
} as const;

const ORDER = [{ publishedAt: "desc" }, { id: "asc" }] as const;

async function loadPublishedReviews(productId: string, take: number): Promise<{ reviews: ReviewView[]; total: number }> {
  const where = { productId, status: "PUBLISHED" } as const;
  const [rows, total] = await Promise.all([
    prisma.review.findMany({ where, orderBy: [...ORDER], take, select: PUBLIC_REVIEW_SELECT }),
    prisma.review.count({ where }),
  ]);
  return { reviews: rows.map(toReviewView), total };
}

/** The first reviews shown on the product page (prerendered with it). */
export const getPublishedReviews = cache(
  (productId: string, take: number = REVIEWS_PER_PAGE): Promise<{ reviews: ReviewView[]; total: number }> =>
    loadPublishedReviews(productId, take),
);

async function loadReviewPage(productId: string, requested: number) {
  const where = { productId, status: "PUBLISHED" } as const;
  const total = await prisma.review.count({ where });
  const window = paginate(total, requested, REVIEWS_PER_PAGE);
  const rows =
    total === 0 || window.outOfRange
      ? []
      : await prisma.review.findMany({
          where,
          orderBy: [...ORDER],
          skip: window.start,
          take: REVIEWS_PER_PAGE,
          select: PUBLIC_REVIEW_SELECT,
        });
  return { reviews: rows.map(toReviewView), window };
}

/** One page of the "all reviews" page (FR-023). */
export const getReviewPage = unstable_cache(loadReviewPage, ["review-page"], { revalidate: 300, tags: ["catalog"] });
