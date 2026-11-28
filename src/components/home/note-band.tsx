import { getTranslations } from "next-intl/server";
import { BloomMark, SprigMark } from "@/components/brand/botanical-marks";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getDirection } from "@/i18n/locale-config";
import { getTwinLocale } from "@/i18n/twin-translations";

/**
 * The page's closing note (home redesign 2026-11-24): a sealed envelope that opens as the visitor
 * scrolls. The section stays on screen while the seal lifts, the flap folds back and the card
 * slides out with the message about the gift note customers can add at checkout
 * (specs/007-checkout). It is driven by scroll with CSS only (`.note-scroll` in globals.css), so
 * nothing waits for JavaScript. Without scroll-driven animations, with reduced motion, or while
 * the card's link has focus, the envelope is simply open with the card standing out of it.
 *
 * The envelope's paper layers are decorative and hidden from assistive tech; only the card is read.
 * Brand round 2026-11-27: no eyebrow above the card's heading, and the envelope is signed
 * "Zahra زهرة" like the logo.
 */
export async function NoteBand() {
  const t = await getTranslations("home.note");
  const tCommon = await getTranslations("common");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "common" });
  return (
    <section
      data-slot="home-note"
      aria-labelledby="home-note-title"
      className="note-scroll relative isolate overflow-clip bg-secondary/70"
    >
      <div className="note-stage relative flex min-h-[calc(100svh-4rem)] items-center justify-center overflow-hidden px-4 py-16 sm:px-6">
        <SprigMark className="absolute -start-12 top-10 -z-10 w-64 text-primary/15 sm:w-[26rem]" />
        <SprigMark className="absolute -end-12 bottom-8 -z-10 w-64 rotate-180 text-primary/15 sm:w-[26rem]" />

        <div className="note-envelope grid w-full max-w-[30rem]">
          {/* The inside of the envelope, behind everything. */}
          <div
            aria-hidden="true"
            className="note-back relative z-[1] col-start-1 row-start-1 h-(--env-h) self-end rounded-sm bg-muted shadow-soft"
          />
          {/* The flap: closed over the front at first, folded back behind the card once open. */}
          <div
            aria-hidden="true"
            className="note-flap relative z-[2] col-start-1 row-start-1 mb-[calc(var(--env-h)*0.45)] h-[calc(var(--env-h)*0.55)] self-end drop-shadow-[0_1px_0_var(--border)]"
          >
            <div className="size-full bg-background [clip-path:polygon(0_0,100%_0,50%_100%)]" />
          </div>
          {/* The card, cut off at the envelope's bottom edge while it is still inside. */}
          <div className="note-pocket relative z-[3] col-start-1 row-start-1 flex items-end [clip-path:inset(-100vh_-50vw_3px_-50vw)]">
            <div className="note-card mx-auto mb-[calc(var(--env-h)*0.18)] w-[92%] rounded-sm border border-border bg-card px-6 pt-10 pb-[calc(var(--env-h)*0.82+2rem)] text-center shadow-soft sm:px-10">
              <div className="flex flex-col items-center">
                <BloomMark className="size-7 text-primary" />
                <h2
                  id="home-note-title"
                  className="mt-4 text-4xl leading-[1.15] text-foreground sm:text-5xl [&:lang(ar)]:leading-[1.4]"
                >
                  {t("title")}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">{t("body")}</p>
                <Button asChild size="lg" className="mt-7">
                  <Link href="/shop" className="relative">
                    {t("cta")}
                    <PendingLinkIndicator />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
          {/* The front of the envelope, with its V-shaped opening. */}
          <div
            aria-hidden="true"
            className="note-front relative z-[4] col-start-1 row-start-1 h-(--env-h) self-end drop-shadow-[0_-1px_0_var(--border)]"
          >
            <div className="flex size-full flex-col items-center justify-end gap-3 rounded-b-sm bg-card pb-[calc(var(--env-h)*0.12)] [clip-path:polygon(0_0,50%_52%,100%_0,100%_100%,0_100%)]">
              <span className="h-px w-16 bg-primary/30" />
              {/* Signed like the logo: the name in the page's script, then the twin in rose. */}
              <span className="flex items-baseline gap-1.5 font-display text-lg leading-none tracking-[-0.02em]">
                <span className="font-normal text-foreground">{tCommon("logoWord")}</span>
                <span lang={twinLocale} dir={getDirection(twinLocale)} className="font-light text-primary">
                  {tTwin("logoWord")}
                </span>
              </span>
            </div>
          </div>
          {/* The wax seal at the flap's tip. */}
          <div
            aria-hidden="true"
            className="note-seal relative z-[6] col-start-1 row-start-1 mb-[calc(var(--env-h)*0.45-1.75rem)] grid size-14 place-items-center self-end justify-self-center rounded-full bg-primary text-primary-foreground shadow-soft"
          >
            <BloomMark className="size-7" />
          </div>
        </div>
      </div>
    </section>
  );
}
