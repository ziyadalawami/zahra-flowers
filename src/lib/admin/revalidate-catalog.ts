import "server-only";
import { revalidatePath, updateTag } from "next/cache";

/**
 * After any product, category or occasion write (specs/008-admin-panel FR-023, research R14):
 * - `updateTag("catalog")` expires the `unstable_cache` entries of `src/lib/catalog/queries.ts`
 *   (shop, search, filters) at once (read-your-own-writes; Server Actions only);
 * - `revalidatePath("/[locale]", "layout")` marks every prerendered storefront page stale, so each
 *   re-renders on its next visit, and a deleted or renamed product's old address becomes a 404.
 * Catalog writes are rare, so invalidating everything costs little.
 */
export function revalidateCatalog(): void {
  updateTag("catalog");
  revalidatePath("/[locale]", "layout");
}
