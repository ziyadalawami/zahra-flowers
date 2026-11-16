import { BUTTER, Daisy, INK, LAVENDER, Leaf, ROSE, Stem, Tulip } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

/** A mortarboard resting above a small bouquet. */
export function GraduationIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <Stem x={62} y={72} height={40} lean={-6} base={112} />
      <Stem x={80} y={64} height={48} base={112} />
      <Stem x={98} y={72} height={40} lean={6} base={112} />
      <Leaf x={68} y={98} angle={-35} />
      <Leaf x={92} y={98} angle={35} />
      <Tulip x={62} y={74} color={ROSE} />
      <Daisy x={80} y={62} />
      <Tulip x={98} y={74} color={LAVENDER} />

      <path d="M66 36 L94 36 L92 48 C 86 52, 74 52, 68 48 Z" fill={INK} opacity="0.7" />
      <path d="M44 32 L80 18 L116 32 L80 46 Z" fill={INK} opacity="0.85" />
      <path d="M80 32 L106 36 L106 52" fill="none" stroke={BUTTER} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="106" cy="54" r="2.6" fill={BUTTER} />
      <circle cx="80" cy="32" r="1.8" fill={BUTTER} />
    </OccasionFrame>
  );
}
