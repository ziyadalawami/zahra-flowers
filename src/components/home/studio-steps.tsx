import Image, { type StaticImageData } from "next/image";
import { getTranslations } from "next-intl/server";
import stepArrange from "@/assets/images/studio/step-arrange.jpg";
import stepDeliver from "@/assets/images/studio/step-deliver.jpg";
import stepPick from "@/assets/images/studio/step-pick.jpg";
import stepWrap from "@/assets/images/studio/step-wrap.jpg";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

type StepId = "pick" | "arrange" | "wrap" | "deliver";

const STEPS: readonly { id: StepId; image: StaticImageData }[] = [
  { id: "pick", image: stepPick },
  { id: "arrange", image: stepArrange },
  { id: "wrap", image: stepWrap },
  { id: "deliver", image: stepDeliver },
];

/** The two photos peeking out behind each step: the steps on either side of it. */
function behind(index: number): [StaticImageData, StaticImageData] {
  const count = STEPS.length;
  return [STEPS[(index + count - 1) % count].image, STEPS[(index + 1) % count].image];
}

const BACK_CARD =
  "absolute inset-0 overflow-hidden rounded-sm bg-muted shadow-soft transition-transform duration-500 ease-out";

/**
 * "From our studio to their door": four steps, each a small stack of tilted photos like prints
 * spread on a table (design/references/same-angle-creative-reviews-section.PNG). Hovering a stack
 * fans its back prints out a little further. The back prints are decorative; the front one
 * carries the alt text.
 */
export async function StudioSteps() {
  const t = await getTranslations("home.steps");
  return (
    <section
      data-slot="home-steps"
      aria-labelledby="home-steps-title"
      className="reveal bg-muted/70 py-20 sm:py-28"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <SectionHeading id="home-steps-title" eyebrow={t("eyebrow")} title={t("title")} align="center" />
        <ol className="mt-14 grid grid-cols-2 gap-x-5 gap-y-14 sm:mt-20 sm:gap-x-10 lg:grid-cols-4">
          {STEPS.map((step, index) => {
            const [left, right] = behind(index);
            return (
              <li key={step.id} className="group flex flex-col items-center text-center">
                <div className="relative mx-auto aspect-[4/5] w-[72%]">
                  <div aria-hidden="true" className={cn(BACK_CARD, "-translate-x-[9%] -translate-y-[3%] -rotate-[7deg] group-hover:-translate-x-[14%] group-hover:-rotate-[10deg]")}>
                    <Image src={left} alt={""} fill sizes="(min-width: 1024px) 14rem, 38vw" className="object-cover" />
                  </div>
                  <div aria-hidden="true" className={cn(BACK_CARD, "translate-x-[9%] -translate-y-[5%] rotate-[6deg] group-hover:translate-x-[14%] group-hover:rotate-[9deg]")}>
                    <Image src={right} alt={""} fill sizes="(min-width: 1024px) 14rem, 38vw" className="object-cover" />
                  </div>
                  <div className="absolute inset-0 overflow-hidden rounded-sm bg-muted shadow-soft ring-4 ring-background transition-transform duration-500 ease-out group-hover:-translate-y-1.5">
                    <Image
                      src={step.image}
                      alt={t(`items.${step.id}.alt`)}
                      fill
                      sizes="(min-width: 1024px) 14rem, 38vw"
                      placeholder={"blur"}
                      className="object-cover"
                    />
                  </div>
                </div>
                <p aria-hidden="true" className="mt-8 font-display text-lg text-primary italic">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-1 text-2xl leading-snug text-foreground">{t(`items.${step.id}.title`)}</h3>
                <p className="mt-2 max-w-[16rem] text-base leading-relaxed text-muted-foreground">
                  {t(`items.${step.id}.body`)}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
