/**
 * Small flower drawings shared by the home page's illustrations (the turnable bouquet and the
 * "how your bouquet comes together" steps). Hairline strokes and soft fills from the theme, in
 * the same hand as the logo's sprig; no people, hands or faces (constitution VII). Each drawing
 * is centred on the origin at radius 10, so callers place it with `translate`/`scale`.
 */

export type FlowerKind = "rose" | "ranunculus" | "peony" | "anemone" | "waxflower";

/** Opaque mixes of the theme colours, so nearer flowers fully hide the ones behind them. */
export const INK = "stroke-secondary-foreground";
export const PETAL_LIGHT = "fill-[color-mix(in_srgb,var(--secondary)_70%,var(--card))]";
export const PETAL_BLUSH = "fill-secondary";
export const PETAL_ROSE = "fill-[color-mix(in_srgb,var(--primary)_32%,var(--card))]";
export const PETAL_DEEP = "fill-[color-mix(in_srgb,var(--primary)_58%,var(--card))]";
export const LEAF_FILL = "fill-[color-mix(in_srgb,var(--leaf)_45%,var(--accent))]";
export const LEAF_DARK = "fill-[color-mix(in_srgb,var(--leaf)_75%,var(--accent))]";

/** A closed wavy circle, for ruffled petals. */
function scallopPath(radius: number, lobes: number, depth: number): string {
  const points: string[] = [];
  for (let i = 0; i <= lobes * 4; i += 1) {
    const angle = (i / (lobes * 4)) * Math.PI * 2;
    const r = radius - depth * Math.abs(Math.cos((angle * lobes) / 2));
    points.push(`${(r * Math.cos(angle)).toFixed(2)} ${(r * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
}

const PEONY_OUTLINE = scallopPath(10, 10, 1.2);
const PEONY_INNER = scallopPath(6.2, 7, 0.9);

/** One open flower, face on. */
export function FlowerFace({ kind }: { kind: FlowerKind }) {
  switch (kind) {
    case "rose":
      return (
        <>
          <circle r={10} className={PETAL_ROSE} />
          <circle r={5.6} className={PETAL_DEEP} />
          <path d="M-8.4 1.6A8.6 8.6 0 0 1 3.4 -7.8M8.2 -2.4A8.6 8.6 0 0 1 -1.4 8.4" className="fill-none" />
          <path d="M-3.6 1.4A3.8 3.8 0 0 1 2.6 -3M3.4 1.2A3.4 3.4 0 0 1 -1.6 3.6" className="fill-none" />
        </>
      );
    case "ranunculus":
      return (
        <>
          <circle r={10} className={PETAL_LIGHT} />
          <circle r={7.2} className={PETAL_BLUSH} />
          <circle r={4.6} className={PETAL_ROSE} />
          <circle r={2.2} className={PETAL_DEEP} />
        </>
      );
    case "peony":
      return (
        <>
          <path d={PEONY_OUTLINE} className={PETAL_BLUSH} />
          <path d={PEONY_INNER} className={PETAL_LIGHT} />
          <circle r={2.4} className={PETAL_ROSE} />
        </>
      );
    case "anemone":
      return (
        <>
          {[0, 60, 120, 180, 240, 300].map((turn) => (
            <ellipse key={turn} cy={-5.2} rx={4.4} ry={5.2} transform={`rotate(${turn})`} className="fill-card" />
          ))}
          <circle r={2.8} className="fill-foreground stroke-none" />
        </>
      );
    case "waxflower":
      return (
        <>
          {[0, 72, 144, 216, 288].map((turn) => (
            <circle key={turn} cy={-5} r={4.4} transform={`rotate(${turn})`} className="fill-card" />
          ))}
          <circle r={1.8} className="fill-primary stroke-none" />
        </>
      );
  }
}

/** A sprig of round eucalyptus leaves pointing along +x, ten units long. */
export function EucalyptusSprig() {
  return (
    <>
      <path d="M0 0Q5 -.6 10 .4" className="fill-none" />
      <ellipse cx={3} cy={-1.9} rx={1.9} ry={1.6} className={LEAF_FILL} />
      <ellipse cx={3.8} cy={1.7} rx={1.8} ry={1.5} className={LEAF_FILL} />
      <ellipse cx={6.6} cy={-1.6} rx={1.6} ry={1.4} className={LEAF_FILL} />
      <ellipse cx={7.4} cy={1.6} rx={1.5} ry={1.3} className={LEAF_FILL} />
      <ellipse cx={10} cy={0.3} rx={1.3} ry={1.1} className={LEAF_FILL} />
    </>
  );
}

/** A tulip seen from the side, its cup opening upward, ten units tall above the origin. */
export function TulipSide() {
  return (
    <>
      <path d="M-6 -1C-7.5 -7 -6 -11 -3.5 -10.5L0 -7.5L3.5 -10.5C6 -11 7.5 -7 6 -1C4 2 -4 2 -6 -1Z" className={PETAL_DEEP} />
      <path d="M-2.6 -9.4C-1 -11.4 1 -11.4 2.6 -9.4L0 -2Z" className={PETAL_ROSE} />
    </>
  );
}

/** A closed bud pointing up from the origin. */
export function Bud() {
  return <path d="M0 0C-3 -3 -2.6 -7.6 0 -10C2.6 -7.6 3 -3 0 0Z" className={PETAL_ROSE} />;
}

/** A long, slender leaf from the origin along +x, ten units long. */
export function LeafBlade() {
  return (
    <>
      <path d="M0 0C3 -2.6 7 -2.6 10 0C7 2.2 3 2.2 0 0Z" className={LEAF_FILL} />
      <path d="M.8 0Q5 -.4 9 0" className="fill-none" />
    </>
  );
}

type PlaceProps = { x: number; y: number; size?: number; rotate?: number; children: React.ReactNode };

/** Places a drawing made at radius 10 on a canvas: `size` is its radius there. */
export function Place({ x, y, size = 10, rotate = 0, children }: PlaceProps) {
  const scale = size / 10;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} strokeWidth={1 / scale}>
      {children}
    </g>
  );
}
