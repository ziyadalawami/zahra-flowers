import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CouponEditorForm } from "@/components/admin/coupon-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { addDays } from "@/lib/checkout/delivery-date";
import { storeToday } from "@/lib/coupons/coupon-store";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.coupons" });
  return buildPageMetadata({ title: t("newTitle"), description: t("newDescription"), href: "/admin/coupons/new", noIndex: true });
}

/** Create a coupon (specs/018-discount-coupons FR-018). */
export default async function AdminNewCouponPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  await requireAdmin(locale, "/admin/coupons/new");
  const t = await getTranslations({ locale, namespace: "admin.coupons" });
  return (
    <>
      <Link
        href="/admin/coupons"
        className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("back")}
        <PendingLinkIndicator />
      </Link>
      <AdminPageHeader title={t("newTitle")} description={t("newDescription")} />
      <CouponEditorForm
        initial={{
          code: "",
          kind: "PERCENTAGE",
          percent: "",
          amount: "",
          maxDiscount: "",
          minOrder: "",
          expiresOn: addDays(storeToday(new Date()), 30),
          usageLimit: "100",
          perCustomerLimit: "1",
        }}
      />
    </>
  );
}
