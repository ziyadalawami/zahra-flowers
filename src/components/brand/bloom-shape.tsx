import { BLOOM_VIEW_BOX, type BloomFrame } from "@/lib/brand/bloom-geometry";

type BloomShapeProps = {
  frame: BloomFrame;
  /** A unique, CSS-safe prefix for the masks (from `useId`). */
  idBase: string;
  className?: string;
};

const [VB_X, VB_Y, VB_SIZE] = BLOOM_VIEW_BOX.split(" ").map(Number);

/**
 * Draws one frame of the bloom mark. Each part is masked by the petals drawn after it, so the far
 * petals and the stem hide behind the near ones on any ground (cream, the rose wax seal, a photo)
 * while the petals keep their faint see-through fill; the heart sits on top. Decorative; used by
 * `BloomMark` and the header's `AnimatedBloomMark`.
 */
export function BloomShape({ frame, idBase, className }: BloomShapeProps) {
  const petals = [...frame.back, ...frame.front];
  // Draw order: stem, far petals, near petals, then the heart, which faces the eye once the flower
  // is open. `coveredBy` lists the petals that lie over each part.
  const parts = [
    { key: "stem", coveredBy: petals },
    ...frame.back.map((petal, index) => ({ key: `back-${index}`, coveredBy: petals.slice(index + 1) })),
    ...frame.front.map((petal, index) => ({ key: `front-${index}`, coveredBy: frame.front.slice(index + 1) })),
  ];
  const maskOf = (key: string) => {
    const part = parts.find((candidate) => candidate.key === key);
    return part && part.coveredBy.length > 0 ? `url(#${idBase}-${key})` : undefined;
  };

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox={BLOOM_VIEW_BOX}
      fill="none"
      stroke="currentColor"
      strokeWidth={0.7}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={className}
    >
      <defs>
        {parts
          .filter((part) => part.coveredBy.length > 0)
          .map((part) => (
            <mask
              key={part.key}
              id={`${idBase}-${part.key}`}
              maskUnits="userSpaceOnUse"
              x={VB_X}
              y={VB_Y}
              width={VB_SIZE}
              height={VB_SIZE}
            >
              <rect x={VB_X} y={VB_Y} width={VB_SIZE} height={VB_SIZE} fill="white" stroke="none" />
              {part.coveredBy.map((petal, index) => (
                <path key={index} d={petal.d} fill="black" stroke="none" />
              ))}
            </mask>
          ))}
      </defs>
      <path d={frame.stem} mask={maskOf("stem")} />
      {frame.back.map((petal, index) => (
        <path key={`back-${index}`} d={petal.d} fill="currentColor" fillOpacity={0.1} mask={maskOf(`back-${index}`)} />
      ))}
      {frame.front.map((petal, index) => (
        <path key={`front-${index}`} d={petal.d} fill="currentColor" fillOpacity={0.1} mask={maskOf(`front-${index}`)} />
      ))}
      {frame.heart.opacity > 0 ? (
        <circle
          cx={frame.heart.cx}
          cy={frame.heart.cy}
          r={frame.heart.r}
          fill="currentColor"
          stroke="none"
          opacity={frame.heart.opacity}
        />
      ) : null}
    </svg>
  );
}

/** `useId` values contain characters that `url(#…)` can't take as they are. */
export function maskIdBase(id: string): string {
  return `bloom${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}
