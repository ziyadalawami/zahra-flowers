import { getSession } from "@/lib/auth/session";
import { describeError, logWishlistEvent } from "@/lib/wishlist/log";
import { readSavedSlugs } from "@/lib/wishlist/wishlist-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "private, no-store" };

/**
 * The session user's saved product slugs, for the hearts (specs/016-wishlist research R2,
 * contracts/routes.md "GET /api/wishlist"). Read in the browser so catalog pages stay static.
 * Guests and failures get an empty list, never a 401, so logged-out pages log no errors. It takes
 * no parameters, so it can only ever answer for the session's own user (FR-023). Other methods
 * get Next's automatic 405.
 */
export async function GET(): Promise<Response> {
  let userId: string | undefined;
  try {
    const session = await getSession();
    userId = session?.user.id;
    const slugs = userId ? await readSavedSlugs(userId) : [];
    return Response.json({ slugs }, { headers: NO_STORE });
  } catch (error) {
    logWishlistEvent("unexpected error", "failure", { userId, reason: `read slugs:${describeError(error)}` });
    return Response.json({ slugs: [] }, { headers: NO_STORE });
  }
}
