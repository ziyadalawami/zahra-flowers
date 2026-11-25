import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { OCCASION_PHOTOS } from "@/components/occasions/occasion-photos";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { AdminCatalogRow } from "@/lib/admin/catalog-text-store";
import { isOccasionSlug } from "@/lib/catalog/occasions";

type AdminCatalogListProps = {
  kind: "categories" | "occasions";
  rows: readonly AdminCatalogRow[];
};

/**
 * The categories or occasions with both names and their product counts (specs/008-admin-panel
 * FR-016, US6-1, US6-3). There is no add, delete or reorder: the lists are fixed.
 */
export async function AdminCatalogList({ kind, rows }: AdminCatalogListProps) {
  const t = await getTranslations(`admin.${kind}`);
  const tCommon = await getTranslations("admin.common");

  return (
    <ul aria-label={t("listLabel")} data-slot="admin-catalog-list" className="grid gap-3 md:grid-cols-2">
      {rows.map((row) => (
        <li
          key={row.id}
          data-slot="admin-catalog-row"
          data-slug={row.slug}
          className="flex items-center gap-4 rounded-lg border border-border bg-card p-4"
        >
          {kind === "occasions" && isOccasionSlug(row.slug) ? (
            <div aria-hidden="true" className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
              <Image src={OCCASION_PHOTOS[row.slug]} alt={""} fill sizes="56px" className="object-cover" />
            </div>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span lang="en" dir="ltr" className="self-start font-medium break-words text-foreground">
              {row.nameEn}
            </span>
            <span lang="ar" dir="rtl" className="self-start font-medium break-words text-foreground">
              {row.nameAr}
            </span>
            <span className="text-sm text-muted-foreground">{t("productCount", { count: row.productCount })}</span>
          </div>
          <Link
            href={`/admin/${kind}/${row.id}`}
            aria-label={tCommon("editNamed", { name: row.nameEn })}
            className="label-caps relative inline-flex min-h-11 shrink-0 items-center rounded-full border border-border px-4 transition-colors duration-150 hover:border-primary hover:text-primary"
          >
            {tCommon("edit")}
            <PendingLinkIndicator />
          </Link>
        </li>
      ))}
    </ul>
  );
}
