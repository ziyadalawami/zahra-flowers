import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { AdminNotice } from "@/components/admin/admin-notice";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CouponStatusBadge } from "@/components/admin/admin-coupon-table";
import { CouponEnabledForm } from "@/components/admin/coupon-enabled-form";
import { CouponEditorForm } from "@/components/admin/coupon-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { readCoupon } from "@/lib/coupons/coupon-admin-store";
import { env } from "@/lib/env";
import { currencyFractionDigits, formatMinorForInput } from "@/lib/money";
import { buildPageMetadata } from "@/lib/page-metadata";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { formatCount } from "@/lib/locale-format";

type PageProps = {
  params: Promise<{ locale: string; couponId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

const COUPON_ID = /^[a-z0-9]{20,40}$/;
const NOTICES = ["created", "saved", "enabled", "disabled"] as const;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin.coupons" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/admin/coupons", noIndex: true });
}

/** Edit, disable or enable a coupon, with its use count (specs/018-discount-coupons FR-019–FR-023). */
export default async function AdminCouponPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const { couponId } = await params;
  const valid = COUPON_ID.test(couponId);
  await requireAdmin(locale, valid ? `/admin/coupons/${couponId}` : "/admin/coupons");
  if (valid) await sweepOverduePayments("render");
  const coupon = valid ? await readCoupon(couponId) : null;
  if (!coupon) notFound();

  const t = await getTranslations({ locale, namespace: "admin.coupons" });
  const format = await getFormatter();
  const noticeParam = (await searchParams).notice;
  const notice = NOTICES.find((key) => key === noticeParam) ?? null;
  const digits = currencyFractionDigits(env.STORE_CURRENCY);
  const money = (minor: number | null) => (minor === null ? "" : formatMinorForInput(minor, digits));

  return (
    <>
      <Link
        href="/admin/coupons"
        className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("back")}
        <PendingLinkIndicator />
      </Link>
      <AdminPageHeader title={t("editTitle", { code: coupon.code })} description={t("editDescription")} />
      {notice ? <AdminNotice tone="success">{t(`notice.${notice}`)}</AdminNotice> : null}
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <CouponStatusBadge status={coupon.status} />
            <Link
              href={{ pathname: "/admin/orders", query: { coupon: coupon.code } }}
              data-slot="coupon-uses"
              className="relative inline-flex min-h-11 items-center font-medium text-primary tabular-nums underline-offset-4 hover:underline"
            >
              {t("form.usesSoFar", { uses: formatCount(format, coupon.uses), limit: formatCount(format, coupon.usageLimit) })}
              <PendingLinkIndicator />
            </Link>
          </div>
          <CouponEnabledForm id={coupon.id} version={coupon.version} enabled={coupon.enabled} />
        </section>
        <CouponEditorForm
          coupon={{ id: coupon.id, version: coupon.version, hasOrders: coupon.hasOrders }}
          initial={{
            code: coupon.code,
            kind: coupon.kind,
            percent: coupon.percent === null ? "" : String(coupon.percent),
            amount: money(coupon.amountMinor),
            maxDiscount: money(coupon.maxDiscountMinor),
            minOrder: money(coupon.minOrderMinor),
            expiresOn: coupon.expiresOn,
            usageLimit: String(coupon.usageLimit),
            perCustomerLimit: String(coupon.perCustomerLimit),
          }}
        />
      </div>
    </>
  );
}
