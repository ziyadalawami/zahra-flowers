import { getSession } from "@/lib/auth/session";
import { parseReviewPhotoFile } from "@/lib/reviews/review-photo-rules";
import { readReviewPhotoForViewer, type PhotoViewer } from "@/lib/reviews/review-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ file: string }> };

const NOT_FOUND = { status: 404, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } };

async function viewerFor(): Promise<PhotoViewer> {
  const session = await getSession();
  return session ? { userId: session.user.id, isAdmin: session.user.isAdmin === true } : null;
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
