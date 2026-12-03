import { useId } from "react";
import { bloomFrame } from "@/lib/brand/bloom-geometry";
import { cn } from "@/lib/utils";
import { BloomShape, maskIdBase } from "./bloom-shape";

type MarkProps = { className?: string };

/** A leaf pointing along +x from the origin, with a fine centre vein. */
function Leaf({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <path d="M0 0C6 -6.2 15 -6.6 22 -1.2C15 4.4 6 5 0 0Z" fill="currentColor" fillOpacity={0.08} />
      <path d="M2 -.2Q11 -1.6 19 -1.2" strokeWidth={0.55} />
    </g>
  );
}

function Bud({ transform }: { transform: string }) {
  return (
    <path
      transform={transform}
      d="M0 0C-2.4 -3 -2.2 -6.8 0 -9C2.2 -6.8 2.4 -3 0 0Z"
      fill="currentColor"
      fillOpacity={0.1}
    />
  );
}

const PETAL_ANGLES = [0, 72, 144, 216, 288] as const;

/** Five open petals around a filled centre: the "zahra" (flower) of the name. */
function Bloom({ transform }: { transform?: string }) {
  return (
    <g transform={transform}>
      <g fill="currentColor" fillOpacity={0.1}>
        {PETAL_ANGLES.map((angle) => (
          <ellipse key={angle} cy={-5.2} rx={2.7} ry={4.7} transform={`rotate(${angle})`} />
        ))}
      </g>
      <circle r={1.5} fill="currentColor" stroke="none" />
    </g>
  );
}

/**
 * The brand's line-drawn sprig: an arching branch with alternate leaves, two buds and one open
 * flower, drawn in `currentColor` with hairline strokes (design/references/logo.PNG). It is
 * decorative everywhere; the store name is always given as text next to it. Mirrored in RTL so
 * the branch grows toward the reading direction.
 */
export function SprigMark({ className }: MarkProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="-4 4 120 50"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("rtl:-scale-x-100", className)}
    >
      <path d="M4 50C26 43 48 33 70 26C80 23 88 21.5 96 21" />
      <Leaf transform="translate(14 46.8) rotate(-128)" />
      <Leaf transform="translate(24 43.6) rotate(18)" />
      <Leaf transform="translate(37 38.6) rotate(-120) scale(.94)" />
      <Leaf transform="translate(49 34) rotate(20) scale(.88)" />
      <Leaf transform="translate(61 29.4) rotate(-112) scale(.78)" />
      <path d="M72 25.4Q72 18 75 12.5" />
      <Bud transform="translate(75 12.5) rotate(22)" />
      <path d="M82 23Q88 28 93 29" />
      <Bud transform="translate(93 29) rotate(100) scale(.8)" />
      <Bloom transform="translate(101 19.5) rotate(10)" />
    </svg>
  );
}

const OPEN_FRAME = bloomFrame(1);

/**
 * The brand mark (the logo, the seal, small ornaments; logo round 2026-12-03): a five-petal flower
 * seen from the side and a little above, fully open, the "zahra" (flower) of the name. Drawn from
 * `bloom-geometry.ts`; the header's logo uses `AnimatedBloomMark`, which opens on hover. Decorative;
 * the store name is always given as text with it.
 */
export function BloomMark({ className }: MarkProps) {
  const idBase = maskIdBase(useId());
  return <BloomShape frame={OPEN_FRAME} idBase={idBase} className={className} />;
}
