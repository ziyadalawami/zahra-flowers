"use server";

import { refresh } from "next/cache";
import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError, logReviewEvent } from "@/lib/reviews/log";
import { applyModeration } from "@/lib/reviews/review-moderation-store";
import { parseModerationForm } from "@/lib/reviews/review-schemas";

export type ModerationNotice = "published" | "rejected" | "takenDown" | "photosUpdated";
export type ModerationErrorKey = "reviewChanged" | "photoDecisionMissing" | "reasonRequired" | "transitionNotAllowed" | "unexpected";
export type ModerationActionData = { notice?: ModerationNotice; error?: ModerationErrorKey };
type State = AdminActionState<ModerationActionData>;

const NOTICES = { publish: "published", reject: "rejected", takeDown: "takenDown", updatePhotos: "photosUpdated" } as const;

/**
 * One staff decision on a review (specs/017-product-reviews FR-011 to FR-014, contracts/routes.md
 * "moderateReviewAction"). Passed straight to `useActionState` with a hidden `locale`, so it
 * works without JavaScript. Stale decisions (another admin, or the customer's edit) are refused.
 */
export async function moderateReviewAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error", data: { error: "unexpected" } });
  const reviewIdValue = formData.get("reviewId");
  const returnPath = typeof reviewIdValue === "string" ? `/admin/reviews/${reviewIdValue}` : "/admin/reviews";
  const auth = await authorizeAdminAction(locale, returnPath);
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const input = parseModerationForm(formData);
  if (!input) return withAdminNonce({ status: "error", data: { error: "unexpected" } });

  try {
    const result = await applyModeration({ adminId: auth.adminId, ...input });
    if (!result.ok) {
      logReviewEvent("moderation refused", "failure", { adminId: auth.adminId, reviewId: input.reviewId, reason: result.error });
      if (result.error === "reviewChanged" || result.error === "missing") {
        refresh();
        return withAdminNonce({ status: "stale", data: { error: "reviewChanged" } });
      }
      return withAdminNonce({ status: "invalid", data: { error: result.error } });
    }
    logReviewEvent("review moderated", "success", {
      adminId: auth.adminId,
      reviewId: input.reviewId,
      productId: result.productId,
      reason: input.intent,
    });
    // Publishing, taking down and photo changes on a published review change public pages (research R3).
    if (result.publicChanged) revalidateCatalog();
    refresh();
    return withAdminNonce({ status: "success", data: { notice: NOTICES[input.intent] } });
  } catch (error) {
    logReviewEvent("unexpected error", "failure", { adminId: auth.adminId, reason: `moderate:${describeError(error)}` });
    return withAdminNonce({ status: "error", data: { error: "unexpected" } });
  }
}
