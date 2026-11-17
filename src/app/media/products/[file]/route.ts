import { readPhotoFile } from "@/lib/admin/photo-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ file: string }> };

/** A cuid followed by `.jpg` (research R8). */
const FILE_PATTERN = /^([a-z0-9]{20,40})\.jpg$/;

const NOT_FOUND = { status: 404, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } };

async function photoResponse(context: RouteContext, withBody: boolean): Promise<Response> {
  const { file } = await context.params;
  const match = FILE_PATTERN.exec(file);
  if (!match) return new Response(null, NOT_FOUND);
  const bytes = await readPhotoFile(match[1]);
  if (!bytes) return new Response(null, NOT_FOUND);
  // A file's bytes never change (a new upload gets a new id), so it can be cached for good.
  return new Response(withBody ? new Uint8Array(bytes) : null, {
    status: 200,
    headers: {
      "content-type": "image/jpeg",
      "content-length": String(bytes.byteLength),
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}

/**
 * Serves uploaded product photos (specs/008-admin-panel research R8, contracts/routes.md
 * "Media route"). Public, like the files in `public/images/products/`. Outside `[locale]`, and
 * the proxy's matcher skips paths with a dot. Other methods get Next's automatic 405.
 */
export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  return photoResponse(context, true);
}

export async function HEAD(_request: Request, context: RouteContext): Promise<Response> {
  return photoResponse(context, false);
}
