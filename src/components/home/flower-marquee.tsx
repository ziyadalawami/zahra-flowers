import { getTranslations } from "next-intl/server";
import { BloomMark } from "@/components/brand/botanical-marks";

/** The flowers named in the ribbon, in order (`home.marquee.<key>`). */
const MARQUEE_FLOWERS = [
  "peony",
  "gardenRose",
  "ranunculus",
  "tulip",
  "anemone",
  "sweetPea",
  "lisianthus",
  "hydrangea",
] as const;

/**
 * A slow ribbon of flower names in large italic serif between sections, like a florist's
 * chalkboard seen through a window. Purely decorative (hidden from assistive tech). It stands
 * still when reduced motion is requested and pauses while hovered.
 */
export async function FlowerMarquee() {
  const t = await getTranslations("home.marquee");
  const names = MARQUEE_FLOWERS.map((key) => t(key));

  return (
    <div
      data-slot="flower-marquee"
      aria-hidden="true"
      className="group overflow-hidden border-y border-border/70 bg-secondary/40 py-6 sm:py-8"
    >
      {/* Two identical halves, so moving by half the width loops without a seam. */}
      <div className="marquee-track flex w-max group-hover:[animation-play-state:paused]">
        {[0, 1].map((half) => (
          <ul key={half} className="flex shrink-0 items-center">
            {names.map((name) => (
              <li key={name} className="flex items-center">
                <span className="px-6 font-display text-3xl whitespace-nowrap text-secondary-foreground italic sm:px-10 sm:text-5xl [&:lang(ar)]:not-italic">
                  {name}
                </span>
                <BloomMark className="size-5 shrink-0 text-primary/70 sm:size-6" />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
