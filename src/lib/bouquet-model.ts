/**
 * The turnable bouquet on the home page (design polish 2026-11-19): a hand-tied bouquet built
 * from flat flower drawings placed in 3D on a low dome, then projected onto a 2D SVG. Turning it
 * only changes one angle, so it needs no 3D library: every frame is a few dozen sines and a
 * sort. Pure and deterministic, so the server renders exactly the frame the browser starts on.
 */

export type BloomKind = "rose" | "ranunculus" | "peony" | "anemone" | "waxflower" | "leaf";

export type BouquetPiece = {
  id: string;
  kind: BloomKind;
  /** Position on the dome, in model units (x right, y up, z toward the viewer). */
  x: number;
  y: number;
  z: number;
  /** Radius of the drawing, in model units. */
  size: number;
  /** A fixed twist of the drawing in degrees, so repeated flowers don't look stamped. */
  twist: number;
};

export type ProjectedPiece = {
  piece: BouquetPiece;
  /** Centre on the SVG canvas. */
  cx: number;
  cy: number;
  /** Distance toward the viewer after turning; larger is nearer. Pieces are drawn far to near. */
  depth: number;
  /** Size on the canvas after perspective. */
  radius: number;
  /** How squashed the flower's face looks (1 = facing the viewer), and along which angle. */
  squash: number;
  squashAngle: number;
};

/** The SVG canvas the bouquet is drawn on. */
export const BOUQUET_VIEWBOX = { width: 400, height: 500 } as const;

/** Where the stems meet (the tie), and the dome's centre, on the canvas. */
export const TIE_POINT = { x: 200, y: 352 } as const;
const DOME_CENTRE = { x: 200, y: 186 } as const;

const DOME_RADIUS = 112;
/** The dome is lower than it is wide, like a real posy. */
const DOME_HEIGHT = 0.82;
/** The camera looks down a little, so the top of the bouquet shows. */
const PITCH = 0.32;
const FOCAL = 900;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Rounds to two decimals so server and browser print identical attributes. */
function round(value: number): number {
  return Math.round(value * 100) / 100;
}

const BLOOM_PATTERN: readonly BloomKind[] = [
  "peony",
  "rose",
  "ranunculus",
  "waxflower",
  "rose",
  "anemone",
  "ranunculus",
  "rose",
  "waxflower",
  "peony",
  "anemone",
  "ranunculus",
];

const BLOOM_SIZE: Record<BloomKind, number> = {
  peony: 38,
  rose: 31,
  ranunculus: 28,
  anemone: 27,
  waxflower: 19,
  leaf: 40,
};

/** Builds the bouquet: flowers spread evenly over the dome, with greenery around its rim. */
export function buildBouquet(bloomCount = 32, leafCount = 12): BouquetPiece[] {
  const pieces: BouquetPiece[] = [];
  const maxPolar = (90 * Math.PI) / 180;
  for (let i = 0; i < bloomCount; i += 1) {
    // Even spacing over a spherical cap (a Fibonacci spiral).
    const t = (i + 0.5) / bloomCount;
    const polar = Math.acos(1 - t * (1 - Math.cos(maxPolar)));
    const azimuth = i * GOLDEN_ANGLE;
    const kind = BLOOM_PATTERN[i % BLOOM_PATTERN.length];
    pieces.push({
      id: `bloom-${i}`,
      kind,
      x: round(DOME_RADIUS * Math.sin(polar) * Math.cos(azimuth)),
      y: round(DOME_RADIUS * DOME_HEIGHT * Math.cos(polar)),
      z: round(DOME_RADIUS * Math.sin(polar) * Math.sin(azimuth)),
      size: BLOOM_SIZE[kind] * (1 - 0.12 * ((i * 7) % 3) / 2),
      twist: (i * 47) % 360,
    });
  }
  for (let i = 0; i < leafCount; i += 1) {
    const azimuth = (i / leafCount) * Math.PI * 2 + 0.2;
    const reach = DOME_RADIUS * (0.98 + 0.08 * (i % 2));
    pieces.push({
      id: `leaf-${i}`,
      kind: "leaf",
      x: round(reach * Math.cos(azimuth)),
      y: round(4 - 9 * (i % 3)),
      z: round(reach * Math.sin(azimuth)),
      size: BLOOM_SIZE.leaf * (i % 3 === 0 ? 1.15 : 1),
      twist: 0,
    });
  }
  return pieces;
}

/**
 * Turns the bouquet by `angle` radians around its stems and projects every piece onto the
 * canvas, sorted far to near so nearer flowers cover the ones behind them.
 */
export function projectBouquet(pieces: readonly BouquetPiece[], angle: number): ProjectedPiece[] {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const cosP = Math.cos(PITCH);
  const sinP = Math.sin(PITCH);

  const projected = pieces.map((piece): ProjectedPiece => {
    // Turn around the vertical axis, then tilt toward the camera.
    const x1 = piece.x * cosA + piece.z * sinA;
    const z1 = -piece.x * sinA + piece.z * cosA;
    const y2 = piece.y * cosP - z1 * sinP;
    const z2 = piece.y * sinP + z1 * cosP;
    const scale = FOCAL / (FOCAL - z2);

    // The flower faces outward from the dome's centre (leaves lie along it instead).
    const length = Math.hypot(x1, piece.y / DOME_HEIGHT, z1) || 1;
    const nx = x1 / length;
    const ny = piece.y / DOME_HEIGHT / length;
    const nz = z1 / length;
    const facing = ny * sinP + nz * cosP;
    const screenX = nx;
    const screenY = -(ny * cosP - nz * sinP);

    return {
      piece,
      cx: round(DOME_CENTRE.x + x1 * scale),
      cy: round(DOME_CENTRE.y - y2 * scale),
      depth: round(z2),
      radius: round(piece.size * scale),
      squash: round(Math.max(0.42, Math.abs(facing))),
      squashAngle: round((Math.atan2(screenY, screenX) * 180) / Math.PI),
    };
  });

  return projected.sort((a, b) => a.depth - b.depth || a.piece.id.localeCompare(b.piece.id));
}

/** A whole turn, for keeping the angle within one revolution. */
export const FULL_TURN = Math.PI * 2;

/** The angle in whole degrees from 0 to 359, for the turn slider. */
export function angleToDegrees(angle: number): number {
  const degrees = Math.round((angle * 180) / Math.PI) % 360;
  return degrees < 0 ? degrees + 360 : degrees;
}
