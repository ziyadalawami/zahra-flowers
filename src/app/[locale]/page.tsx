import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlaceholderPage } from "@/components/placeholder-page";
import { resolveLocale } from "@/i18n/resolve-locale";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale });
  // The layout's title template only applies to child segments, and this page shares
  // the layout's segment, so the template is applied here explicitly (FR-007).
  return buildPageMetadata({
    title: { absolute: t("metadata.titleTemplate").replace("%s", t("nav.home")) },
    description: t("home.description"),
    href: "/",
  });
}

export default async function HomePage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "home" });
  return <PlaceholderPage title={t("title")} body={t("body")} />;
}
