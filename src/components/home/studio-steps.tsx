import { ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { InViewStage } from "./in-view-stage";
import { StepsHover } from "./steps-hover";
import { SectionHeading } from "./section-heading";
import {
  ArrangeIllustration,
  DeliverIllustration,
  PickIllustration,
  WrapIllustration,
} from "./step-illustrations";

type StepId = "pick" | "arrange" | "wrap" | "deliver";

const STEPS: readonly { id: StepId; Illustration: () => React.JSX.Element }[] =
  [
    { id: "pick", Illustration: PickIllustration },
    { id: "arrange", Illustration: ArrangeIllustration },
    { id: "wrap", Illustration: WrapIllustration },
    { id: "deliver", Illustration: DeliverIllustration },
  ];

/**
 * "How your bouquet comes together" (design polish 2026-11-19; redesign 2026-11-25): four drawn
 * still lifes, each in an arched frame like a florist's window, from the bucket of fresh stems to
 * the doorstep, then a link to the studio's story.
 *
 * When the section first comes on screen (`InViewStage`, CSS in globals.css under "steps"), one
 * step after another: a fine outline traces round its arch, the drawing rises into the window,
 * the numbered medallion opens and the thread to the next step draws on. Hovering a step lifts
 * its drawing and sets its flowers swaying and its scissors, tag or wreath moving (`StepsHover`);
 * leaving, they settle back to rest. Without JavaScript or with reduced motion, all of it is simply
 * there.
 */
export async function StudioSteps() {
  const t = await getTranslations("home.steps");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "home.steps" });
  return (
    <section
      data-slot="home-steps"
      aria-labelledby="home-steps-title"
      className="bg-accent"
    >
      {/* A full-width sage band: the one green ground on the page. */}
      <div className="py-20 sm:py-28">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading
            id="home-steps-title"
            twin={{ text: tTwin("twin"), locale: twinLocale }}
            title={t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
            align="center"
          />
          <InViewStage className="steps-stage">
            <StepsHover>
              <ol className="mt-14 grid grid-cols-2 gap-x-5 gap-y-14 sm:mt-20 sm:gap-x-8 lg:grid-cols-4">
                {STEPS.map(({ id, Illustration }, index) => (
                  <li
                    key={id}
                    style={{ "--step": index } as React.CSSProperties}
                    className="group flex flex-col items-center text-center"
                  >
                    <div className="relative aspect-[4/5] w-full max-w-[13rem]">
                      {/* A fine second outline just outside the window, open at the foot (on phones the
                        window shrinks inside it instead, so it stays inside the page margin). */}
                      <svg
                        aria-hidden="true"
                        focusable="false"
                        viewBox="0 0 100 125"
                        preserveAspectRatio="none"
                        className="absolute inset-0 size-full overflow-visible text-primary/45 sm:-inset-2 sm:size-[calc(100%+1rem)]"
                      >
                        <path
                          d="M1 124V50A49 49 0 0 1 99 50V124"
                          pathLength={1}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1}
                          vectorEffect="non-scaling-stroke"
                          className="steps-arch-line"
                        />
                      </svg>
                      {/* The deeper hover shadow sits on its own layer that fades in, so the shadow
                          is never repainted frame by frame (animation review 2026-12-01). */}
                      <span
                        aria-hidden="true"
                        className="absolute inset-1.5 rounded-t-full rounded-b-xl opacity-0 shadow-[0_18px_40px_-18px_rgb(90_40_48/0.35)] transition-opacity duration-500 group-hover:opacity-100 sm:inset-0"
                      />
                      <div className="absolute inset-1.5 overflow-hidden rounded-t-full rounded-b-xl bg-background sm:inset-0 shadow-soft">
                        <div className="steps-drawing absolute inset-x-[2%] top-[6%] bottom-[2%]">
                          <div className="size-full transition-transform duration-500 ease-(--ease-photo) group-hover:-translate-y-2 motion-reduce:duration-0">
                            <Illustration />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="relative mt-7 flex w-full justify-center">
                      {/* The thread to the next step, level with the numbers (wide screens only). */}
                      {index < STEPS.length - 1 ? (
                        <span
                          aria-hidden="true"
                          className="steps-thread absolute start-1/2 top-1/2 hidden h-px w-[calc(100%+2rem)] origin-left bg-primary/30 lg:block rtl:origin-right"
                        />
                      ) : null}
                      {/* The list already numbers the steps for assistive tech. */}
                      <p
                        aria-hidden="true"
                        className="steps-number relative flex size-11 items-center justify-center rounded-full border border-primary/35 bg-background font-display text-lg text-primary tabular-nums transition-colors duration-300 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"
                      >
                        {String(index + 1).padStart(2, "0")}
                      </p>
                    </div>
                    <h3 className="mt-4 text-[1.75rem] leading-snug text-foreground">
                      {t(`items.${id}.title`)}
                    </h3>
                    <p className="mt-1.5 max-w-[16rem] text-base leading-relaxed text-muted-foreground">
                      {t(`items.${id}.body`)}
                    </p>
                  </li>
                ))}
              </ol>
            </StepsHover>
          </InViewStage>
          <div className="mt-16 flex justify-center">
            {/* The same outline button as the other home sections' closing links. */}
            <Button asChild variant="outline" size="lg">
              <Link href="/about" className="group/story relative">
                {t("cta")}
                <ArrowRightIcon
                  aria-hidden="true"
                  strokeWidth={1.25}
                  className="transition-transform duration-200 group-hover/story:translate-x-1 rtl:-scale-x-100 rtl:group-hover/story:-translate-x-1"
                />
                <PendingLinkIndicator />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
