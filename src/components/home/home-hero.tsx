import { getImageProps } from "next/image";
import { useTranslations } from "next-intl";
import { TwinWord } from "@/components/brand/twin-word";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { HOME_HERO } from "@/lib/home-hero";

/** Where the phone crop is used: narrow screens in portrait, taller than 4:5. */
const PHONE_MEDIA = "(max-width: 767px) and (max-aspect-ratio: 4/5)";

/**
 * Home hero (hero redesign 2026-12-02, board option A; specs/003-design-system FR-011 as amended):
 * one photo edge to edge under the header, nothing moving but the entrance. It needs no
 * JavaScript. It stops short of the screen's foot (about four fifths of it) so the page below
 * shows. The store's name in the other script (`twin`, read on the server from
 * the other locale) runs huge and faint across the top of the photo; the heading, line and button
 * sit at the foot on the reading-start side and rise in once on load. A shade at the top and a
 * deeper one at the foot keep both readable.
 */
export function HomeHero({ twin }: { twin: { text: string; locale: AppLocale } }) {
  const t = useTranslations("home.hero");
  // Art direction (mobile-perf 2026-11-30): a portrait phone gets the photo's centre, which is all
  // its frame shows (object-cover, centred), at half the pixels. Either photo can be the page's
  // largest, so both load early with high priority instead of a preload (next/image docs).
  const common = {
    alt: t("alt"),
    fill: true,
    // An image mode, not placeholder text (the lint rule only means the latter).
    placeholder: "blur",
    loading: "eager",
    fetchPriority: "high",
  } as const;
  const { props: phone } = getImageProps({
    ...common,
    src: HOME_HERO.phoneImage,
    // The phone photo is 4:5 and the frame nearly twice as tall as it is wide, so the photo shows
    // at about 1.5 times the screen's width.
    sizes: "150vw",
  });
  const { props: wide } = getImageProps({
    ...common,
    src: HOME_HERO.image,
    // Below 768px (a landscape phone, a small tablet) the frame is still taller than the photo's
    // shape, so object-cover shows a middle slice: ask for a source wide enough for it to stay sharp.
    sizes: "(max-width: 767px) 360vw, 100vw",
  });

  return (
    <section
      data-slot="home-hero"
      aria-labelledby="hero-heading"
      className="relative isolate h-[calc(100svh-15rem)] max-h-[56rem] min-h-[30rem] overflow-hidden bg-foreground sm:h-[calc(100svh-11rem)]"
    >
      <picture>
        <source media={PHONE_MEDIA} srcSet={phone.srcSet} sizes={phone.sizes} />
        <img {...wide} alt={wide.alt} className="hero-photo-enter object-cover" />
      </picture>
      <div aria-hidden="true" className="hero-shade hero-shade-top absolute inset-0" />

      {/* The twin word spans the top of the photo, centred, the hero's main shape. */}
      <TwinWord
        text={twin.text}
        locale={twin.locale}
        className="absolute inset-x-0 top-[6vw] text-center text-[34vw] whitespace-nowrap text-white/15 sm:top-[0.5rem] sm:text-[min(16vw,15rem)] [&:lang(ar)]:top-[2vw] [&:lang(ar)]:text-[46vw] sm:[&:lang(ar)]:-top-[1.5rem] sm:[&:lang(ar)]:text-[min(21vw,19rem)]"
      />

      {/* The words line up with the logo and the page content (max-w-6xl). */}
      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-6 pb-12 sm:pb-16 lg:pb-20">
        <div className="hero-enter flex max-w-2xl flex-col items-start text-start text-white">
          <h1
            id="hero-heading"
            className="text-[2.75rem] leading-[1.05] text-white sm:text-6xl [&_em]:font-normal [&_em]:text-[color-mix(in_srgb,var(--color-primary)_38%,white)] [&:lang(ar)_em]:font-medium lg:text-[4.25rem] [&:lang(ar)]:text-5xl [&:lang(ar)]:leading-[1.35] sm:[&:lang(ar)]:text-6xl lg:[&:lang(ar)]:text-[4.25rem]"
          >
            {t.rich("heading", { em: (chunks) => <em>{chunks}</em> })}
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-white/85 sm:text-lg">
            {t("body")}
          </p>
          <Button
            asChild
            size="lg"
            className="mt-8 bg-white text-foreground shadow-none hover:bg-secondary hover:text-secondary-foreground"
          >
            <Link href={HOME_HERO.href}>{t("cta")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
