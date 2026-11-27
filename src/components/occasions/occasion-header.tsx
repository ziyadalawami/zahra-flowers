import { ArrowLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { PageIntro } from "@/components/page-intro";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";

type OccasionHeaderProps = {
  occasion: OccasionView;
  /** The occasion's name in the other language, large and faint behind the heading. */
  twin: string;
};

/**
 * The top of an occasion page (specs/005-shop-discovery FR-006 as amended 2026-11-25): the
 * shared `PageIntro`, with a link back to every occasion as its eyebrow (like the product page's
 * category link), then the occasion's name and description. The products follow straight away.
 */
export async function OccasionHeader({ occasion, twin }: OccasionHeaderProps) {
  const t = await getTranslations("occasions");
  const twinLocale = await getTwinLocale();
  return (
    <PageIntro
      id="occasion-title"
      slot="occasion-header"
      eyebrow={
        <Link
          href="/occasions"
          className="group/back relative -my-3 inline-flex min-h-11 w-fit items-center gap-2 transition-colors duration-150 hover:text-foreground"
        >
          <ArrowLeftIcon
            aria-hidden="true"
            strokeWidth={1.25}
            className="size-4 transition-transform duration-200 group-hover/back:-translate-x-1 rtl:-scale-x-100 rtl:group-hover/back:translate-x-1"
          />
          {t("title")}
          <PendingLinkIndicator />
        </Link>
      }
      twin={{ text: twin, locale: twinLocale }}
      title={occasion.name}
      body={occasion.description}
    />
  );
}
