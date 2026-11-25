import Image from "next/image";
import { getTranslations } from "next-intl/server";
import intro from "@/assets/images/about/intro.jpg";

/**
 * The About page's opening (redesign 2026-11-25): the studio table, full-bleed straight under the
 * header like the home hero, with the page's one heading and its line of text rising in once on
 * load over a soft shade (the home hero's `hero-photo-enter`, `hero-shade` and `hero-enter`).
 */
export async function AboutHero() {
  const t = await getTranslations("about");
  return (
    <section
      data-slot="about-hero"
      aria-labelledby="about-title"
      className="relative isolate h-[calc(88svh-4rem)] max-h-[52rem] min-h-[32rem] overflow-hidden bg-foreground"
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
            <p className="label-caps flex items-center gap-3 text-white/85">
              <span aria-hidden="true" className="h-px w-10 bg-white/60" />
              {t("eyebrow")}
            </p>
            <h1
              id="about-title"
              className="mt-5 text-[2.75rem] leading-[1.02] text-white sm:text-6xl lg:text-7xl [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl lg:[&:lang(ar)]:text-6xl"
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
