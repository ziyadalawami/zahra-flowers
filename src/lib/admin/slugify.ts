import { SLUG_MAX_LENGTH } from "@/lib/catalog/slug";

/**
 * Makes a product slug from its English name (specs/008-admin-panel research R9): lowercase,
 * diacritics removed, Latin letters and digits only, other runs become one `-`. Returns `""`
 * when nothing Latin is left; the caller then asks for a slug (`slugFromName`).
 */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, "");
}
