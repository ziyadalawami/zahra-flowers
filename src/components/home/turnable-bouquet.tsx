"use client";

import { Rotate3dIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { EucalyptusSprig, FlowerFace, INK } from "@/components/brand/flower-drawings";
import {
  BOUQUET_VIEWBOX,
  FULL_TURN,
  TIE_POINT,
  angleToDegrees,
  buildBouquet,
  projectBouquet,
  type ProjectedPiece,
} from "@/lib/bouquet-model";

type TurnableBouquetProps = {
  /** Describes the drawing for assistive tech. */
  label: string;
  /** Label of the turn slider. */
  turnLabel: string;
  /** The short "drag to turn" hint shown under the bouquet. */
  hint: string;
};

/** The angle the bouquet is drawn at before anyone turns it (and without JavaScript). */
const START_ANGLE = 0.35;
/** Idle spin, in radians per millisecond: one turn in about half a minute. */
const IDLE_SPIN = 0.0002;
/** The idle spin resumes this long after the visitor lets go. */
const IDLE_AFTER_MS = 4000;
const DRAG_SPEED = 0.011;
/** How much of the fling speed is kept per millisecond. */
const FRICTION = 0.995;

/*
 * The server (Node) and the browser can disagree in the last bit of a sine, which after rounding
 * moves a coordinate by 0.01: invisible, but React would report a hydration mismatch. The
 * projected attributes are therefore exempt; the next frame renders them from the browser's maths.
 */
function Piece({ projected }: { projected: ProjectedPiece }) {
  const { piece, cx, cy, radius, squash, squashAngle } = projected;
  const scale = (radius / 10).toFixed(3);
  if (piece.kind === "leaf") {
    return (
      <g
        transform={`translate(${cx} ${cy}) rotate(${squashAngle}) scale(${scale})`}
        strokeWidth={0.32}
        suppressHydrationWarning
      >
        <EucalyptusSprig />
      </g>
    );
  }
  return (
    <g
      transform={`translate(${cx} ${cy}) rotate(${squashAngle}) scale(${squash} 1) rotate(${-squashAngle + piece.twist}) scale(${scale})`}
      strokeWidth={0.38}
      suppressHydrationWarning
    >
      <FlowerFace kind={piece.kind} />
    </g>
  );
}

/** The paper, stems and ribbon: they look the same from every side, so they never move. */
function WrapBack() {
  return (
    <g strokeWidth={1}>
      <path d="M200 432L40 136Q118 92 200 110Q284 84 364 128Z" className="fill-secondary" />
      <path d="M200 438L28 172Q92 118 172 134Q256 100 374 156Z" className="fill-card" />
      <path d="M200 438L112 128" className="fill-none opacity-30" />
      <path d="M200 438L292 112" className="fill-none opacity-30" />
    </g>
  );
}

function WrapFront() {
  return (
    <g strokeWidth={1}>
      {/* Stem ends below the paper. */}
      <g className="stroke-leaf" strokeWidth={1.4}>
        {[-9, -4, 1, 6, 10].map((offset) => (
          <path key={offset} d={`M${200 + offset * 0.4} 420L${200 + offset * 1.4} 474`} />
        ))}
      </g>
      <path d="M200 446L74 226Q200 262 328 220Z" className="fill-card" />
      <path d="M200 446L128 244" className="fill-none opacity-40" />
      <path d="M200 446L266 240" className="fill-none opacity-40" />
      {/* The ribbon and bow where the stems are tied. */}
      <path d="M170 380Q200 392 232 378" className="fill-none stroke-primary" strokeWidth={5} />
      <path d="M200 384C176 362 160 372 168 390C174 402 192 392 200 384Z" className="fill-primary stroke-none" />
      <path d="M200 384C224 362 240 372 232 390C226 402 208 392 200 384Z" className="fill-primary stroke-none" />
      <path d="M198 386Q190 412 180 430M202 386Q212 410 224 428" className="fill-none stroke-primary" strokeWidth={2.4} />
      <circle cx={200} cy={385} r={4} className="fill-primary stroke-none" />
    </g>
  );
}

function BouquetDrawing({ projected }: { projected: readonly ProjectedPiece[] }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round" className={INK}>
      <ellipse cx={200} cy={478} rx={74} ry={8} className="fill-foreground/[0.06] stroke-none" />
      <WrapBack />
      <g className="stroke-leaf" strokeWidth={1.1} fill="none">
        {projected.map(({ piece, cx, cy }) =>
          piece.kind === "leaf" ? null : (
            <path
              key={piece.id}
              suppressHydrationWarning
              d={`M${cx} ${cy}Q${(cx * 0.35 + TIE_POINT.x * 0.65).toFixed(1)} ${((cy + TIE_POINT.y) / 2).toFixed(1)} ${TIE_POINT.x} ${TIE_POINT.y}`}
            />
          ),
        )}
      </g>
      {projected.map((item) => (
        <Piece key={item.piece.id} projected={item} />
      ))}
      <WrapFront />
    </g>
  );
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * A hand-tied bouquet the visitor can turn (home studio section, design polish 2026-11-19).
 * Drag it sideways, or use the slider (keyboard friendly); let go and it keeps a little momentum.
 * It turns slowly by itself while on screen, unless reduced motion is requested. Flat drawings
 * placed in 3D (`bouquet-model.ts`) keep it to a few kilobytes with no 3D library. Without
 * JavaScript it is a still drawing and the slider is not shown.
 */
export function TurnableBouquet({ label, turnLabel, hint }: TurnableBouquetProps) {
  const pieces = useMemo(() => buildBouquet(), []);
  const [angle, setAngle] = useState(START_ANGLE);
  const [isReady, setIsReady] = useState(false);
  const sliderId = useId();

  const stageRef = useRef<HTMLDivElement>(null);
  const motion = useRef({
    dragging: false,
    lastX: 0,
    lastMove: 0,
    velocity: 0,
    lastTouched: Number.NEGATIVE_INFINITY,
    inView: false,
    reduced: true,
  });
  const frame = useRef<number | null>(null);

  /** Starts the animation loop if it is not running; set once the component has mounted. */
  const start = useRef<() => void>(() => {});

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const state = motion.current;

    const loop = (previous: number) => {
      frame.current = requestAnimationFrame((now) => {
        const elapsed = Math.min(now - previous, 64);
        let step = 0;
        if (!state.dragging && Math.abs(state.velocity) > 0.00002) {
          step = state.velocity * elapsed;
          state.velocity *= FRICTION ** elapsed;
        } else if (!state.dragging && !state.reduced && now - state.lastTouched > IDLE_AFTER_MS) {
          step = IDLE_SPIN * elapsed;
        }
        if (step !== 0) setAngle((value) => (value + step) % FULL_TURN);
        // Keep going while on screen and something can still move; a drag restarts it.
        const canMove = step !== 0 || !state.reduced;
        if (state.inView && canMove) loop(now);
        else frame.current = null;
      });
    };
    start.current = () => {
      if (frame.current === null && state.inView) loop(performance.now());
    };

    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const onMotionChange = () => {
      state.reduced = query.matches;
      start.current();
    };
    state.reduced = query.matches;
    query.addEventListener("change", onMotionChange);
    // Only animate while the bouquet is on screen.
    const observer = new IntersectionObserver(([entry]) => {
      state.inView = entry.isIntersecting;
      if (entry.isIntersecting) start.current();
    });
    observer.observe(stage);
    setIsReady(true);
    return () => {
      query.removeEventListener("change", onMotionChange);
      observer.disconnect();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    Object.assign(motion.current, { dragging: true, lastX: event.clientX, lastMove: event.timeStamp, velocity: 0 });
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = motion.current;
    if (!state.dragging) return;
    const turn = (event.clientX - state.lastX) * DRAG_SPEED;
    const elapsed = Math.max(event.timeStamp - state.lastMove, 1);
    state.velocity = turn / elapsed;
    state.lastX = event.clientX;
    state.lastMove = event.timeStamp;
    state.lastTouched = performance.now();
    setAngle((value) => (value + turn) % FULL_TURN);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const state = motion.current;
    if (!state.dragging) return;
    state.dragging = false;
    state.lastTouched = performance.now();
    // A pause before letting go means no fling.
    if (event.timeStamp - state.lastMove > 80 || state.reduced) state.velocity = 0;
    start.current();
  };

  const projected = useMemo(() => projectBouquet(pieces, angle), [pieces, angle]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        ref={stageRef}
        data-slot="turnable-bouquet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        // Vertical swipes still scroll the page on phones; sideways ones turn the bouquet.
        className="w-full touch-pan-y select-none data-[ready=true]:cursor-grab data-[ready=true]:active:cursor-grabbing"
        data-ready={isReady ? "true" : undefined}
      >
        <svg
          role="img"
          aria-label={label}
          viewBox={`0 0 ${BOUQUET_VIEWBOX.width} ${BOUQUET_VIEWBOX.height}`}
          className="mx-auto block w-full max-w-md"
        >
          <BouquetDrawing projected={projected} />
        </svg>
      </div>
      {isReady ? (
        <div className="flex w-full max-w-xs flex-col items-center gap-2">
          <label htmlFor={sliderId} className="sr-only">
            {turnLabel}
          </label>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={359}
            step={1}
            value={angleToDegrees(angle)}
            onChange={(event) => {
              Object.assign(motion.current, { velocity: 0, lastTouched: performance.now() });
              setAngle((Number(event.target.value) * Math.PI) / 180);
            }}
            className="h-11 w-full cursor-pointer accent-primary"
          />
          <p aria-hidden="true" className="label-caps flex items-center gap-2 text-muted-foreground">
            <Rotate3dIcon strokeWidth={1.25} className="size-4" />
            {hint}
          </p>
        </div>
      ) : null}
    </div>
  );
}
