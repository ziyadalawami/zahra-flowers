import "server-only";
import { isUniqueConstraintError } from "@/lib/auth/error-mapping";
import type { BilingualReviewProduct } from "@/lib/catalog/localize";
import { prisma } from "@/lib/db";
import type { ReviewErrorKey } from "./action-state";
import { REVIEW_PHOTO_SELECT, REVIEW_PRODUCT_SELECT, REVIEW_SELECT, type ReviewRow } from "./localize-review";
import type { ProcessedReviewPhoto } from "./review-photo-processing";
import {
  canReview,
  decideReviewSubmission,
  REVIEW_SUBMISSION_RETENTION_MS,
  REVIEW_SUBMISSION_WINDOW_MS,
  type ReviewEligibility,
} from "./review-rules";
import { afterCustomerEdit, type RejectReasonValue, type ReviewStatusValue } from "./review-status";

/**
 * Customer-side review storage (specs/017-product-reviews research R1, R2, R7, R11, R14). Every
 * query is scoped by the session user, so another customer's review behaves like an unknown one.
 * Writes run in one transaction that locks the user row first (the hourly limit and "one review
 * per product"), then the product row (the rating recompute). Lock order: user → product.
 */

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type Db = Tx | typeof prisma;

export async function lockUser(tx: Tx, userId: string): Promise<void> {
  // Parameterized raw SQL (constitution VI): Prisma has no SELECT … FOR UPDATE.
  await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
}

