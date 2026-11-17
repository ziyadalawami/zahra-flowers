import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { LoginForm } from "@/components/auth/login-form";
import { resolveLocale } from "@/i18n/resolve-locale";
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

/** Why the visitor was sent here (specs/007-checkout US2, FR-002); anything else is ignored. */
const reasonSchema = z.enum(["checkout", "orders"]).optional().catch(undefined);

/** Login page (US2, contracts/routes.md). `?next=` is checked here and again by the action. */
export default async function LoginPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  await redirectIfLoggedIn(locale);
  const { next, reason } = await searchParams;
  return <LoginForm next={returnPathSchema(locale).parse(next)} reason={reasonSchema.parse(reason)} />;
}
