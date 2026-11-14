import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { resolveLocale } from "@/i18n/resolve-locale";
import { redirectIfLoggedIn } from "@/lib/auth/session";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.signUp" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/signup",
    noIndex: true,
  });
}

/** Sign-up page (US1, contracts/routes.md). Rendered per request: it reads the session. */
export default async function SignUpPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  await redirectIfLoggedIn(locale);
  return <SignUpForm />;
}
