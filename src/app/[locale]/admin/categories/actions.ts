"use server";

import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { categoryInputSchema, catalogTextFieldErrors, readCatalogText } from "@/lib/admin/catalog-text-input";
import { updateCategoryText } from "@/lib/admin/catalog-text-store";
import { logAdminEvent } from "@/lib/admin/log";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import type { CatalogTextActionData } from "@/components/admin/catalog-text-form";

type State = AdminActionState<CatalogTextActionData>;

/** Saves a category's names (specs/008-admin-panel FR-016, FR-017, US6-2). */
export async function saveCategoryAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const rawId = formData.get("categoryId");
  const categoryId = typeof rawId === "string" && /^[a-z0-9]{20,40}$/.test(rawId) ? rawId : null;
  const auth = await authorizeAdminAction(locale, categoryId ? `/admin/categories/${categoryId}` : "/admin/categories");
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const values = readCatalogText(formData);
  const parsed = categoryInputSchema.safeParse({ categoryId: rawId, ...values });
  if (!parsed.success) {
    return withAdminNonce({ status: "invalid", fieldErrors: catalogTextFieldErrors(parsed.error), data: { values } });
  }
  const { categoryId: id, ...text } = parsed.data;
  try {
    if (!(await updateCategoryText(id, text))) return withAdminNonce({ status: "error", data: { values } });
    revalidateCatalog();
    logAdminEvent("category updated", "success", { adminId: auth.adminId, categoryId: id });
    return withAdminNonce({ status: "success", data: { values: text } });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, categoryId: id, reason: `saveCategory:${describeError(error)}` });
    return withAdminNonce({ status: "error", data: { values } });
  }
}
