import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ResetLinkInvalidPanel } from "@/components/auth/reset-link-invalid-panel";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { resolveLocale } from "@/i18n/resolve-locale";
import { isResetTokenUsable } from "@/lib/auth/reset-token";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string; token: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { token } = await params;
  const t = await getTranslations({ locale, namespace: "auth.resetPassword" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: `/reset-password/${encodeURIComponent(token)}`,
    noIndex: true,
    noReferrer: true,
  });
}

/**
 * Choose a new password from an emailed link (US4). A bad link is a 200 page with a way to ask
 * for a new one. Logged-in users may use it too (spec edge case), so there is no redirect.
 */
export default async function ResetPasswordPage({ params }: PageProps) {
  await resolveLocale(params);
  const { token } = await params;
  if (!(await isResetTokenUsable(token))) return <ResetLinkInvalidPanel />;
  return <ResetPasswordForm token={token} />;
}