export async function lockProduct(tx: Tx, productId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "products" WHERE "id" = ${productId} FOR UPDATE`;
}

/** FR-001: an order of this customer, with status Delivered, that contains the product. */
export async function hasDeliveredOrderWith(db: Db, userId: string, productId: string): Promise<boolean> {
  const line = await db.orderItem.findFirst({
    where: { productId, order: { userId, status: "DELIVERED" } },
    select: { id: true },
  });
  return line !== null;
}

/**
 * Recounts the product's published reviews into `rating_count` / `rating_sum` (research R2).
 * Called inside every transaction that changes what is published, after locking the product row.
 * It never touches `version` or `updated_at`, so an admin editing the product isn't refused.
 */
export async function recomputeProductRating(tx: Tx, productId: string): Promise<void> {
  await tx.$executeRaw`
    UPDATE "products" SET
      "rating_count" = (SELECT count(*)::int FROM "reviews" WHERE "product_id" = ${productId} AND "status" = 'PUBLISHED'),
      "rating_sum" = (SELECT coalesce(sum("rating"), 0)::int FROM "reviews" WHERE "product_id" = ${productId} AND "status" = 'PUBLISHED')
    WHERE "id" = ${productId}`;
}

type ReviewWithPhotos = Omit<ReviewRow, "photos"> & { photos: ReviewRow["photos"] };

const OWN_REVIEW_INCLUDE = { ...REVIEW_SELECT, photos: { select: REVIEW_PHOTO_SELECT, orderBy: { position: "asc" } } } as const;

// ---------------------------------------------------------------------------------------------
// Media route (research R6)

export type PhotoViewer = { userId: string; isAdmin: boolean } | null;

/**
 * The bytes of a review photo for this viewer, or null (contracts/routes.md "Media route"):
 * public when the photo is approved on a published review, otherwise only for the author and
 * staff, and null for everyone else, exactly like an unknown id (FR-028).
 */
export async function readReviewPhotoForViewer(
  { id, thumb }: { id: string; thumb: boolean },
  viewer: PhotoViewer,
): Promise<{ bytes: Uint8Array; cache: "public" | "private" } | null> {
  const photo = await prisma.reviewPhoto.findUnique({
    where: { id },
    select: {
      state: true,
      bytes: !thumb,
      thumbBytes: thumb,
      review: { select: { status: true, userId: true } },
    },
  });
  if (!photo) return null;
  const bytes = thumb ? photo.thumbBytes : photo.bytes;
  if (!bytes) return null;
  if (photo.state === "APPROVED" && photo.review.status === "PUBLISHED") return { bytes, cache: "public" };
  if (viewer && (viewer.isAdmin || viewer.userId === photo.review.userId)) return { bytes, cache: "private" };
  return null;
}

// ---------------------------------------------------------------------------------------------
// Reads for the customer pages

export async function productIdForSlug(slug: string): Promise<string | null> {
  const product = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
  return product?.id ?? null;
}

export type ReviewContext = {
  product: BilingualReviewProduct;
  state: ReviewEligibility;
  review: ReviewWithPhotos | null;
};

/** The write/edit page's data (research R7), or null for an unknown product. */
export async function readReviewContext(userId: string, productSlug: string): Promise<ReviewContext | null> {
  const product = await prisma.product.findUnique({ where: { slug: productSlug }, select: REVIEW_PRODUCT_SELECT });
  if (!product) return null;
  const [review, delivered] = await Promise.all([
    prisma.review.findUnique({
      where: { userId_productId: { userId, productId: product.id } },
      select: OWN_REVIEW_INCLUDE,
    }),
    hasDeliveredOrderWith(prisma, userId, product.id),
  ]);
  return { product, state: canReview({ hasDeliveredOrder: delivered, hasReview: review !== null }), review };
}

export type ReviewStatusAnswer =
  | { state: "eligible" | "ineligible" }
  | { state: "reviewed"; review: { status: ReviewStatusValue; rating: number; reason: RejectReasonValue | null } };

/** The status API's answer for a logged-in viewer (contracts/routes.md "API"); null for an unknown slug. */
export async function reviewStatusFor(userId: string, productSlug: string): Promise<ReviewStatusAnswer | null> {
  const product = await prisma.product.findUnique({ where: { slug: productSlug }, select: { id: true } });
  if (!product) return null;
  const review = await prisma.review.findUnique({
    where: { userId_productId: { userId, productId: product.id } },
    select: { status: true, rating: true, rejectReason: true },
  });
  if (review) {
    return { state: "reviewed", review: { status: review.status, rating: review.rating, reason: review.rejectReason } };
  }
  return { state: (await hasDeliveredOrderWith(prisma, userId, product.id)) ? "eligible" : "ineligible" };
}

export type MyReviewRow = ReviewWithPhotos & { product: BilingualReviewProduct };

/** "My reviews", newest submitted first (FR-025). */
export async function readMyReviews(userId: string): Promise<MyReviewRow[]> {
  return prisma.review.findMany({
    where: { userId },
    orderBy: [{ submittedAt: "desc" }, { id: "asc" }],
    select: { ...OWN_REVIEW_INCLUDE, product: { select: REVIEW_PRODUCT_SELECT } },
  });
}

/** Existing products from the customer's Delivered orders that have no review yet (FR-025). */
export async function readReadyToReview(userId: string): Promise<BilingualReviewProduct[]> {
  const lines = await prisma.orderItem.findMany({
    where: {
      order: { userId, status: "DELIVERED" },
      product: { is: { reviews: { none: { userId } } } },
    },
    orderBy: [{ order: { placedAt: "desc" } }, { position: "asc" }],
    select: { product: { select: REVIEW_PRODUCT_SELECT } },
  });
  const seen = new Set<string>();
  const products: BilingualReviewProduct[] = [];
  for (const { product } of lines) {
    if (product && !seen.has(product.id)) {
      seen.add(product.id);
      products.push(product);
    }
  }
  return products;
}

/** The customer's review status per product, for the order page's review links (research R14). */
export async function readOwnReviewStatuses(userId: string, productIds: readonly string[]): Promise<Map<string, ReviewStatusValue>> {
  if (productIds.length === 0) return new Map();
  const rows = await prisma.review.findMany({
    where: { userId, productId: { in: [...productIds] } },
    select: { productId: true, status: true },
  });
  return new Map(rows.map((row) => [row.productId, row.status]));
}

// ---------------------------------------------------------------------------------------------
// Writes

export type NewReviewPhoto = Extract<ProcessedReviewPhoto, { ok: true }>;

export type SaveReviewInput = {
  userId: string;
  productId: string;
  rating: number;
  body: string;
  /** The review's `submittedAt` when the edit form was opened (ISO); null for a new review. */
  expectedSubmittedAt: string | null;
  keepPhotoIds: readonly string[];
  newPhotos: readonly NewReviewPhoto[];
};

export type SaveReviewResult =
  | { ok: true; reviewId: string; wasPublished: boolean }
  | { ok: false; error: Extract<ReviewErrorKey, "notEligible" | "tooManySubmissions" | "reviewChanged" | "tooManyPhotos"> };

class SaveRefused extends Error {
  constructor(readonly error: Extract<SaveReviewResult, { ok: false }>["error"]) {
    super(error);
  }
}

/**
 * Creates or edits the customer's review of a product (research R7, R11). An edit always wins
 * over staff decisions (spec edge cases): it is refused only when the customer changed the
 * review in another tab since opening the form (`submittedAt` moved).
 */
export async function saveReview(input: SaveReviewInput): Promise<SaveReviewResult> {
  const now = new Date();
  try {
    return await prisma.$transaction(async (tx) => {
      await lockUser(tx, input.userId);

      await tx.reviewSubmission.deleteMany({
        where: { userId: input.userId, createdAt: { lt: new Date(now.getTime() - REVIEW_SUBMISSION_RETENTION_MS) } },
      });
      const recent = await tx.reviewSubmission.count({
        where: { userId: input.userId, createdAt: { gte: new Date(now.getTime() - REVIEW_SUBMISSION_WINDOW_MS) } },
      });
      const decision = decideReviewSubmission(recent);
      if (!decision.ok) throw new SaveRefused(decision.error);

      if (!(await hasDeliveredOrderWith(tx, input.userId, input.productId))) throw new SaveRefused("notEligible");

      // Lock the product before reading the review: moderation locks it first too, so the status
      // read below can't change before this transaction commits.
      await lockProduct(tx, input.productId);
      const existing = await tx.review.findUnique({
        where: { userId_productId: { userId: input.userId, productId: input.productId } },
        select: { id: true, status: true, submittedAt: true, photos: { select: { id: true, position: true } } },
      });
      if (existing) {
        if (input.expectedSubmittedAt === null || existing.submittedAt.toISOString() !== input.expectedSubmittedAt) {
          throw new SaveRefused("reviewChanged");
        }
      } else if (input.expectedSubmittedAt !== null) {
        // The review was deleted in another tab after this edit form was opened.
        throw new SaveRefused("reviewChanged");
      }

      // Kept photos in their stored order (the form removes photos, it never reorders them).
      const keepIds = new Set(input.keepPhotoIds);
      const kept = (existing?.photos ?? [])
        .filter((photo) => keepIds.has(photo.id))
        .sort((a, b) => a.position - b.position)
        .map((photo) => photo.id);
      if (kept.length + input.newPhotos.length > 4) throw new SaveRefused("tooManyPhotos");

      const wasPublished = existing ? afterCustomerEdit(existing.status).wasPublished : false;

      let reviewId: string;
      if (existing) {
        reviewId = existing.id;
        await tx.review.update({
          where: { id: existing.id },
          data: {
            rating: input.rating,
            body: input.body,
            status: "PENDING",
            rejectReason: null,
            publishedAt: null,
            submittedAt: now,
            version: { increment: 1 },
          },
        });
        await tx.reviewPhoto.deleteMany({ where: { reviewId, id: { notIn: kept } } });
        // Renumber 1…n in ascending stored order: each photo only moves down into a slot that is
        // already free, so the unique (review_id, position) index and the 1–4 CHECK always hold.
        for (const [index, id] of kept.entries()) {
          await tx.reviewPhoto.update({ where: { id }, data: { position: index + 1, state: "PENDING" } });
        }
      } else {
        const created = await tx.review.create({
          data: {
            userId: input.userId,
            productId: input.productId,
            rating: input.rating,
            body: input.body,
            submittedAt: now,
          },
          select: { id: true },
        });
        reviewId = created.id;
      }

      for (const [index, photo] of input.newPhotos.entries()) {
        await tx.reviewPhoto.create({
          data: {
            reviewId,
            position: kept.length + index + 1,
            bytes: new Uint8Array(photo.bytes),
            byteSize: photo.bytes.byteLength,
            width: photo.width,
            height: photo.height,
            thumbBytes: new Uint8Array(photo.thumbBytes),
            thumbWidth: photo.thumbWidth,
            thumbHeight: photo.thumbHeight,
          },
        });
      }

      await tx.reviewSubmission.create({ data: { userId: input.userId, createdAt: now } });
      if (wasPublished) await recomputeProductRating(tx, input.productId);
      return { ok: true as const, reviewId, wasPublished };
    });
  } catch (error) {
    if (error instanceof SaveRefused) return { ok: false, error: error.error };
    // Two tabs creating the same product's first review at once (@@unique userId, productId).
    if (isUniqueConstraintError(error)) return { ok: false, error: "reviewChanged" };
    throw error;
  }
}

export type DeleteReviewResult = { ok: true; productId: string; wasPublished: boolean } | { ok: false; error: "missing" };

/** Deletes the customer's own review with its photos (FR-027); another user's id is `missing`. */
export async function deleteReview(userId: string, reviewId: string): Promise<DeleteReviewResult> {
  return prisma.$transaction(async (tx) => {
    const found = await tx.review.findFirst({ where: { id: reviewId, userId }, select: { productId: true } });
    if (!found) return { ok: false, error: "missing" };
    await lockProduct(tx, found.productId);
    // Read the status again under the lock: staff may have published it in the meantime.
    const review = await tx.review.findFirst({ where: { id: reviewId, userId }, select: { productId: true, status: true } });
    if (!review) return { ok: false, error: "missing" };
    await tx.review.delete({ where: { id: reviewId } });
    const wasPublished = review.status === "PUBLISHED";
    if (wasPublished) await recomputeProductRating(tx, review.productId);
    return { ok: true, productId: review.productId, wasPublished };
  });
}
