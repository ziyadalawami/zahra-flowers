import type { ReactNode } from "react";
import type { OccasionSlug } from "@/lib/catalog/occasions";
import { cn } from "@/lib/utils";

/*
 * A small line drawing of what each occasion is about, drawn on a 48 x 48 canvas in the hand of
 * the logo's sprig (design polish 2026-11-19). It sits on the occasion's photo like a seal, so
 * every occasion reads at a glance even when its photo is simply flowers. No people, hands or
 * faces, and nothing religious (constitution VII). Decorative: the occasion's name is the text.
 */
const FILL = "fill-secondary";

const DRAWINGS: Record<OccasionSlug, ReactNode> = {
  // Two rings, linked, with a small sparkle.
  wedding: (
    <>
      <circle cx={19} cy={27} r={9} className="fill-none" />
      <circle cx={29} cy={27} r={9} className="fill-none" />
      <path d="M17 18l2 -4l2 4z" className={FILL} />
      <path d="M36 12v4M34 14h4" className="fill-none" />
    </>
  ),
  // A little house, and its key.
  "new-home": (
    <>
      <path d="M8 24L22 12L36 24" className="fill-none" />
      <path d="M11 22V37H33V22" className={FILL} />
      <path d="M19 37V29H25V37" className="fill-none" />
      <circle cx={38} cy={33} r={3.4} className="fill-card" />
      <path d="M38 36.4V43M38 40H40.5M38 42.4H40" className="fill-none" />
    </>
  ),
  // A mortarboard with its tassel, over a rolled diploma tied with ribbon.
  graduation: (
    <>
      <path d="M24 9L42 16L24 23L6 16Z" className={FILL} />
      <path d="M13 19V25Q24 31 35 25V19" className="fill-none" />
      <path d="M38 17.5V26" className="fill-none" />
      <circle cx={38} cy={27.5} r={1.5} className="fill-current stroke-none" />
      <rect x={10} y={34} width={28} height={7} rx={3.5} className="fill-card" />
      <path d="M24 34V41M21 41L19 45M27 41L29 45" className="fill-none stroke-primary" />
    </>
  ),
  // A pair of knitted booties.
  "new-baby": (
    <>
      <path d="M8 16H17V30Q22 30 23 35Q23 39 17 39H10Q7 39 7 35Z" className={FILL} />
      <path d="M8 20H17" className="fill-none" />
      <path d="M25 13H34V27Q39 27 40 32Q40 36 34 36H27Q24 36 24 32Z" className="fill-card" />
      <path d="M25 17H34" className="fill-none" />
    </>
  ),
  // A cup of tea, still warm.
  "get-well-soon": (
    <>
      <path d="M10 22H32V30Q32 38 21 38Q10 38 10 30Z" className={FILL} />
      <path d="M32 25Q38 25 38 29Q38 33 32 32" className="fill-none" />
      <path d="M6 41H36" className="fill-none" />
      <path d="M16 18Q14 15 16 12Q18 9 16 6M22 18Q20 15 22 12Q24 9 22 6" className="fill-none opacity-60" />
    </>
  ),
  // An envelope sealed with a small heart.
  "thank-you": (
    <>
      <rect x={7} y={14} width={34} height={22} rx={1.5} className="fill-card" />
      <path d="M7 15L24 28L41 15" className="fill-none" />
      <path
        d="M24 33C20 30 19 27 21 25.5C22.4 24.5 23.6 25.2 24 26.2C24.4 25.2 25.6 24.5 27 25.5C29 27 28 30 24 33Z"
        className="fill-primary stroke-none"
      />
    </>
  ),
  // One quiet stem with a closed bud and two leaves.
  sympathy: (
    <>
      <path d="M24 42Q23 28 25 12" className="fill-none" />
      <path d="M25 12C21 9 21 4 25 2C29 4 29 9 25 12Z" className={FILL} />
      <path d="M24 30C18 28 15 24 14 20C19 20 23 24 24 30Z" className="fill-accent" />
      <path d="M24.5 24C30 22 33 18 34 14C29 14 25.5 18 24.5 24Z" className="fill-accent" />
    </>
  ),
  // A heart, for no reason at all.
  "just-because": (
    <>
      <path
        d="M24 39C12 31 8 24 10 18C12 12 20 11 24 18C28 11 36 12 38 18C40 24 36 31 24 39Z"
        className={FILL}
      />
      <path d="M33 16Q35 18 35 21" className="fill-none opacity-60" />
    </>
  ),
};

type OccasionBadgeProps = { slug: OccasionSlug; className?: string };

/** The occasion's drawing in a round white seal. */
export function OccasionBadge({ slug, className }: OccasionBadgeProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="occasion-badge"
      className={cn(
        "grid size-14 place-items-center rounded-full bg-card/95 text-secondary-foreground shadow-soft ring-1 ring-border/60",
        className,
      )}
    >
      <svg
        viewBox="0 0 48 48"
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-9"
      >
        {DRAWINGS[slug]}
      </svg>
    </span>
  );
}
