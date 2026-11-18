import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { getDirection } from "@/i18n/locale-config";
import storyBench from "@/assets/images/studio/story-bench.jpg";
import { BloomMark } from "@/components/brand/botanical-marks";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * A round stamp with the store's motto set around its edge and the flower in the middle, turning
 * once a minute (design/references/creative-section-of-showing-unboxing-boquet.PNG). Decorative.
 */
async function StudioStamp() {
  const t = await getTranslations("home.story");
  // Right-to-left text on a path runs backwards from its start point, so Arabic is anchored at
  // the end of the circle instead. It is never stretched, which would break letter joining, so
  // the motto is set twice to go round the ring.
  const isRtl = getDirection(await getLocale()) === "rtl";
  // SVG drops spaces at the ends of a text run, so the gap at the seam is non-breaking.
  const motto = `${t("stamp").trim()}\u00A0\u00A0`;
  return (
    <div
      aria-hidden="true"
      className="relative grid size-32 place-items-center rounded-full bg-background text-foreground shadow-soft sm:size-40"
    >
      <svg viewBox="0 0 120 120" className="absolute inset-0 size-full animate-[slow-spin_60s_linear_infinite]">
        <defs>
          <path id="studio-stamp-circle" d="M60 60m-46 0a46 46 0 1 1 92 0a46 46 0 1 1 -92 0" />
        </defs>
        <circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" strokeWidth="0.5" opacity="0.5" />
        <text className="fill-current font-sans text-[9.5px] font-semibold tracking-[0.28em] uppercase [&:lang(ar)]:text-[7.7px] [&:lang(ar)]:font-medium">
          <textPath
            href="#studio-stamp-circle"
            {...(isRtl ? { startOffset: "100%" } : { textLength: 286, lengthAdjust: "spacing" })}
          >
            {isRtl ? motto.repeat(2) : motto}
          </textPath>
        </text>
      </svg>
      <BloomMark className="size-9 text-primary sm:size-11" />
    </div>
  );
}

/**
 * The studio story: a tall photo of the workbench beside a large serif heading, a few lines about
 * how the bouquets are made, and a link to the About page.
 */
export async function StudioStory() {
  const t = await getTranslations("home.story");
  return (
    <section
      data-slot="home-story"
      aria-labelledby="home-story-title"
      className="reveal mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-2 lg:gap-20"
    >
      <div className="relative me-6 sm:me-10 lg:me-0">
        <div className="relative aspect-[4/5] overflow-hidden rounded-sm bg-muted">
          <Image
            src={storyBench}
            alt={t("photoAlt")}
            fill
            sizes="(min-width: 1024px) 36rem, 90vw"
            placeholder={"blur"}
            className="object-cover"
          />
        </div>
        <div className="absolute -end-6 -bottom-8 sm:-end-10 lg:-end-16">
          <StudioStamp />
        </div>
      </div>
      <div className="flex flex-col items-start gap-6">
        <p className="label-caps text-primary">{t("eyebrow")}</p>
        <h2
          id="home-story-title"
          className="text-4xl leading-[1.12] text-foreground sm:text-5xl lg:text-6xl [&:lang(ar)]:leading-[1.45]"
        >
          {t("title")}
        </h2>
        <p className="max-w-lg text-lg leading-relaxed text-muted-foreground">{t("body")}</p>
        <Button asChild size="lg" className="mt-2">
          <Link href="/about" className="relative">
            {t("cta")}
            <PendingLinkIndicator />
          </Link>
        </Button>
      </div>
    </section>
  );
}
