import { adminAccess } from "@/lib/admin/access-rules";
import { getSession } from "@/lib/auth/session";
import { parseReviewPhotoFile } from "@/lib/reviews/review-photo-rules";
import { readReviewPhotoForViewer, type PhotoViewer } from "@/lib/reviews/review-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ file: string }> };

const NOT_FOUND = { status: 404, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } };

/**
 * Staff see hidden photos only with a current admin login (no older than 12 hours), like every
 * admin page (specs/020-roles-security-hardening FR-007, research R2).
 */
async function viewerFor(): Promise<PhotoViewer> {
  const session = await getSession();
  if (!session) return null;
  const isAdmin =
    adminAccess({
      session: {
        user: { isAdmin: session.user.isAdmin === true },
        session: { createdAt: new Date(session.session.createdAt) },
      },
      now: new Date(),
    }) === "ok";
  return { userId: session.user.id, isAdmin };
}

async function photoResponse(context: RouteContext, withBody: boolean): Promise<Response> {
  const { file } = await context.params;
  const parsed = parseReviewPhotoFile(file);
  if (!parsed) return new Response(null, NOT_FOUND);
  // Public photos are answered without reading the session; only hidden ones need it.
  let photo = await readReviewPhotoForViewer(parsed, null);
  if (!photo) photo = await readReviewPhotoForViewer(parsed, await viewerFor());
  if (!photo) return new Response(null, NOT_FOUND);
  return new Response(withBody ? new Uint8Array(photo.bytes) : null, {
    status: 200,
    headers: {
      "content-type": "image/jpeg",
      "content-length": String(photo.bytes.byteLength),
      // Short public caching, so a take-down disappears from caches within five minutes (FR-023).
      "cache-control": photo.cache === "public" ? "public, max-age=300, s-maxage=300" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

/**
 * Serves review photos (specs/017-product-reviews research R6, contracts/routes.md "Media
 * route"): publicly only when approved on a published review; otherwise only to the author and
 * staff; everyone else gets the same 404 as an unknown id (FR-028). Other methods get Next's 405.
 */
export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  return photoResponse(context, true);
}

export async function HEAD(_request: Request, context: RouteContext): Promise<Response> {
  return photoResponse(context, false);
}
