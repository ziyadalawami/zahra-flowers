"use server";

import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { getSession } from "@/lib/auth/session";
import {
  reviewNonce,
  type ReviewActionState,
  type ReviewErrorKey,
  type ReviewPhotoErrorKey,
} from "@/lib/reviews/action-state";
import { describeError, logReviewEvent } from "@/lib/reviews/log";
import { processReviewPhoto } from "@/lib/reviews/review-photo-processing";
import { deleteReviewSchema, parseReviewForm, reviewProductSlugSchema } from "@/lib/reviews/review-schemas";
import { deleteReview, productIdForSlug, saveReview, type NewReviewPhoto } from "@/lib/reviews/review-store";

/**
 * Writing, editing and deleting reviews (specs/017-product-reviews contracts/routes.md "Server
 * Actions", research R7, R14). Used with `useActionState`, so they also work before hydration and
 * without JavaScript. The locale comes in a hidden field, never through `.bind()`. The user is
 * always the session's; eligibility, the limits and ownership are checked on the server.
 */

type FormErrorState = Extract<ReviewActionState, { status: "error" }>;

function errorState(partial: Partial<Omit<FormErrorState, "status" | "nonce">> & Pick<FormErrorState, "values">): ReviewActionState {
  return {
    status: "error",
    nonce: reviewNonce(),
    formError: partial.formError ?? null,
    fieldErrors: partial.fieldErrors ?? {},
    photoErrors: partial.photoErrors ?? [],
    values: partial.values,
  };
}

/** Sends a logged-out visitor to log in and come back to the form. Never returns. */
function redirectToLogin(locale: AppLocale, productSlug: string): never {
  redirect({
    href: { pathname: "/login", query: { reason: "reviews", next: `/${locale}/reviews/${productSlug}` } },
    locale,
  });
  throw new Error("redirect did not throw");
}

/** Creates or edits the customer's review of one product (FR-004 to FR-009a, FR-026). */
export async function saveReviewAction(_previous: ReviewActionState, formData: FormData): Promise<ReviewActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  const slug = reviewProductSlugSchema.safeParse(formData.get("productSlug"));
  const form = parseReviewForm(formData);
  if (!locale || !slug.success) return errorState({ formError: "saveFailed", values: form.values });

  const session = await getSession({ readActionCookies: true });
  if (!session) redirectToLogin(locale, slug.data);
  const userId = session.user.id;

  let result: Awaited<ReturnType<typeof saveReview>>;
  try {
    const productId = await productIdForSlug(slug.data);
    if (!productId) return errorState({ formError: "saveFailed", values: form.values });

    // Photos are checked and processed before the transaction (research R7, R8).
    const newPhotos: NewReviewPhoto[] = [];
    const photoErrors: { number: number; error: ReviewPhotoErrorKey }[] = [];
    if (!form.fieldErrors.photos) {
      for (const [index, file] of form.photos.entries()) {
        const processed = await processReviewPhoto(Buffer.from(await file.arrayBuffer()));
        if (processed.ok) newPhotos.push(processed);
        else photoErrors.push({ number: index + 1, error: processed.error });
      }
    }
    if (Object.keys(form.fieldErrors).length > 0 || photoErrors.length > 0 || form.rating === null || form.body === null) {
      return errorState({ fieldErrors: form.fieldErrors, photoErrors, values: form.values });
    }

    result = await saveReview({
      userId,
      productId,
      rating: form.rating,
      body: form.body,
      expectedSubmittedAt: form.expectedSubmittedAt,
      keepPhotoIds: form.keepPhotoIds,
      newPhotos,
    });
    if (!result.ok) {
      logReviewEvent("review refused", "failure", { userId, productId, reason: result.error });
      if (result.error === "tooManyPhotos") {
        return errorState({ fieldErrors: { photos: "tooManyPhotos" }, values: form.values });
      }
      return errorState({ formError: result.error satisfies ReviewErrorKey, values: form.values });
    }
    logReviewEvent("review saved", "success", { userId, productId, reviewId: result.reviewId });
  } catch (error) {
    logReviewEvent("unexpected error", "failure", { userId, reason: `save:${describeError(error)}` });
    return errorState({ formError: "saveFailed", values: form.values });
  }

  // An edit took a published review off the page (research R3).
  if (result.wasPublished) revalidateCatalog();
  redirect({ href: { pathname: "/reviews", query: { notice: "submitted", product: slug.data } }, locale });
  return errorState({ formError: "saveFailed", values: form.values });
}

/** Deletes the customer's own review in two steps: review, then confirm (FR-027). */
export async function deleteReviewAction(_previous: ReviewActionState, formData: FormData): Promise<ReviewActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  const parsed = deleteReviewSchema.safeParse({ reviewId: formData.get("reviewId"), intent: formData.get("intent") });
  if (!locale) return { status: "idle" };
  if (!parsed.success) {
    redirect({ href: { pathname: "/reviews", query: { notice: "missing" } }, locale });
    return { status: "idle" };
  }
  if (parsed.data.intent === "keep") return { status: "idle" };
  if (parsed.data.intent === "review") return { status: "confirmDelete", nonce: reviewNonce() };

  const session = await getSession({ readActionCookies: true });
  if (!session) {
    redirect({ href: { pathname: "/login", query: { reason: "reviews", next: `/${locale}/reviews` } }, locale });
    return { status: "idle" };
  }

  let notice: "deleted" | "missing" = "missing";
  try {
    const result = await deleteReview(session.user.id, parsed.data.reviewId);
    if (result.ok) {
      notice = "deleted";
      logReviewEvent("review deleted", "success", {
        userId: session.user.id,
        reviewId: parsed.data.reviewId,
        productId: result.productId,
      });
      if (result.wasPublished) revalidateCatalog();
    } else {
      logReviewEvent("owner not found", "failure", { userId: session.user.id, kind: "review", reason: "owner.notFound:delete" });
    }
  } catch (error) {
    logReviewEvent("unexpected error", "failure", { userId: session.user.id, reason: `delete:${describeError(error)}` });
  }
  redirect({ href: { pathname: "/reviews", query: { notice } }, locale });
  return { status: "idle" };
}
