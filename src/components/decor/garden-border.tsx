import { cn } from "@/lib/utils";

/*
 * A delicate meadow of flowers drawn from simple shapes (constitution Principle VII, FR-008):
 * no people, no faces, no detailed features. Purely decorative, so hidden from assistive tech.
 * It mirrors in RTL so the taller blooms sit at the reading start in both languages.
 */

const ROSE = "#d97a9c";
const BLUSH = "#f2bccb";
const BUTTER = "#f2d27c";
const LAVENDER = "#bba6d9";
const LEAF = "var(--leaf)";
const SAGE = "#9db898";

type BloomProps = { x: number; y: number; scale?: number };

function Stem({ x, y, height, lean = 0 }: { x: number; y: number; height: number; lean?: number }) {
  return (
    <path
      d={`M${x} 120 C ${x + lean} ${120 - height / 2}, ${x - lean / 2} ${y + height / 4}, ${x} ${y}`}
      stroke={LEAF}
      strokeWidth="1.6"
      strokeLinecap="round"
      fill="none"
    />
  );
}

function Leaf({ x, y, angle, length = 16, color = SAGE }: { x: number; y: number; angle: number; length?: number; color?: string }) {
  return (
    <ellipse
      cx={x}
      cy={y}
      rx={length / 2}
      ry={length / 5}
      fill={color}
      transform={`rotate(${angle} ${x} ${y})`}
    />
  );
}

function Daisy({ x, y, scale = 1, petal = "#ffffff", heart = BUTTER }: BloomProps & { petal?: string; heart?: string }) {
  const petals = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {petals.map((angle) => (
        <ellipse key={angle} cx="0" cy="-7" rx="3.2" ry="6.5" fill={petal} transform={`rotate(${angle})`} />
      ))}
      <circle r="3.6" fill={heart} />
    </g>
  );
}

function Tulip({ x, y, scale = 1, color = ROSE }: BloomProps & { color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-8 0 C -9 -10, -5 -16, -4 -18 L 0 -11 L 4 -18 C 5 -16, 9 -10, 8 0 C 6 6, -6 6, -8 0 Z" fill={color} />
      <path d="M-2 -1 C -2 -8, 0 -14, 0 -16 C 0 -14, 2 -8, 2 -1 Z" fill="#ffffff" opacity="0.35" />
    </g>
  );
}

function Bud({ x, y, scale = 1, color = LAVENDER }: BloomProps & { color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="-6" rx="3.4" ry="5.5" fill={color} />
      <ellipse cx="0" cy="-15" rx="2.6" ry="4.2" fill={color} opacity="0.8" />
      <ellipse cx="0" cy="-22" rx="1.8" ry="3" fill={color} opacity="0.6" />
    </g>
  );
}

function Berry({ x, y, color = BLUSH }: { x: number; y: number; color?: string }) {
  return (
    <g fill={color}>
      <circle cx={x} cy={y} r="3" />
      <circle cx={x + 6} cy={y + 4} r="2.4" />
      <circle cx={x - 5} cy={y + 5} r="2.2" />
    </g>
  );
}

/** One 600-unit-wide stretch of meadow; drawn twice so the border spans wide screens. */
function Meadow({ offset }: { offset: number }) {
  return (
    <g transform={`translate(${offset} 0)`}>
      <Stem x={40} y={58} height={62} lean={6} />
      <Leaf x={34} y={92} angle={-35} />
      <Tulip x={40} y={58} />

      <Stem x={92} y={80} height={40} lean={-4} />
      <Daisy x={92} y={76} scale={0.9} />

      <Stem x={138} y={44} height={76} lean={8} />
      <Leaf x={146} y={88} angle={30} length={18} />
      <Bud x={138} y={48} />

      <Stem x={190} y={70} height={50} />
      <Berry x={190} y={68} />

      <Stem x={236} y={50} height={70} lean={-6} />
      <Leaf x={228} y={96} angle={-30} />
      <Daisy x={236} y={48} scale={1.1} petal={BLUSH} heart={BUTTER} />

      <Stem x={290} y={78} height={42} lean={4} />
      <Tulip x={290} y={78} scale={0.8} color={BUTTER} />

      <Stem x={338} y={40} height={80} lean={-8} />
      <Leaf x={346} y={84} angle={35} length={18} />
      <Tulip x={338} y={40} scale={1.1} color={BLUSH} />

      <Stem x={392} y={72} height={48} />
      <Bud x={392} y={74} scale={0.8} color={ROSE} />

      <Stem x={440} y={56} height={64} lean={6} />
      <Leaf x={432} y={94} angle={-35} />
      <Daisy x={440} y={54} />

      <Stem x={492} y={82} height={38} lean={-3} />
      <Berry x={492} y={80} color={LAVENDER} />

      <Stem x={544} y={48} height={72} lean={7} />
      <Leaf x={552} y={90} angle={30} />
      <Tulip x={544} y={48} color={ROSE} />

      <Leaf x={70} y={112} angle={-15} length={22} color={LEAF} />
      <Leaf x={262} y={112} angle={18} length={22} color={LEAF} />
      <Leaf x={470} y={113} angle={-12} length={22} color={LEAF} />
    </g>
  );
}

export function GardenBorder({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 1200 120"
      preserveAspectRatio="xMidYMax slice"
      className={cn("block h-20 w-full rtl:-scale-x-100 sm:h-24", className)}
    >
      <Meadow offset={0} />
      <Meadow offset={600} />
    </svg>
  );
}
