import type { NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { describeError, logReviewEvent } from "@/lib/reviews/log";
import { reviewProductSlugSchema } from "@/lib/reviews/review-schemas";
import { reviewStatusFor } from "@/lib/reviews/review-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

/**
 * What the product page's review prompt should offer this visitor (specs/017-product-reviews
 * research R5, contracts/routes.md "API"). Read in the browser so product pages stay prerendered.
 * Answers only for the session's own user and never returns the review's text or photos. Other
 * methods get Next's automatic 405.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const slug = reviewProductSlugSchema.safeParse(request.nextUrl.searchParams.get("product"));
  if (!slug.success) return Response.json({ error: "notFound" }, { status: 404, headers: NO_STORE });
  let userId: string | undefined;
  try {
    const session = await getSession();
    userId = session?.user.id;
    if (!userId) return Response.json({ state: "guest" }, { headers: NO_STORE });
    const answer = await reviewStatusFor(userId, slug.data);
    if (!answer) return Response.json({ error: "notFound" }, { status: 404, headers: NO_STORE });
    return Response.json(answer, { headers: NO_STORE });
  } catch (error) {
    logReviewEvent("unexpected error", "failure", { userId, reason: `status:${describeError(error)}` });
    return Response.json({ error: "unexpected" }, { status: 500, headers: NO_STORE });
  }
}
