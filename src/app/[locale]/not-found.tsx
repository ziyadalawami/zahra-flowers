import { getTranslations } from "next-intl/server";
import { PageSection } from "@/components/page-section";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * Localized 404 page (FR-008). Rendered inside the `[locale]` layout, so the shared
 * header and footer appear and the language/direction match the URL.
 */
export default async function LocaleNotFound() {
  const t = await getTranslations("notFound");

  return (
    <PageSection
      eyebrow={t("eyebrow")}
      title={t.rich("heading", { em: (chunks) => <em>{chunks}</em> })}
      body={t("description")}
    >
      <Button asChild>
        <Link href="/">{t("backHome")}</Link>
      </Button>
      <Button asChild variant="outline">
        <Link href="/shop">{t("goToShop")}</Link>
      </Button>
    </PageSection>
  );
}
