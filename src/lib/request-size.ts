/**
 * The largest request body each page accepts (specs/020-roles-security-hardening FR-026, research
 * R6). Next.js has one Server Action body limit for the whole app (`serverActions.bodySizeLimit`,
 * 11 MB for the photo uploads), so `src/proxy.ts` refuses bigger posts per path before Next parses
 * them. Pure, so it is unit-tested.
 */

const MB = 1024 * 1024;

/** Admin product photos (10 MB) and review photos, plus the other fields and multipart overhead. */
export const UPLOAD_BODY_LIMIT = 11 * MB;
/** Every other form: Next's own default for Server Actions. */
export const DEFAULT_BODY_LIMIT = 1 * MB;

/** `/{locale}/admin/products…` and `/{locale}/reviews…`: the only pages with photo uploads. */
const UPLOAD_PATH = /^\/(en|ar)\/(admin\/products|reviews)(\/|$)/;

export function maxBodyBytes(pathname: string): number {
  return UPLOAD_PATH.test(pathname) ? UPLOAD_BODY_LIMIT : DEFAULT_BODY_LIMIT;
}
