import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CatalogTextForm } from "@/components/admin/catalog-text-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { readOccasion } from "@/lib/admin/catalog-text-store";
import { buildPageMetadata } from "@/lib/page-metadata";
import { saveOccasionAction } from "../actions";

type PageProps = { params: Promise<{ locale: string; occasionId: string }> };

export const dynamic = "force-dynamic";

const ID = /^[a-z0-9]{20,40}$/;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.occasions" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/occasions", noIndex: true });
}

/** Edit an occasion's names and descriptions (specs/008-admin-panel US6-4). */
export default async function AdminOccasionPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const { occasionId } = await params;
  const valid = ID.test(occasionId);
  await requireAdmin(locale, valid ? `/admin/occasions/${occasionId}` : "/admin/occasions");
  const occasion = valid ? await readOccasion(occasionId) : null;
  if (!occasion) notFound();
  const t = await getTranslations({ locale, namespace: "admin.occasions" });

  return (
    <>
      <Link
        href="/admin/occasions"
        className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("backToList")}
        <PendingLinkIndicator />
      </Link>
      <AdminPageHeader title={t("editTitle", { name: locale === "ar" ? occasion.nameAr : occasion.nameEn })} />
      <CatalogTextForm
        kind="occasion"
        action={saveOccasionAction}
        id={occasion.id}
        slug={occasion.slug}
        initial={{
          nameEn: occasion.nameEn,
          nameAr: occasion.nameAr,
          descriptionEn: occasion.descriptionEn,
          descriptionAr: occasion.descriptionAr,
        }}
      />
    </>
  );
}
