import { BLUSH, BUTTER, LEAF, Leaf, ROSE, Rose, Stem } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

/**
 * Two linked rings with roses on either side. A temporary drawing carried over from the former
 * "anniversary" occasion; a new-home illustration will replace it.
 */
export function NewHomeIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <Stem x={38} y={52} height={56} lean={-8} base={108} />
      <Leaf x={32} y={84} angle={-40} />
      <Rose x={38} y={50} scale={1.1} color={BLUSH} />

      <Stem x={124} y={44} height={64} lean={8} base={108} />
      <Leaf x={131} y={80} angle={35} length={18} />
      <Rose x={124} y={42} scale={1.25} color={ROSE} />

      <circle cx="70" cy="66" r="17" fill="none" stroke={BUTTER} strokeWidth="4" />
      <circle cx="92" cy="66" r="17" fill="none" stroke={BUTTER} strokeWidth="4" />
      <circle cx="70" cy="66" r="17" fill="none" stroke="#ffffff" strokeWidth="1" opacity="0.5" />

      <Leaf x={58} y={108} angle={-12} length={24} color={LEAF} />
      <Leaf x={104} y={108} angle={14} length={24} color={LEAF} />
    </OccasionFrame>
  );
}
