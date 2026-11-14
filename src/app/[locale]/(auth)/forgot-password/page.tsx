import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { resolveLocale } from "@/i18n/resolve-locale";
import { redirectIfLoggedIn } from "@/lib/auth/session";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.forgotPassword" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/forgot-password",
    noIndex: true,
  });
}

/** Request a password reset link (US4, contracts/routes.md). */
export default async function ForgotPasswordPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  await redirectIfLoggedIn(locale);
  return <ForgotPasswordForm />;
}
