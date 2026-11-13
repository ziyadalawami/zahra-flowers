import type { Metadata } from "next";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

type PageMetadataInput = {
  title: Metadata["title"];
  description: string;
  /** Path without the locale prefix, e.g. "/shop". */
  href: string;
};

/**
 * Metadata for a real (200) page: translated title/description plus hreflang
 * alternates pointing at the equivalent page in each locale (contracts/routes.md).
 */
export function buildPageMetadata({
  title,
  description,
  href,
}: PageMetadataInput): Metadata {
  const languages = Object.fromEntries(
    routing.locales.map((locale) => [locale, getPathname({ locale, href })]),
  );
  return { title, description, alternates: { languages } };
}
