import { BUTTER, CREAM, LEAF, SAGE } from "../garden-parts";
import { OccasionFrame, type OccasionIllustrationProps } from "./frame";

const PETALS = [0, 60, 120, 180, 240, 300];

/** A single white lily with long leaves: quiet and gentle, with no religious symbol. */
export function SympathyIllustration({ className }: OccasionIllustrationProps) {
  return (
    <OccasionFrame className={className}>
      <path d="M80 116 C 80 96, 78 76, 80 58" fill="none" stroke={LEAF} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M80 112 C 62 104, 50 88, 44 70 C 58 80, 70 92, 80 104 Z" fill={SAGE} />
      <path d="M80 108 C 98 100, 110 84, 118 66 C 104 76, 90 88, 80 100 Z" fill={SAGE} opacity="0.85" />

      <g transform="translate(80 46)">
        {PETALS.map((angle) => (
          <path
            key={angle}
            d="M0 0 C -7 -8, -6 -22, 0 -30 C 6 -22, 7 -8, 0 0 Z"
            fill={CREAM}
            stroke={SAGE}
            strokeWidth="0.9"
            transform={`rotate(${angle})`}
          />
        ))}
        {[-24, 0, 24].map((angle) => (
          <g key={angle} transform={`rotate(${angle})`}>
            <path d="M0 0 L0 -15" stroke={SAGE} strokeWidth="0.9" strokeLinecap="round" />
            <ellipse cx="0" cy="-16" rx="1.4" ry="2.4" fill={BUTTER} />
          </g>
        ))}
      </g>
    </OccasionFrame>
  );
}
