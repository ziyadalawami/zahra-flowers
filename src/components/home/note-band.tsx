import { getTranslations } from "next-intl/server";
import { BloomMark, SprigMark } from "@/components/brand/botanical-marks";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * The page's closing note: a white gift card resting at a slight angle on a plum band, with two
 * line-drawn sprigs reaching in from the corners (design polish 2026-11-19; it replaced a dark
 * photo that broke the page's light palette). It speaks for the gift message customers can add
 * at checkout (specs/007-checkout).
 */
export async function NoteBand() {
  const t = await getTranslations("home.note");
  return (
    <section
      data-slot="home-note"
      aria-labelledby="home-note-title"
      className="relative isolate overflow-hidden bg-primary px-4 py-20 sm:px-6 sm:py-28"
    >
      <SprigMark className="absolute -start-10 top-8 -z-10 w-72 text-primary-foreground/20 sm:w-[28rem]" />
      <SprigMark className="absolute -end-10 bottom-6 -z-10 w-72 rotate-180 text-primary-foreground/20 sm:w-[28rem]" />
      <div className="reveal mx-auto flex w-full max-w-2xl -rotate-1 flex-col items-center rounded-sm bg-card px-6 py-12 text-center shadow-soft sm:px-14 sm:py-14">
        <div className="rotate-1 flex flex-col items-center">
          <BloomMark className="size-8 text-primary" />
          <p className="label-caps mt-5 text-primary">{t("eyebrow")}</p>
          <h2
            id="home-note-title"
            className="mt-4 text-4xl leading-[1.15] text-foreground sm:text-5xl [&:lang(ar)]:leading-[1.4]"
          >
            {t("title")}
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{t("body")}</p>
          <Button asChild variant="outline" size="lg" className="mt-8">
            <Link href="/shop" className="relative">
              {t("cta")}
              <PendingLinkIndicator />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
