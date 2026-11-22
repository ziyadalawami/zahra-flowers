import "server-only";
import type { BilingualReviewProduct } from "@/lib/catalog/localize";
import { prisma } from "@/lib/db";
import { REVIEW_PHOTO_SELECT, REVIEW_PRODUCT_SELECT, REVIEW_SELECT, type ReviewRow } from "./localize-review";
import { lockProduct, recomputeProductRating } from "./review-store";
import {
  moderationOutcome,
  type ModerationError,
  type ModerationIntent,
  type PhotoDecision,
  type RejectReasonValue,
  type ReviewStatusValue,
} from "./review-status";

/**
 * Staff-side review storage (specs/017-product-reviews US2, research R3, R10, R11). Pages call
 * `requireAdmin` and actions `authorizeAdminAction` before any of these.
 */

export const ADMIN_REVIEWS_PER_PAGE = 20;
const EXCERPT_LENGTH = 140;

export async function countAwaiting(): Promise<number> {
  return prisma.review.count({ where: { status: "PENDING" } });
}

export type AdminReviewListRow = {
  id: string;
  rating: number;
  excerpt: string;
  photoCount: number;
  userName: string;
  submittedAt: Date;
  updatedAt: Date;
  product: BilingualReviewProduct;
};

/** One page of a status tab (FR-010): awaiting oldest first, the others newest change first. */
export async function listForAdmin({
  status,
  page,
}: {
  status: ReviewStatusValue;
  page: number;
}): Promise<{ rows: AdminReviewListRow[]; total: number; page: number; pageCount: number }> {
  const total = await prisma.review.count({ where: { status } });
  const pageCount = Math.max(1, Math.ceil(total / ADMIN_REVIEWS_PER_PAGE));
  const current = Math.min(page, pageCount);
  const rows = await prisma.review.findMany({
    where: { status },
    orderBy: status === "PENDING" ? [{ submittedAt: "asc" }, { id: "asc" }] : [{ updatedAt: "desc" }, { id: "asc" }],
    skip: (current - 1) * ADMIN_REVIEWS_PER_PAGE,
    take: ADMIN_REVIEWS_PER_PAGE,
    select: {
      id: true,
      rating: true,
      body: true,
      submittedAt: true,
      updatedAt: true,
      user: { select: { name: true } },
      product: { select: REVIEW_PRODUCT_SELECT },
      _count: { select: { photos: true } },
    },
  });
  return {
    total,
    page: current,
    pageCount,
    rows: rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      excerpt: excerpt(row.body),
      photoCount: row._count.photos,
      userName: row.user.name,
      submittedAt: row.submittedAt,
      updatedAt: row.updatedAt,
      product: row.product,
    })),
  };
}

function excerpt(body: string): string {
  const points = Array.from(body.replace(/\s+/g, " "));
  return points.length <= EXCERPT_LENGTH ? points.join("") : `${points.slice(0, EXCERPT_LENGTH).join("").trimEnd()}…`;
}

export type AdminReviewHistoryRow = {
  id: string;
  action: "PUBLISHED" | "REJECTED" | "TAKEN_DOWN" | "PHOTO_APPROVED" | "PHOTO_REJECTED";
  reason: RejectReasonValue | null;
  adminName: string | null;
  createdAt: Date;
};

export type AdminReviewDetailRow = ReviewRow & {
  product: BilingualReviewProduct;
  history: AdminReviewHistoryRow[];
};

/** The detail page's data (FR-011, FR-013), or null for an unknown id. */
export async function readForAdmin(id: string): Promise<AdminReviewDetailRow | null> {
  const row = await prisma.review.findUnique({
    where: { id },
    select: {
      ...REVIEW_SELECT,
      photos: { orderBy: { position: "asc" }, select: REVIEW_PHOTO_SELECT },
      product: { select: REVIEW_PRODUCT_SELECT },
      moderationEvents: {
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: { id: true, action: true, reason: true, createdAt: true, admin: { select: { name: true } } },
      },
    },
  });
  if (!row) return null;
  const { moderationEvents, ...review } = row;
  return {
    ...review,
    history: moderationEvents.map((event) => ({
      id: event.id,
      action: event.action,
      reason: event.reason,
      adminName: event.admin?.name ?? null,
      createdAt: event.createdAt,
    })),
  };
}

