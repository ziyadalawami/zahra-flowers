import { BLUSH, BUTTER, Berry, CREAM, Daisy, LAVENDER, Leaf, Stem } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

/** A baby's rattle among small blossoms. */
export function NewBabyIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <Stem x={122} y={66} height={44} lean={6} base={110} />
      <Leaf x={128} y={92} angle={35} />
      <Daisy x={122} y={64} scale={0.9} petal={CREAM} />
      <Stem x={136} y={84} height={26} lean={-3} base={110} />
      <Daisy x={136} y={82} scale={0.6} petal={BLUSH} />

      <Stem x={30} y={86} height={24} base={110} />
      <Berry x={30} y={84} color={LAVENDER} />

      <g transform="rotate(-30 74 62)">
        <rect x="70" y="72" width="8" height="34" rx="4" fill={BUTTER} />
        <circle cx="74" cy="110" r="6" fill="none" stroke={BUTTER} strokeWidth="3" />
        <circle cx="74" cy="50" r="22" fill={BLUSH} />
        <ellipse cx="74" cy="50" rx="22" ry="6" fill={CREAM} opacity="0.85" />
        <circle cx="74" cy="50" r="22" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.6" />
        <circle cx="74" cy="26" r="3" fill={BUTTER} />
      </g>
    </OccasionFrame>
  );
}
