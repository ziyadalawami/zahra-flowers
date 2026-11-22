import type { Metadata } from "next";
import { FlaskConicalIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { FakeGatewayForm } from "@/components/payments/fake-gateway-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { formatOrderNumber } from "@/lib/checkout/order-rules";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string; sessionId: string }> };

// The offline test gateway's payment page (specs/015-card-payments contracts/payments.md
// "Fake gateway page"): only with PAYMENT_PROVIDER=fake, read on every request, never indexed.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { sessionId } = await params;
  const t = await getTranslations({ locale, namespace: "payments.testGateway" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: `/payments/test-gateway/${sessionId}`,
    noIndex: true,
  });
}

export default async function FakeGatewayPage({ params }: PageProps) {
  if (env.PAYMENT_PROVIDER !== "fake") notFound();
  const locale = await resolveLocale(params);
  const { sessionId } = await params;
  const attempt = await prisma.paymentAttempt.findUnique({
    where: { sessionId },
    select: { status: true, amountMinor: true, currency: true, expiresAt: true, order: { select: { orderNumber: true } } },
  });
  if (!attempt) notFound();
  const t = await getTranslations({ locale, namespace: "payments.testGateway" });
  const open = (attempt.status === "OPEN" || attempt.status === "FAILED") && attempt.expiresAt > new Date();
  const orderNumber = attempt.order.orderNumber;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14">
      <Alert data-slot="test-gateway-banner">
        <FlaskConicalIcon strokeWidth={1.25} aria-hidden="true" />
        <AlertDescription>{t("banner")}</AlertDescription>
      </Alert>
      <h1 className="font-display text-4xl text-foreground">{t("title")}</h1>
      <dl className="flex flex-col gap-3 rounded-sm border border-border bg-card p-5">
        <div className="flex flex-wrap justify-between gap-2">
          <dt className="text-muted-foreground">{t("orderLabel")}</dt>
          <dd data-slot="test-gateway-order" className="font-medium text-foreground">
            <bdi dir="ltr">{formatOrderNumber(orderNumber)}</bdi>
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <dt className="text-muted-foreground">{t("amountLabel")}</dt>
          <dd data-slot="test-gateway-amount" className="text-lg font-medium text-foreground">
            <Price amountMinor={attempt.amountMinor} currency={attempt.currency} />
          </dd>
        </div>
      </dl>
      {open ? (
        <FakeGatewayForm sessionId={sessionId} />
      ) : (
        <div data-slot="test-gateway-ended" className="flex flex-col gap-3">
          <p className="text-foreground">{t("ended")}</p>
          <Link href={`/orders/${orderNumber}`} className="relative font-medium text-primary underline-offset-4 hover:underline">
            {t("backToOrder")}
            <PendingLinkIndicator />
          </Link>
        </div>
      )}
    </div>
  );
}
