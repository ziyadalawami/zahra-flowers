import {
  Bud,
  EucalyptusSprig,
  FlowerFace,
  INK,
  LEAF_DARK,
  LeafBlade,
  PETAL_BLUSH,
  PETAL_DEEP,
  Place,
  TulipSide,
} from "@/components/brand/flower-drawings";

/*
 * Still-life drawings for "How your bouquet comes together" (design polish 2026-11-19). Each is
 * drawn on a 160 x 200 canvas to sit inside an arched frame, in the hand of the logo's sprig.
 * They never show people, hands or faces (constitution VII). All are decorative: each step's
 * title says what the drawing shows.
 */

type StemProps = { from: [number, number]; to: [number, number]; bend?: number };

function Stem({ from, to, bend = 0 }: StemProps) {
  const midX = (from[0] + to[0]) / 2 + bend;
  const midY = (from[1] + to[1]) / 2;
  return <path d={`M${from[0]} ${from[1]}Q${midX} ${midY} ${to[0]} ${to[1]}`} className="fill-none stroke-leaf" />;
}

function Canvas({ children }: { children: React.ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="8 26 144 172"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-full w-full ${INK}`}
    >
      {children}
    </svg>
  );
}

/** Chosen fresh: a florist's zinc bucket of just-cut stems. */
export function PickIllustration() {
  return (
    <Canvas>
      <ellipse cx={80} cy={186} rx={44} ry={4} className="fill-foreground/[0.06] stroke-none" />
      <Stem from={[60, 64]} to={[70, 140]} bend={-4} />
      <Stem from={[84, 48]} to={[80, 140]} />
      <Stem from={[108, 70]} to={[90, 140]} bend={4} />
      <Stem from={[96, 92]} to={[86, 140]} />
      <Stem from={[70, 96]} to={[76, 140]} />
      <Place x={64} y={118} size={22} rotate={-112}>
        <LeafBlade />
      </Place>
      <Place x={94} y={124} size={20} rotate={-60}>
        <LeafBlade />
      </Place>
      <Place x={60} y={66} size={12} rotate={-8}>
        <TulipSide />
      </Place>
      <Place x={96} y={93} size={9}>
        <Bud />
      </Place>
      <Place x={70} y={96} size={8} rotate={-14}>
        <Bud />
      </Place>
      <Place x={84} y={50} size={13}>
        <FlowerFace kind="rose" />
      </Place>
      <Place x={108} y={70} size={11} rotate={30}>
        <FlowerFace kind="ranunculus" />
      </Place>
      {/* The bucket, its rim and two pressed bands. */}
      <path d="M50 140L57 184H103L110 140Z" className="fill-muted" />
      <ellipse cx={80} cy={140} rx={30} ry={5} className="fill-card" />
      <path d="M53 156H107M55 172H105" className="fill-none opacity-50" />
    </Canvas>
  );
}

/** Tied by hand: a finished posy bound with twine, lying beside the florist's scissors. */
export function ArrangeIllustration() {
  const stemEnds: [number, number][] = [
    [66, 188],
    [72, 190],
    [80, 191],
    [88, 190],
    [94, 188],
  ];
  const blooms: { x: number; y: number; kind: "rose" | "ranunculus" | "peony" | "anemone" | "waxflower"; size: number }[] = [
    { x: 58, y: 82, kind: "waxflower", size: 9 },
    { x: 102, y: 80, kind: "anemone", size: 11 },
    { x: 66, y: 66, kind: "ranunculus", size: 12 },
    { x: 94, y: 62, kind: "rose", size: 13 },
    { x: 80, y: 84, kind: "peony", size: 15 },
    { x: 80, y: 52, kind: "waxflower", size: 9 },
  ];
  return (
    <Canvas>
      <ellipse cx={80} cy={192} rx={40} ry={3.5} className="fill-foreground/[0.06] stroke-none" />
      {blooms.map((bloom) => (
        <Stem key={`${bloom.x}-${bloom.y}`} from={[bloom.x, bloom.y]} to={[80, 140]} />
      ))}
      {stemEnds.map((end) => (
        <Stem key={end[0]} from={[80, 140]} to={end} />
      ))}
      <Place x={60} y={100} size={22} rotate={160}>
        <EucalyptusSprig />
      </Place>
      <Place x={100} y={98} size={22} rotate={20}>
        <EucalyptusSprig />
      </Place>
      {blooms.map((bloom) => (
        <Place key={`b-${bloom.x}-${bloom.y}`} x={bloom.x} y={bloom.y} size={bloom.size} rotate={bloom.x}>
          <FlowerFace kind={bloom.kind} />
        </Place>
      ))}
      {/* Twine wound three times and knotted in a small bow. */}
      <path d="M73 136Q80 139 87 136M73 140Q80 143 87 140M73 144Q80 147 87 144" className="fill-none stroke-warning" />
      <path d="M86 140C94 132 100 138 94 142C90 144 88 142 86 140ZM86 140Q96 150 92 158" className="fill-none stroke-warning" />
      {/* Florist's scissors. */}
      <g transform="translate(122 170) rotate(-28)">
        <circle cx={-12} cy={-4} r={4.4} className="fill-card" />
        <circle cx={-12} cy={5} r={4.4} className="fill-card" />
        <path d="M-8 -2L16 3M-8 3L16 -2" className="fill-none" />
        <circle cx={0} cy={0.5} r={0.9} className="fill-current stroke-none" />
      </g>
    </Canvas>
  );
}

/** Wrapped with care: the bouquet in soft paper, a silk bow and a small card on a ribbon. */
export function WrapIllustration() {
  return (
    <Canvas>
      <ellipse cx={80} cy={192} rx={40} ry={3.5} className="fill-foreground/[0.06] stroke-none" />
      {/* Back sheet. */}
      <path d="M80 182L30 66Q56 52 80 60Q106 48 132 64Z" className="fill-secondary" />
      <Place x={48} y={86} size={20} rotate={200}>
        <EucalyptusSprig />
      </Place>
      <Place x={112} y={84} size={20} rotate={-20}>
        <EucalyptusSprig />
      </Place>
      <Place x={60} y={76} size={12} rotate={20}>
        <FlowerFace kind="ranunculus" />
      </Place>
      <Place x={100} y={74} size={12} rotate={70}>
        <FlowerFace kind="rose" />
      </Place>
      <Place x={80} y={64} size={14}>
        <FlowerFace kind="peony" />
      </Place>
      <Place x={72} y={92} size={10}>
        <FlowerFace kind="anemone" />
      </Place>
      <Place x={92} y={94} size={9} rotate={15}>
        <FlowerFace kind="waxflower" />
      </Place>
      {/* Front sheet with a soft fold. */}
      <path d="M80 186L36 102Q80 120 124 98Z" className="fill-card" />
      <path d="M80 186L60 108" className="fill-none opacity-40" />
      {/* Ribbon, bow and a card hanging from it. */}
      <path d="M66 150Q80 156 94 150" className="fill-none stroke-primary" strokeWidth={3} />
      <path d="M80 152C70 142 62 148 66 156C70 162 76 156 80 152ZM80 152C90 142 98 148 94 156C90 162 84 156 80 152Z" className="fill-primary stroke-none" />
      <path d="M80 153Q96 160 106 168" className="fill-none" strokeDasharray="1.5 2" />
      <g transform="translate(112 172) rotate(14)">
        <rect x={-12} y={-8} width={24} height={17} rx={1} className="fill-card" />
        <path d="M-7 -1H7M-7 3H3" className="fill-none opacity-50" />
      </g>
    </Canvas>
  );
}

/** At their door: a wrapped bouquet waiting on the doorstep of an arched front door. */
export function DeliverIllustration() {
  return (
    <Canvas>
      {/* The arched door, its panels and handle. */}
      <path d="M38 186V82A42 42 0 0 1 122 82V186" className="fill-card" />
      <path d="M46 186V86A34 34 0 0 1 114 86V186" className="fill-none opacity-50" />
      <rect x={56} y={100} width={20} height={34} rx={2} className="fill-none opacity-40" />
      <rect x={84} y={100} width={20} height={34} rx={2} className="fill-none opacity-40" />
      <rect x={56} y={144} width={20} height={30} rx={2} className="fill-none opacity-40" />
      <rect x={84} y={144} width={20} height={30} rx={2} className="fill-none opacity-40" />
      <circle cx={106} cy={142} r={2.2} className="fill-current stroke-none" />
      {/* A wreath of leaves on the door. */}
      <g transform="translate(80 72)">
        <circle r={9} className="fill-none stroke-leaf" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
          <ellipse key={turn} cx={9} rx={2.6} ry={1.5} transform={`rotate(${turn}) rotate(60 9 0)`} className={LEAF_DARK} />
        ))}
      </g>
      {/* The step. */}
      <path d="M22 186H138" className="fill-none" />
      <rect x={50} y={186} width={60} height={6} rx={1} className="fill-muted" />
      {/* A potted plant beside the door. */}
      <Place x={24} y={150} size={16} rotate={-120}>
        <LeafBlade />
      </Place>
      <Place x={24} y={150} size={18} rotate={-70}>
        <LeafBlade />
      </Place>
      <Place x={24} y={152} size={14} rotate={-160}>
        <LeafBlade />
      </Place>
      <path d="M14 152H34L31 186H17Z" className={PETAL_DEEP} />
      {/* The wrapped bouquet leaning on the frame. */}
      <g transform="translate(132 150) rotate(14)">
        <path d="M0 36L-14 -6Q0 -12 14 -6Z" className={PETAL_BLUSH} />
        <Place x={-5} y={-8} size={6}>
          <FlowerFace kind="rose" />
        </Place>
        <Place x={5} y={-9} size={6}>
          <FlowerFace kind="ranunculus" />
        </Place>
        <Place x={0} y={-14} size={5}>
          <FlowerFace kind="waxflower" />
        </Place>
        <path d="M0 36L-10 4Q0 8 10 4Z" className="fill-card" />
        <path d="M-5 18Q0 20 5 18" className="fill-none stroke-primary" strokeWidth={2} />
      </g>
    </Canvas>
  );
}
