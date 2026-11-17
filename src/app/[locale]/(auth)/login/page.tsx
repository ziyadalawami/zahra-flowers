import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/auth/login-form";
import { resolveLocale } from "@/i18n/resolve-locale";
import { loginReasonSchema } from "@/lib/auth/login-reason";
import { returnPathSchema } from "@/lib/auth/schemas";
import { redirectIfLoggedIn } from "@/lib/auth/session";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.login" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/login",
    noIndex: true,
  });
}

/** Login page (US2, contracts/routes.md). `?next=` is checked here and again by the action. */
export default async function LoginPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const { next, reason: reasonParam } = await searchParams;
  const reason = loginReasonSchema.parse(reasonParam);
  // An admin whose login is older than 12 hours must log in again even though the session is
  // still valid on the storefront (specs/008-admin-panel FR-003a, research R2).
  if (reason !== "adminReauth") await redirectIfLoggedIn(locale);
  return <LoginForm next={returnPathSchema(locale).parse(next)} reason={reason} />;
}
