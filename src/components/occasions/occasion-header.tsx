import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";
import { OCCASION_PHOTO_ALT_KEYS, OCCASION_PHOTOS } from "./occasion-photos";

type OccasionHeaderProps = { occasion: OccasionView };

/**
 * The top of an occasion page: the occasion's own studio photo beside its name and description
 * (specs/005-shop-discovery FR-006; constitution VII as amended 2026-11-18). Photo first on
 * phones; side by side from `md`, with the text at the reading end.
 */
export async function OccasionHeader({ occasion }: OccasionHeaderProps) {
  const t = await getTranslations("occasions");
  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pt-8 pb-14 sm:px-6 md:grid-cols-[5fr_6fr] md:gap-16 md:pt-14 md:pb-20">
      <div data-slot="occasion-hero" className="relative aspect-[4/5] overflow-hidden rounded-t-[16rem] rounded-b-[2rem] bg-muted">
        <Image
          src={OCCASION_PHOTOS[occasion.slug]}
          alt={t(`photoAlt.${OCCASION_PHOTO_ALT_KEYS[occasion.slug]}`)}
          fill
          priority
          sizes="(min-width: 768px) 30rem, 100vw"
          placeholder={"blur"}
          className="object-cover"
        />
      </div>
      <div className="flex flex-col items-start gap-5">
        <Link
          href="/occasions"
          className="label-caps relative inline-flex min-h-11 items-center text-primary underline-offset-8 hover:underline"
        >
          {t("title")}
          <PendingLinkIndicator />
        </Link>
        <h1 className="text-5xl leading-[1.1] text-foreground break-words sm:text-6xl [&:lang(ar)]:leading-[1.4]">
          {occasion.name}
        </h1>
        <p className="max-w-md text-lg leading-relaxed text-muted-foreground break-words">{occasion.description}</p>
      </div>
    </section>
  );
}
