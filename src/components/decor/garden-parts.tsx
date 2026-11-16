/*
 * Shared palette and simple flower shapes for the garden illustrations (constitution
 * Principle VII: delicate, colorful, simple shapes, no people or faces). Used by the footer's
 * `GardenBorder` and the occasion illustrations (specs/005-shop-discovery research R14), so they
 * share one style. Decorative only: every drawing using these is `aria-hidden`.
 */

export const ROSE = "#d97a9c";
export const BLUSH = "#f2bccb";
export const BUTTER = "#f2d27c";
export const LAVENDER = "#bba6d9";
export const LEAF = "var(--leaf)";
export const SAGE = "#9db898";
export const CREAM = "#fbf6ee";
export const CLAY = "#d9a98c";
export const INK = "var(--foreground)";

type BloomProps = { x: number; y: number; scale?: number };

export function Stem({
  x,
  y,
  height,
  lean = 0,
  base = 120,
}: {
  x: number;
  y: number;
  height: number;
  lean?: number;
  /** Where the stem starts (the ground line). */
  base?: number;
}) {
  return (
    <path
      d={`M${x} ${base} C ${x + lean} ${base - height / 2}, ${x - lean / 2} ${y + height / 4}, ${x} ${y}`}
      stroke={LEAF}
      strokeWidth="1.6"
      strokeLinecap="round"
      fill="none"
    />
  );
}

export function Leaf({
  x,
  y,
  angle,
  length = 16,
  color = SAGE,
}: {
  x: number;
  y: number;
  angle: number;
  length?: number;
  color?: string;
}) {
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

export function Daisy({
  x,
  y,
  scale = 1,
  petal = "#ffffff",
  heart = BUTTER,
}: BloomProps & { petal?: string; heart?: string }) {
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

export function Tulip({ x, y, scale = 1, color = ROSE }: BloomProps & { color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-8 0 C -9 -10, -5 -16, -4 -18 L 0 -11 L 4 -18 C 5 -16, 9 -10, 8 0 C 6 6, -6 6, -8 0 Z" fill={color} />
      <path d="M-2 -1 C -2 -8, 0 -14, 0 -16 C 0 -14, 2 -8, 2 -1 Z" fill="#ffffff" opacity="0.35" />
    </g>
  );
}

export function Bud({ x, y, scale = 1, color = LAVENDER }: BloomProps & { color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="-6" rx="3.4" ry="5.5" fill={color} />
      <ellipse cx="0" cy="-15" rx="2.6" ry="4.2" fill={color} opacity="0.8" />
      <ellipse cx="0" cy="-22" rx="1.8" ry="3" fill={color} opacity="0.6" />
    </g>
  );
}

export function Berry({ x, y, color = BLUSH }: { x: number; y: number; color?: string }) {
  return (
    <g fill={color}>
      <circle cx={x} cy={y} r="3" />
      <circle cx={x + 6} cy={y + 4} r="2.4" />
      <circle cx={x - 5} cy={y + 5} r="2.2" />
    </g>
  );
}

/** A rose seen from above: soft layered circles, no detail. */
export function Rose({ x, y, scale = 1, color = ROSE }: BloomProps & { color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle r="9" fill={color} />
      <circle r="6.4" fill="#ffffff" opacity="0.18" />
      <circle cx="0.8" cy="-0.6" r="4.4" fill={color} />
      <circle cx="0.6" cy="-0.4" r="2.2" fill="#ffffff" opacity="0.25" />
    </g>
  );
}

/** Small scattered petals, e.g. as confetti. */
export function Petal({
  x,
  y,
  angle,
  color = BLUSH,
  size = 4,
}: {
  x: number;
  y: number;
  angle: number;
  color?: string;
  size?: number;
}) {
  return (
    <ellipse
      cx={x}
      cy={y}
      rx={size / 2}
      ry={size}
      fill={color}
      transform={`rotate(${angle} ${x} ${y})`}
    />
  );
}
