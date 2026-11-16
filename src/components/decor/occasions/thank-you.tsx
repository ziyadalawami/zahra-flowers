import { BLUSH, BUTTER, Bud, Daisy, LAVENDER, LEAF, Leaf, ROSE, Rose, Tulip } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

/** A small posy tied with a ribbon bow. */
export function ThankYouIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <g stroke={LEAF} strokeWidth="1.6" strokeLinecap="round" fill="none">
        <path d="M80 112 C 78 96, 66 72, 60 54" />
        <path d="M80 112 C 80 90, 80 64, 80 42" />
        <path d="M80 112 C 82 96, 94 72, 102 52" />
        <path d="M80 112 C 76 100, 56 84, 48 72" />
        <path d="M80 112 C 84 100, 104 86, 114 76" />
      </g>
      <Leaf x={58} y={80} angle={-40} />
      <Leaf x={102} y={80} angle={40} />
      <Rose x={60} y={52} color={ROSE} />
      <Daisy x={80} y={40} />
      <Tulip x={102} y={54} color={BUTTER} />
      <Bud x={48} y={76} color={LAVENDER} scale={0.8} />
      <Bud x={114} y={80} color={BLUSH} scale={0.8} />

      <ellipse cx="70" cy="92" rx="10" ry="5" fill={ROSE} transform="rotate(-20 70 92)" />
      <ellipse cx="90" cy="92" rx="10" ry="5" fill={ROSE} transform="rotate(20 90 92)" />
      <path d="M78 94 L70 112" stroke={ROSE} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M82 94 L92 112" stroke={ROSE} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="80" cy="93" r="3.6" fill={BLUSH} />
    </OccasionFrame>
  );
}
