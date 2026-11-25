import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AboutClose } from "@/components/about/about-close";
import { AboutHero } from "@/components/about/about-hero";
import { AboutJourney } from "@/components/about/about-journey";
import { AboutNumbers } from "@/components/about/about-numbers";
import { resolveLocale } from "@/i18n/resolve-locale";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "about" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/about",
  });
}

/**
 * About (redesign 2026-11-25): the studio table full-bleed with the page's heading, the four
 * steps from the market to the door beside their photos, three delivery figures on sage, and the
 * two ways into the shop.
 */
export default async function AboutPage({ params }: PageProps) {
  await resolveLocale(params);
  return (
    <>
      <AboutHero />
      <AboutJourney />
      <AboutNumbers />
      <AboutClose />
    </>
  );
}
