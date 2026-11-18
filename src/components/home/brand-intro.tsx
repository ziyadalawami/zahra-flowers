import { getTranslations } from "next-intl/server";
import { SprigMark } from "@/components/brand/botanical-marks";

/**
 * A short welcome under the hero: the sprig, then one large serif sentence about the store and
 * a line of body text. White space does the work here (design/references/nice-message.PNG).
 */
export async function BrandIntro() {
  const t = await getTranslations("home.intro");
  return (
    <section
      data-slot="home-intro"
      aria-labelledby="home-intro-title"
      className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 pt-20 pb-6 text-center sm:px-6 sm:pt-28"
    >
      <SprigMark className="w-24 text-leaf" />
      <p className="label-caps mt-6 text-primary">{t("eyebrow")}</p>
      <h2
        id="home-intro-title"
        className="mt-5 text-4xl leading-[1.15] text-foreground sm:text-5xl lg:text-6xl [&:lang(ar)]:leading-[1.45]"
      >
        {t("title")}
      </h2>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">{t("body")}</p>
    </section>
  );
}