export type ApplyModerationResult =
  | { ok: true; nextStatus: ReviewStatusValue; publicChanged: boolean; productId: string }
  | { ok: false; error: ModerationError | "reviewChanged" | "missing" };

class ModerationRefused extends Error {
  constructor(readonly error: Extract<ApplyModerationResult, { ok: false }>["error"]) {
    super(error);
  }
}

/**
 * One staff decision (FR-011 to FR-014), in one transaction: lock the product row (the rating
 * recompute; the customer's own writes take user → product, so no lock cycle), re-read the review
 * and its photos under the lock, refuse a stale version, apply `moderationOutcome` with a guarded
 * update, write the photo states and one event per decision, and recompute the rating when the
 * review entered or left PUBLISHED.
 */
export async function applyModeration(input: {
  adminId: string;
  reviewId: string;
  expectedVersion: number;
  intent: ModerationIntent;
  decisions: Readonly<Record<string, PhotoDecision>>;
  reason?: RejectReasonValue;
}): Promise<ApplyModerationResult> {
  const found = await prisma.review.findUnique({ where: { id: input.reviewId }, select: { productId: true } });
  if (!found) return { ok: false, error: "missing" };
  try {
    return await prisma.$transaction(async (tx) => {
      await lockProduct(tx, found.productId);
      const review = await tx.review.findUnique({
        where: { id: input.reviewId },
        select: { status: true, version: true, photos: { orderBy: { position: "asc" }, select: { id: true, state: true } } },
      });
      if (!review) throw new ModerationRefused("missing");
      if (review.version !== input.expectedVersion) throw new ModerationRefused("reviewChanged");

      const outcome = moderationOutcome({
        status: review.status,
        intent: input.intent,
        photos: review.photos,
        decisions: input.decisions,
        reason: input.reason,
      });
      if (!outcome.ok) throw new ModerationRefused(outcome.error);

      const now = new Date();
      const statusChanges = outcome.nextStatus !== review.status;
      const updated = await tx.review.updateMany({
        where: { id: input.reviewId, version: input.expectedVersion, status: review.status },
        data: {
          status: outcome.nextStatus,
          version: { increment: 1 },
          rejectReason: outcome.nextStatus === "REJECTED" ? (input.reason ?? null) : null,
          // The CHECK reviews_published_at_matches: set exactly while PUBLISHED; kept on photo-only changes.
          ...(outcome.nextStatus === "PUBLISHED" ? (statusChanges ? { publishedAt: now } : {}) : { publishedAt: null }),
        },
      });
      if (updated.count === 0) throw new ModerationRefused("reviewChanged");

      for (const photo of outcome.photoStates) {
        await tx.reviewPhoto.update({ where: { id: photo.photoId }, data: { state: photo.state } });
      }
      if (outcome.events.length > 0) {
        await tx.reviewModerationEvent.createMany({
          data: outcome.events.map((event) => ({
            reviewId: input.reviewId,
            action: event.action,
            reason: event.reason ?? null,
            photoId: event.photoId ?? null,
            adminId: input.adminId,
            createdAt: now,
          })),
        });
      }
      if (outcome.publishedChanged) await recomputeProductRating(tx, found.productId);
      return {
        ok: true as const,
        nextStatus: outcome.nextStatus,
        publicChanged: outcome.publicChanged,
        productId: found.productId,
      };
    });
  } catch (error) {
    if (error instanceof ModerationRefused) return { ok: false, error: error.error };
    throw error;
  }
}
