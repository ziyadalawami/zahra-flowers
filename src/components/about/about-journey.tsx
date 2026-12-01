import Image, { type StaticImageData } from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import journeyArrange from "@/assets/images/about/journey-arrange.jpg";
import journeyCard from "@/assets/images/about/journey-fresh.jpg";
import journeyDeliver from "@/assets/images/about/journey-deliver.jpg";
import journeySource from "@/assets/images/about/journey-source.jpg";
import { SectionHeading } from "@/components/home/section-heading";
import { formatCount } from "@/lib/locale-format";

type StepId = "source" | "arrange" | "card" | "deliver";

const STEPS: readonly { id: StepId; image: StaticImageData }[] = [
  { id: "source", image: journeySource },
  { id: "arrange", image: journeyArrange },
  { id: "card", image: journeyCard },
  { id: "deliver", image: journeyDeliver },
];

/**
 * "From the market to their door" on the About page (redesign 2026-11-25): the four steps as a
 * numbered list that stays in view from `lg` up, beside their four studio photos in two columns,
 * the second set lower so the pairs fall in a gentle rhythm. Each photo drifts a little closer
 * on hover.
 */
export async function AboutJourney() {
  const t = await getTranslations("about.journey");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "about.journey" });
  const format = await getFormatter();
  return (
    <section
      data-slot="about-journey"
      aria-labelledby="about-journey-title"
      className="mx-auto grid w-full max-w-6xl gap-14 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-12 lg:gap-16"
    >
      <div className="lg:sticky lg:top-28 lg:col-span-5 lg:self-start">
        <SectionHeading
          id="about-journey-title"
          twin={{ text: tTwin("twin"), locale: twinLocale }}
          title={t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
        />
        <ol className="mt-10 border-t border-border">
          {STEPS.map(({ id }, index) => (
            <li key={id} className="flex gap-5 border-b border-border py-5">
              <span
                aria-hidden="true"
                className="w-7 shrink-0 pt-1 font-display text-lg text-primary tabular-nums"
              >
                {formatCount(format, index + 1).padStart(2, "0")}
              </span>
              <div className="flex flex-col gap-1.5">
                <h3 className="text-2xl leading-tight text-foreground sm:text-[1.75rem] [&:lang(ar)]:text-2xl">
                  {t(`steps.${id}.title`)}
                </h3>
                <p className="text-base leading-relaxed text-muted-foreground">{t(`steps.${id}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <ul className="grid grid-cols-2 gap-3 pb-12 sm:gap-5 sm:pb-20 lg:col-span-7">
        {STEPS.map(({ id, image }, index) => (
          <li
            key={id}
            className={
              index % 2 === 1
                ? "group relative isolate aspect-[4/5] translate-y-12 overflow-hidden rounded-md bg-muted sm:translate-y-20"
                : "group relative isolate aspect-[4/5] overflow-hidden rounded-md bg-muted"
            }
          >
            <Image
              src={image}
              alt={t(`steps.${id}.alt`)}
              fill
              sizes="(min-width: 1024px) 22rem, 50vw"
              placeholder={"blur"}
              className="object-cover transition-transform duration-700 ease-(--ease-photo) group-hover:scale-[1.03] motion-reduce:duration-0 pointer-fine:will-change-transform"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
