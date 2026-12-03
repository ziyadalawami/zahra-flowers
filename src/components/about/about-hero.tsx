import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { TWIN_HEADING_SIZE_CLASSES, TwinWord } from "@/components/brand/twin-word";
import { getTwinLocale } from "@/i18n/twin-translations";
import intro from "@/assets/images/about/intro.jpg";

/**
 * The About page's opening (redesign 2026-11-25): the studio table, full-bleed straight under the
 * header like the home hero, with the page's one heading and its line of text rising in once on
 * load over a soft shade (the home hero's `hero-photo-enter`, `hero-shade` and `hero-enter`).
 * The same height as the home hero (2026-12-03), so both photo openings read as one family.
 */
export async function AboutHero() {
  const t = await getTranslations("about");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "about" });
  return (
    <section
      data-slot="about-hero"
      aria-labelledby="about-title"
      className="relative isolate h-[calc(100svh-15rem)] max-h-[56rem] min-h-[30rem] overflow-hidden bg-foreground sm:h-[calc(100svh-11rem)]"
    >
      <Image
        src={intro}
        alt={t("heroAlt")}
        fill
        preload
        sizes="(max-width: 767px) 200vw, 100vw"
        placeholder={"blur"}
        className="hero-photo-enter object-cover object-[50%_60%]"
      />
      <div aria-hidden="true" className="hero-shade absolute inset-0" />
      <div className="absolute inset-x-0 bottom-0">
        <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="hero-enter flex max-w-2xl flex-col items-start text-white">
            <TwinWord
              text={tTwin("twin")}
              locale={twinLocale}
              className={`${TWIN_HEADING_SIZE_CLASSES} text-white/35`}
            />
            <h1
              id="about-title"
              className="relative -mt-[0.5em] text-[2.75rem] leading-[1.02] text-white sm:text-6xl lg:text-7xl [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl lg:[&:lang(ar)]:text-6xl"
            >
              {t.rich("heading", { em: (chunks) => <em>{chunks}</em> })}
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-white/85 sm:text-lg">{t("body")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
