import { BLUSH, Bud, CLAY, CREAM, Daisy, LAVENDER, Leaf, Stem } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

/** A cup of tea with a sprig of flowers beside it. */
export function GetWellSoonIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <Stem x={34} y={58} height={46} lean={-6} base={104} />
      <Leaf x={28} y={82} angle={-40} />
      <Bud x={34} y={62} color={LAVENDER} />

      <path d="M88 42 C 84 34, 92 30, 88 22" fill="none" stroke={LAVENDER} strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
      <path d="M100 44 C 96 36, 104 32, 100 24" fill="none" stroke={LAVENDER} strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />

      <ellipse cx="92" cy="102" rx="40" ry="7" fill={CREAM} stroke={CLAY} strokeWidth="1.4" />
      <circle cx="124" cy="72" r="9" fill="none" stroke={CLAY} strokeWidth="3" />
      <path d="M62 52 H122 C 122 78, 108 98, 92 98 C 76 98, 62 78, 62 52 Z" fill={CREAM} stroke={CLAY} strokeWidth="1.4" />
      <Daisy x={92} y={74} scale={0.7} petal={BLUSH} />
    </OccasionFrame>
  );
}
