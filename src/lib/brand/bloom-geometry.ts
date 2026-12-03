/**
 * The bloom mark's drawing (logo round 2026-12-03, option 2 "five petals, tilted"): five rounded
 * petals in 3D, seen from the side and a little above and turned slightly, on a short stem. One
 * number, `progress`, sets how far the flower is open: `BLOOM_REST` is the bud just parting (the
 * header logo at rest), 1 is fully open (the mark everywhere else: footer, seal, emails, icons).
 *
 * Pure, so the site, the email logo and the icon scripts draw exactly the same flower. Coordinates
 * are in the mark's own units; `BLOOM_VIEW_BOX` fits every stage of the opening.
 */

/** The header logo at rest: a bud just starting to part. */
export const BLOOM_REST = 0.12;

const ELEVATION = 42; // degrees the eye sits above the flower
const ROLL = -10; // degrees the whole drawing is turned
const LIFT = 1.2; // moves the drawing down so the stem fits
const PETALS = 5;
const PETAL_LENGTH = 9.2;
const PETAL_WIDTH = 3.7;
const CLOSED_TILT = 14; // degrees from upright when closed
const OPEN_TILT = 80;
const STEM = { length: 4.5, bend: 1 } as const;
const HEART = { radius: 1.35, height: 0.6 } as const;

type Vec3 = readonly [number, number, number];
type Point = { x: number; y: number };

export type BloomPetal = { d: string; front: boolean };
export type BloomFrame = {
  stem: string;
  /** Petals in drawing order: far ones first, then near ones; the heart goes on top. */
  back: readonly BloomPetal[];
  front: readonly BloomPetal[];
  heart: { cx: number; cy: number; r: number; opacity: number };
};

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const n = (value: number) => (Math.abs(value) < 0.005 ? "0" : value.toFixed(2));

function project([x, y, z]: Vec3): Point {
  const e = rad(ELEVATION);
  const r = rad(ROLL);
  const sx = x;
  const sy = -y * Math.cos(e) + z * Math.sin(e);
  return { x: sx * Math.cos(r) - sy * Math.sin(r), y: sx * Math.sin(r) + sy * Math.cos(r) + LIFT };
}

/** Unit direction of a petal at compass angle `a`, tilted `t` from upright (y is up, z toward the eye). */
function direction(a: number, t: number): Vec3 {
  return [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
}

/** A smooth closed outline through the points (Catmull-Rom as cubic Béziers). */
function smoothClosed(points: readonly Point[]): string {
  const count = points.length;
  let d = `M${n(points[0].x)} ${n(points[0].y)}`;
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    d += `C${n(p1.x + (p2.x - p0.x) / 6)} ${n(p1.y + (p2.y - p0.y) / 6)} ${n(p2.x - (p3.x - p1.x) / 6)} ${n(p2.y - (p3.y - p1.y) / 6)} ${n(p2.x)} ${n(p2.y)}`;
  }
  return `${d}Z`;
}

function petalPoints(index: number, progress: number): { points: Point[]; front: boolean } {
  const a = rad(90 + (360 / PETALS) * index);
  const t = rad(lerp(CLOSED_TILT, OPEN_TILT, progress));
  const at = (length: number, bendShare: number): Vec3 =>
    direction(a, t * bendShare).map((v) => v * PETAL_LENGTH * length) as unknown as Vec3;
  const across: Vec3 = [-Math.sin(a), 0, Math.cos(a)];
  const side = (point: Vec3, amount: number): Vec3 => [
    point[0] + across[0] * amount,
    point[1] + across[1] * amount,
    point[2] + across[2] * amount,
  ];
  const width = PETAL_WIDTH * lerp(0.92, 1.05, progress);
  const neck = at(0.12, 0.2);
  const middle = at(0.52, 0.55);
  const shoulder = at(0.84, 0.85);
  const outline: Vec3[] = [
    [0, 0, 0],
    side(neck, 0.5),
    side(middle, width),
    side(shoulder, width * 0.7),
    at(1, 1),
    side(shoulder, -width * 0.7),
    side(middle, -width),
    side(neck, -0.5),
  ];
  // The petal's side of the flower decides its place in the drawing order, so no petal ever jumps
  // in front of another while the flower opens.
  return { points: outline.map(project), front: Math.sin(a) >= 0 };
}

/** The flower at `progress` (0 closed, 1 open). */
export function bloomFrame(progress: number): BloomFrame {
  const p = clamp01(progress);
  const petals = Array.from({ length: PETALS }, (_, index) => ({ index, ...petalPoints(index, p) }));
  const byDepth = (x: { index: number }, y: { index: number }) =>
    Math.sin(rad(90 + (360 / PETALS) * x.index)) - Math.sin(rad(90 + (360 / PETALS) * y.index));
  const toPetal = (petal: { points: Point[]; front: boolean }): BloomPetal => ({ d: smoothClosed(petal.points), front: petal.front });

  const base = project([0, 0, 0]);
  const end = { x: base.x + STEM.bend * 0.6, y: base.y + STEM.length };
  const heart = project([0, HEART.height, 0]);
  return {
    stem: `M${n(base.x)} ${n(base.y)}Q${n(base.x + STEM.bend)} ${n(base.y + STEM.length * 0.5)} ${n(end.x)} ${n(end.y)}`,
    back: petals.filter((petal) => !petal.front).sort(byDepth).map(toPetal),
    front: petals.filter((petal) => petal.front).sort(byDepth).map(toPetal),
    heart: {
      cx: Number(n(heart.x)),
      cy: Number(n(heart.y)),
      r: HEART.radius,
      // The heart shows only once the petals have opened past halfway.
      opacity: Number(clamp01((p - 0.55) / 0.4).toFixed(2)),
    },
  };
}

/** A square view box around every stage of the opening, with room for the line. */
export const BLOOM_VIEW_BOX: string = (() => {
  const points: Point[] = [];
  for (let step = 0; step <= 20; step += 1) {
    const progress = step / 20;
    for (let index = 0; index < PETALS; index += 1) points.push(...petalPoints(index, progress).points);
  }
  const base = project([0, 0, 0]);
  points.push(base, { x: base.x + STEM.bend, y: base.y + STEM.length });
  const heart = project([0, HEART.height, 0]);
  points.push({ x: heart.x - HEART.radius, y: heart.y - HEART.radius }, { x: heart.x + HEART.radius, y: heart.y + HEART.radius });
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const pad = 1;
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + pad * 2;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return `${n(cx - size / 2)} ${n(cy - size / 2)} ${n(size)} ${n(size)}`;
})();

/** Eases the opening like the site's `--ease-photo`, cubic-bezier(0.33, 1, 0.68, 1) (an ease-out cubic). */
export function easeBloom(t: number): number {
  return 1 - (1 - clamp01(t)) ** 3;
}

/** Opening takes 900 ms and closing 700 ms, for the full way (slow decor motion, no bounce). */
export const BLOOM_OPEN_MS = 900;
export const BLOOM_CLOSE_MS = 700;
