import { BLUSH, BUTTER, Bud, CLAY, Daisy, LAVENDER, Leaf, Stem } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

/** A daisy growing in a small clay pot. */
export function JustBecauseIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <Stem x={80} y={36} height={52} lean={6} base={86} />
      <Stem x={96} y={58} height={28} lean={-4} base={86} />
      <Leaf x={72} y={70} angle={-35} length={18} />
      <Leaf x={89} y={76} angle={30} />
      <Daisy x={80} y={36} scale={1.5} heart={BUTTER} />
      <Bud x={96} y={62} color={LAVENDER} scale={0.8} />

      <rect x="54" y="84" width="52" height="8" rx="2" fill={CLAY} />
      <path d="M58 92 H102 L97 114 H63 Z" fill={CLAY} opacity="0.85" />
      <path d="M62 100 H98" stroke={BLUSH} strokeWidth="1.4" opacity="0.7" />
    </OccasionFrame>
  );
}
