import { cn } from "@/lib/utils";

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

/**
 * The petal line (redesign 2026-11-25): five petals drawn as one unbroken stroke, a rose curve
 * r = cos(5θ) with rounded petals, traced once round. Computed once; two decimals are plenty
 * at icon sizes.
 */
const PETAL_LINE = (() => {
  const steps = 180;
  const points: string[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const angle = (Math.PI * i) / steps;
    // The square root rounds the petals out; a plain rose curve reads as a thin star when small.
    const wave = Math.cos(5 * angle);
    const radius = 9.4 * Math.sign(wave) * Math.sqrt(Math.abs(wave));
    // Turned so one petal points straight up.
    const x = radius * Math.sin(angle);
    const y = -radius * Math.cos(angle);
    points.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
})();

/**
 * The brand mark (the logo, the seal, small ornaments): the petal line with a dot at its heart,
 * the "zahra" (flower) of the name. Decorative; the store name is always given as text with it.
 */
export function BloomMark({ className }: MarkProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="-11 -11 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth={0.8}
      strokeLinejoin="round"
      className={className}
    >
      <path d={PETAL_LINE} fill="currentColor" fillOpacity={0.1} />
      <circle r={1.3} fill="currentColor" stroke="none" />
    </svg>
  );
}
