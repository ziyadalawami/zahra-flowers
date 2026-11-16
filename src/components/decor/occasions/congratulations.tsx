import { BLUSH, BUTTER, LAVENDER, Leaf, Petal, ROSE, SAGE, Stem } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

const RAYS = Array.from({ length: 12 }, (_, i) => i * 30);

/** A bright star-shaped bloom with petals scattered like confetti. */
export function CongratulationsIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <Stem x={80} y={62} height={50} base={112} />
      <Leaf x={72} y={94} angle={-35} length={18} />
      <Leaf x={88} y={100} angle={35} length={18} />

      <g transform="translate(80 52)">
        {RAYS.map((angle) => (
          <ellipse key={angle} cx="0" cy="-16" rx="4.6" ry="13" fill={BUTTER} transform={`rotate(${angle})`} />
        ))}
        <circle r="10" fill={ROSE} />
        <circle r="5" fill="#ffffff" opacity="0.3" />
      </g>

      <Petal x={30} y={30} angle={-30} color={ROSE} />
      <Petal x={46} y={14} angle={20} color={LAVENDER} />
      <Petal x={24} y={62} angle={40} color={BLUSH} />
      <Petal x={130} y={26} angle={-20} color={LAVENDER} />
      <Petal x={116} y={12} angle={30} color={BLUSH} />
      <Petal x={138} y={58} angle={-40} color={ROSE} />
      <Petal x={36} y={90} angle={10} color={SAGE} />
      <Petal x={126} y={88} angle={-15} color={BUTTER} />
      <circle cx="52" cy="40" r="2" fill={BUTTER} />
      <circle cx="110" cy="42" r="2" fill={ROSE} />
      <circle cx="20" cy="44" r="1.6" fill={LAVENDER} />
      <circle cx="142" cy="40" r="1.6" fill={BLUSH} />
    </OccasionFrame>
  );
}
