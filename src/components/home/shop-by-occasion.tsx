import Image from "next/image";
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { OCCASION_PHOTOS } from "@/components/occasions/occasion-photos";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";
import { formatCount } from "@/lib/locale-format";
import { OccasionIndex } from "./occasion-index";
import { SectionHeading } from "./section-heading";

type ShopByOccasionProps = { occasions: readonly OccasionView[] };

/** How many occasions the home page shows; the rest are one link away. */
const HOME_OCCASION_COUNT = 4;

/**
 * "Shop by occasion" on the home page (specs/005-shop-discovery FR-032; redesign 2026-11-25): the
 * first four occasions as an index rather than a grid. Each occasion is one row of large serif
 * type with its number, a line of description and a round arrow; from `lg` up an arched window
 * beside the list shows the photo of the row under the pointer or focus (`OccasionIndex`),
 * changing with a slow cross-fade and settle. On phones each row carries its own small arched
 * photo, its number above the name and a plain arrow instead (brand round 2026-11-27). A link to the occasions overview follows for the rest. The CSS lives in
 * globals.css under "occasion index".
 */
export async function ShopByOccasion({ occasions }: ShopByOccasionProps) {
  const t = await getTranslations("home.occasions");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "home.occasions" });
  const format = await getFormatter();
  const shown = occasions.slice(0, HOME_OCCASION_COUNT);

  return (
    <section
      data-slot="home-occasions"
      aria-labelledby="home-occasions-title"
      className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-28"
    >
      <SectionHeading
        id="home-occasions-title"
        twin={{ text: tTwin("twin"), locale: twinLocale }}
        title={t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
        action={
          <p className="max-w-sm text-lg leading-relaxed text-muted-foreground sm:text-end">
            {t("body")}
          </p>
        }
      />
      <OccasionIndex className="mt-12 grid items-center gap-10 sm:mt-16 lg:grid-cols-12 lg:gap-16">
        {/* The arched window, like the florist's windows of the steps section further down. */}
        <div aria-hidden="true" className="relative hidden lg:col-span-5 lg:block">
          <div className="relative mx-3 aspect-[4/5]">
            <svg
              focusable="false"
              viewBox="0 0 100 125"
              preserveAspectRatio="none"
              className="absolute -inset-3 size-[calc(100%+1.5rem)] overflow-visible text-primary/35"
            >
              <path
                d="M1 124V50A49 49 0 0 1 99 50V124"
                fill="none"
                stroke="currentColor"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="absolute inset-0 overflow-hidden rounded-t-full rounded-b-sm bg-muted">
              {shown.map((occasion, index) => (
                <Image
                  key={occasion.slug}
                  src={OCCASION_PHOTOS[occasion.slug]}
                  alt={""}
                  fill
                  sizes="(min-width: 1024px) 28rem, 1px"
                  placeholder={"blur"}
                  data-occasion-photo={index}
                  data-current={index === 0 ? "" : undefined}
                  className="occasion-index-photo object-cover"
                />
              ))}
              {/* The window's reveal: a soft shade round the opening, so the photo sits behind it. */}
              <span className="occasion-window-reveal pointer-events-none absolute inset-0 rounded-t-full rounded-b-sm" />
            </div>
            {/* The sill. */}
            <span className="absolute inset-x-[-1.25rem] -bottom-4 h-2 rounded-full bg-border" />
          </div>
        </div>

        <ul className="border-t border-border lg:col-span-7">
          {shown.map((occasion, index) => (
            <li key={occasion.slug} className="border-b border-border">
              <Link
                href={`/occasions/${occasion.slug}`}
                data-slot="occasion-tile"
                data-occasion-row={index}
                data-current={index === 0 ? "" : undefined}
                className="occasion-index-row group relative flex items-center gap-4 py-5 outline-none sm:gap-6 lg:py-8"
              >
                {/* Phones: a small arched window, like the large one beside the list on desktop. */}
                <span className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-t-full rounded-b-sm bg-muted sm:w-24 lg:hidden">
                  <Image
                    src={OCCASION_PHOTOS[occasion.slug]}
                    alt={""}
                    fill
                    sizes="6rem"
                    className="object-cover"
                  />
                </span>
                <span
                  aria-hidden="true"
                  className="occasion-index-number hidden w-8 shrink-0 font-display text-lg text-muted-foreground tabular-nums lg:block"
                >
                  {formatCount(format, index + 1).padStart(2, "0")}
                </span>
                <span className="occasion-index-text flex min-w-0 flex-1 flex-col gap-1.5">
                  {/* Phones show the number above the name; desktop has its own column for it. */}
                  <span
                    aria-hidden="true"
                    className="font-display text-sm text-muted-foreground tabular-nums lg:hidden"
                  >
                    {formatCount(format, index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-[1.75rem] leading-tight break-words text-foreground sm:text-4xl lg:text-5xl [&:lang(ar)]:text-2xl sm:[&:lang(ar)]:text-3xl lg:[&:lang(ar)]:text-4xl">
                    {occasion.name}
                  </h3>
                  <span className="text-sm text-muted-foreground sm:text-base lg:line-clamp-2">
                    {occasion.description}
                  </span>
                </span>
                <ArrowRightIcon
                  aria-hidden="true"
                  strokeWidth={1.25}
                  className="size-5 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-1 lg:hidden rtl:-scale-x-100 rtl:group-hover:-translate-x-1"
                />
                <span
                  aria-hidden="true"
                  className="occasion-index-arrow hidden size-11 shrink-0 place-items-center rounded-full border border-border text-foreground sm:size-12 lg:grid"
                >
                  <ArrowUpRightIcon strokeWidth={1.25} className="size-4 rtl:-scale-x-100" />
                </span>
                <PendingLinkIndicator />
              </Link>
            </li>
          ))}
        </ul>
      </OccasionIndex>
      <div className="mt-14 flex justify-center sm:mt-16">
        <Button asChild variant="outline" size="lg">
          <Link href="/occasions" className="group/all relative">
            {t("viewAll")}
            <ArrowRightIcon
              aria-hidden="true"
              strokeWidth={1.25}
              className="transition-transform duration-200 group-hover/all:translate-x-1 rtl:-scale-x-100 rtl:group-hover/all:-translate-x-1"
            />
            <PendingLinkIndicator />
          </Link>
        </Button>
      </div>
    </section>
  );
}
