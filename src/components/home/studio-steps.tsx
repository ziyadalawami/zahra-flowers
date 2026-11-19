import { getTranslations } from "next-intl/server";
import { BloomMark } from "@/components/brand/botanical-marks";
import { SectionHeading } from "./section-heading";
import {
  ArrangeIllustration,
  DeliverIllustration,
  PickIllustration,
  WrapIllustration,
} from "./step-illustrations";

type StepId = "pick" | "arrange" | "wrap" | "deliver";

const STEPS: readonly { id: StepId; Illustration: () => React.JSX.Element }[] = [
  { id: "pick", Illustration: PickIllustration },
  { id: "arrange", Illustration: ArrangeIllustration },
  { id: "wrap", Illustration: WrapIllustration },
  { id: "deliver", Illustration: DeliverIllustration },
];

/**
 * "How your bouquet comes together" (design polish 2026-11-19): four drawn still lifes, each in
 * an arched frame like a florist's window, from the bucket of fresh stems to the doorstep. A fine
 * line runs through the numbered steps and draws itself in as the section scrolls into view
 * (CSS only; with reduced motion it is simply there). Hovering a step lifts its drawing a little.
 */
export async function StudioSteps() {
  const t = await getTranslations("home.steps");
  return (
    <section data-slot="home-steps" aria-labelledby="home-steps-title" className="bg-muted/70 py-20 sm:py-28">
      <div className="reveal mx-auto w-full max-w-6xl px-4 sm:px-6">
        <SectionHeading id="home-steps-title" eyebrow={t("eyebrow")} title={t("title")} align="center" />
        <ol className="mt-14 grid grid-cols-2 gap-x-5 gap-y-14 sm:mt-20 sm:gap-x-8 lg:grid-cols-4">
          {STEPS.map(({ id, Illustration }, index) => (
            <li key={id} className="group flex flex-col items-center text-center">
              <div className="relative aspect-[4/5] w-full max-w-[13rem] overflow-hidden rounded-t-full border border-border bg-background shadow-soft">
                <div className="absolute inset-x-[2%] top-[6%] bottom-[2%] transition-transform duration-500 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none">
                  <Illustration />
                </div>
              </div>
              <div className="relative mt-6 flex w-full justify-center">
                {/* The thread to the next step, level with the numbers (wide screens only). */}
                {index < STEPS.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="steps-thread absolute start-1/2 top-1/2 hidden h-px w-[calc(100%+2rem)] origin-left bg-primary/35 lg:block rtl:origin-right"
                  />
                ) : null}
                {/* The list already numbers the steps for assistive tech. */}
                <p
                  aria-hidden="true"
                  className="relative flex size-10 items-center justify-center rounded-full border border-primary/40 bg-background font-display text-lg text-primary italic tabular-nums"
                >
                  {String(index + 1).padStart(2, "0")}
                </p>
              </div>
              <h3 className="mt-4 text-2xl leading-snug text-foreground">{t(`items.${id}.title`)}</h3>
              <p className="mt-2 max-w-[16rem] text-base leading-relaxed text-muted-foreground">
                {t(`items.${id}.body`)}
              </p>
            </li>
          ))}
        </ol>
        <div aria-hidden="true" className="mt-16 flex justify-center">
          <BloomMark className="size-6 text-primary/60" />
        </div>
      </div>
    </section>
  );
}
