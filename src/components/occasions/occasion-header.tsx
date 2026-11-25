import { ArrowLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { PageIntro } from "@/components/page-intro";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";

type OccasionHeaderProps = { occasion: OccasionView };

/**
 * The top of an occasion page (specs/005-shop-discovery FR-006 as amended 2026-11-25): the
 * shared `PageIntro`, with a link back to every occasion as its eyebrow (like the product page's
 * category link), then the occasion's name and description. The products follow straight away.
 */
export async function OccasionHeader({ occasion }: OccasionHeaderProps) {
  const t = await getTranslations("occasions");
  return (
    <PageIntro
      id="occasion-title"
      slot="occasion-header"
      rule={false}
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
      title={occasion.name}
      body={occasion.description}
    />
  );
}
