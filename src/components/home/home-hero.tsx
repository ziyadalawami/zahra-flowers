import Image from "next/image";
import { useTranslations } from "next-intl";
import { TwinWord } from "@/components/brand/twin-word";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { HOME_HERO } from "@/lib/home-hero";

/**
 * Home hero, brand round 2026-11-27 (board option "H1, market"; specs/003-design-system FR-011 as
 * amended): one photo edge to edge under the header, nothing moving but the entrance. It needs no
 * JavaScript. The store's name in the other script (`twin`, read on
 * the server from the other locale) runs huge and faint across the top of the photo, like a
 * magazine cover; the heading, line and button sit at the foot on the reading-start side and rise
 * in once on load. A light shade at the top and a deeper one at the foot keep both readable.
 */
export function HomeHero({ twin }: { twin: { text: string; locale: AppLocale } }) {
  const t = useTranslations("home.hero");

  return (
    <section
      data-slot="home-hero"
      aria-labelledby="hero-heading"
      className="relative isolate h-[calc(100svh-4rem)] max-h-[60rem] min-h-[34rem] overflow-hidden bg-foreground"
    >
      <Image
        src={HOME_HERO.image}
        alt={t("alt")}
        fill
        // Below 768px the frame is taller than the photo is wide, so object-cover shows only a
        // middle slice: ask for a source wide enough for that slice to stay sharp.
        sizes="(max-width: 767px) 360vw, 100vw"
        // An image mode, not placeholder text (the lint rule only means the latter).
        placeholder={"blur"}
        preload
        className="hero-photo-enter object-cover"
      />
      <div aria-hidden="true" className="hero-shade hero-shade-top absolute inset-0" />

      {/* The twin word spans the top of the photo, centred, the hero's main shape. */}
      <TwinWord
        text={twin.text}
        locale={twin.locale}
        className="absolute inset-x-0 top-[6vw] text-center text-[34vw] whitespace-nowrap text-white/30 sm:top-[1vw] sm:text-[min(22vw,24rem)] [&:lang(ar)]:top-[2vw] [&:lang(ar)]:text-[46vw] sm:[&:lang(ar)]:-top-[1vw] sm:[&:lang(ar)]:text-[min(29vw,32rem)]"
      />

      <div className="absolute inset-x-0 bottom-0 px-6 pb-14 sm:px-12 sm:pb-16 lg:px-16 lg:pb-20">
        <div className="hero-enter flex max-w-2xl flex-col items-start text-start text-white">
          <h1
            id="hero-heading"
            className="text-[2.75rem] leading-[1.05] text-white sm:text-6xl [&_em]:font-normal [&_em]:text-[color-mix(in_srgb,var(--color-primary)_38%,white)] [&:lang(ar)_em]:font-medium lg:text-[4.75rem] [&:lang(ar)]:text-5xl [&:lang(ar)]:leading-[1.35] sm:[&:lang(ar)]:text-6xl lg:[&:lang(ar)]:text-7xl"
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
