import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Stars as StarRating } from "../../core/adaptive";
import { t } from "../../core/i18n";
import { buzz, sound } from "../../core/sound";
import type { RoundDetail } from "../../core/stats";
import type { Band, Profile } from "../../core/types";
import { GameShell } from "../../ui/GameShell";
import { useSize } from "../../ui/hooks";
import { Icon } from "../../ui/Icon";
import { Stars } from "../../ui/Stars";
import { begin, GAME_ID, generate, GOAL, isSolved, MAX_LEVEL, occupancy, release, restart, SIZE, slideRange, START_LEVELS, starsForMoves, threeStarMoves, undo, type Play, type Puzzle, type Vehicle } from "./logic";
import "./traffic.css";

/** One cell is 10 board units; the picture is the board plus a wall of 3 and room for the exit road on the right. */
const CELL = 10;
const WALL = 3;
const VIEW = SIZE * CELL + 2 * WALL + 2;
const VIEW_X = -WALL - 1;
/** A press that moves less than this (in cells) and lasts less than TAP_MS is a tap, not a drag. */
const TAP_CELLS = 0.18;
const TAP_MS = 450;
/** Pushing this far (cells) against a blocked path counts as trying to pass: the car does not move, the player hears it once. */
const BUMP = 0.45;
/** Time the red car takes to drive off, and the pause before the result dialog. */
const EXIT_MS = 900;
const DONE_MS = 1300;

interface Paint {
  fill: string;
  edge: string;
}
/** Soft, well apart in lightness and hue (also for colour-blind eyes); none close to the coral of the target car. */
const PAINT: Paint[] = [
  { fill: "#8dc4f0", edge: "#5d98cc" },
  { fill: "#f4cf6a", edge: "#c9a43c" },
  { fill: "#8bd5b5", edge: "#52a883" },
  { fill: "#bba5ea", edge: "#8b74c4" },
  { fill: "#b3c0d6", edge: "#7886a3" },
  { fill: "#7fd6dc", edge: "#4aa7ae" },
  { fill: "#dcc7a0", edge: "#aa9468" },
  { fill: "#a3b3f4", edge: "#6f82cc" },
  { fill: "#c9de86", edge: "#92a84f" },
  { fill: "#dcaad8", edge: "#a873a5" },
];
const TARGET: Paint = { fill: "#f4766b", edge: "#c9524a" };

const STAR = "M0 -3.1 L0.9 -0.9 L3.1 -0.7 L1.4 0.9 L1.9 3.1 L0 1.9 L-1.9 3.1 L-1.4 0.9 L-3.1 -0.7 L-0.9 -0.9 Z";

/** A top-down car or truck lying along the x axis, front to the right, in a box of `len * CELL` by CELL. */
function Body({ v, paint, target }: { v: Vehicle; paint: Paint; target: boolean }) {
  const w = v.len * CELL;
  const nose = w - 1;
  return (
    <>
      <rect x={0.9} y={2.1} width={w - 1.8} height={8} rx={2.8} fill="#36406b" opacity={0.16} />
      <rect x={0.9} y={1} width={w - 1.8} height={8} rx={2.8} fill={paint.fill} stroke={paint.edge} stroke-width={0.7} />
      {v.len === 2 ? (
        <>
          <rect x={4.2} y={2.2} width={11.6} height={5.6} rx={2.2} fill="#ffffff" opacity={0.3} />
          <rect x={12.1} y={2.6} width={3} height={4.8} rx={1.2} fill="#ffffff" opacity={0.78} />
          <rect x={4.3} y={2.8} width={2.2} height={4.4} rx={1} fill="#ffffff" opacity={0.55} />
        </>
      ) : (
        <>
          <rect x={2.2} y={2} width={w - 12.8} height={6} rx={1.6} fill="#ffffff" opacity={0.32} stroke={paint.edge} stroke-width={0.4} />
          <rect x={w - 8.8} y={2.6} width={3.2} height={4.8} rx={1.2} fill="#ffffff" opacity={0.78} />
        </>
      )}
      <circle cx={nose - 0.4} cy={2.5} r={0.9} fill="#fff7d1" />
      <circle cx={nose - 0.4} cy={7.5} r={0.9} fill="#fff7d1" />
      <rect x={1.6} y={2} width={0.9} height={1.6} rx={0.4} fill="#ffffff" opacity={0.7} />
      <rect x={1.6} y={6.4} width={0.9} height={1.6} rx={0.4} fill="#ffffff" opacity={0.7} />
      {target && <path d={STAR} transform="translate(9.2 5) scale(1.050)" fill="#fff" />}
    </>
  );
}

function Moves() {
  return (
    <svg class="tj-swap" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 8h14M14 4l4 4-4 4M20 17H6M10 13l-4 4 4 4" />
    </svg>
  );
}

function Flag() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 21V4M6 5h12l-3 4 3 4H6" />
    </svg>
  );
}

/** Puzzles made ahead while a result dialog is up, so the next board appears without a pause on the higher levels. */
const spare = new Map<string, Puzzle>();
const spareKey = (level: number, band: Band) => `${level}:${band}`;

interface Press {
  i: number;
  /** Pointer position along the vehicle's lane (cells) when it was pressed, and the place of the vehicle then. */
  from: number;
  place: number;
  range: [number, number];
  at: number;
  t: number;
  bumped: boolean;
}

/**
 * One puzzle: drag a vehicle along its lane (it follows the finger, stops at the next vehicle or wall and snaps to a cell when
 * let go), or tap it and tap where it should go. The red car must reach the exit on the right edge. Undo takes the last move
 * back, the restart button puts every vehicle where it began; both keep the moves already made on the counter.
 */
function Round({ level, band, onDone }: { level: number; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const puzzle = useMemo<Puzzle>(() => {
    const key = spareKey(level, band);
    const ready = spare.get(key);
    spare.delete(key);
    return ready ?? generate(level, Math.random, band);
  }, [level, band]);
  const { vehicles: vs, par } = puzzle;
  const [play, setPlay] = useState<Play>(() => begin(puzzle));
  const [drag, setDrag] = useState<{ i: number; at: number } | null>(null);
  const [pick, setPick] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const size = Math.floor(Math.min(w, h));

  const svg = useRef<SVGSVGElement>(null);
  const press = useRef<Press | null>(null);
  const live = useRef({ play, over: false });
  live.current.play = play;
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    const g = live.current;
    return () => {
      g.over = true;
      pending.forEach(clearTimeout);
    };
  }, []);

  const commit = (next: Play) => {
    live.current.play = next;
    setPlay(next);
    if (!isSolved(next.pos)) return;
    live.current.over = true;
    setPick(-1);
    sound.celebrate();
    buzz(14);
    timers.current.push(window.setTimeout(() => setLeaving(true), 120));
    timers.current.push(
      window.setTimeout(() => {
        onDone(starsForMoves(next.moves, par, level), { tries: next.moves, mistakes: Math.max(0, next.moves - par) });
        // the next board is made while the dialog is up
        window.setTimeout(() => {
          const key = spareKey(level, band);
          if (!spare.has(key)) spare.set(key, generate(level, Math.random, band));
        }, 400);
      }, DONE_MS),
    );
  };

  /** Pointer position in board cells (0..SIZE). */
  const cellsAt = (e: PointerEvent): [number, number] => {
    const b = svg.current!.getBoundingClientRect();
    const unit = b.width / VIEW;
    return [((e.clientX - b.left) / unit + VIEW_X) / CELL, ((e.clientY - b.top) / unit + VIEW_X) / CELL];
  };
  const along = (i: number, c: [number, number]) => (vs[i].horiz ? c[0] : c[1]);

  const moved = (i: number, to: number) => {
    const next = release(vs, live.current.play, i, to);
    if (next === live.current.play) return false;
    sound.tap();
    buzz(6);
    commit(next);
    return true;
  };

  const onDown = (e: PointerEvent) => {
    const g = live.current;
    if (g.over) return;
    e.preventDefault();
    const c = cellsAt(e);
    const col = Math.floor(c[0]);
    const row = Math.floor(c[1]);
    const inside = col >= 0 && col < SIZE && row >= 0 && row < SIZE;
    const grid = occupancy(vs, g.play.pos);
    const i = inside ? grid[row * SIZE + col] - 1 : -1;
    if (i >= 0) {
      svg.current!.setPointerCapture(e.pointerId);
      const place = g.play.pos[i];
      press.current = { i, from: along(i, c), place, range: slideRange(vs, g.play.pos, i, grid), at: place, t: performance.now(), bumped: false };
      setDrag({ i, at: place });
      return;
    }
    // a tap on an empty cell: a picked vehicle goes there when it is in its lane and the way is free
    if (pick >= 0 && inside) {
      const v = vs[pick];
      const lane = v.horiz ? row : col;
      const cell = v.horiz ? col : row;
      const place = g.play.pos[pick];
      if (lane === v.lane && reach.includes(cell)) {
        setPick(-1);
        moved(pick, cell < place ? cell : cell - v.len + 1);
        return;
      }
    }
    setPick(-1);
  };

  const onMove = (e: PointerEvent) => {
    const p = press.current;
    if (!p) return;
    const raw = p.place + along(p.i, cellsAt(e)) - p.from;
    const at = Math.min(p.range[1], Math.max(p.range[0], raw));
    if (!p.bumped && (raw < p.range[0] - BUMP || raw > p.range[1] + BUMP)) {
      p.bumped = true;
      sound.miss();
      buzz(8);
    }
    p.at = at;
    setDrag({ i: p.i, at });
  };

  const onUp = () => {
    const p = press.current;
    press.current = null;
    setDrag(null);
    if (!p) return;
    const tap = Math.abs(p.at - p.place) < TAP_CELLS && performance.now() - p.t < TAP_MS;
    if (tap) {
      setPick(c => (c === p.i ? -1 : p.i));
      sound.tap();
      return;
    }
    setPick(-1);
    moved(p.i, p.at);
  };

  const undoMove = () => {
    if (live.current.over || !play.history.length) return;
    setPick(-1);
    sound.tap();
    commit(undo(play));
  };
  const startAgain = () => {
    if (live.current.over || !play.history.length) return;
    setPick(-1);
    sound.tap();
    commit(restart(puzzle, play));
  };

  const pos = play.pos;
  const grid = useMemo(() => occupancy(vs, pos), [vs, pos]);
  const reach = useMemo(() => {
    if (pick < 0) return [];
    const [lo, hi] = slideRange(vs, pos, pick, grid);
    const v = vs[pick];
    const cells: number[] = [];
    for (let c = lo; c <= hi + v.len - 1; c++) if (c < pos[pick] || c >= pos[pick] + v.len) cells.push(c);
    return cells;
  }, [pick, pos, grid]);

  const earned = starsForMoves(play.moves, par, level);
  const row = vs[0].lane;

  return (
    <div class="tj">
      <div class="tj-panel">
        <div class="tj-info">
          <div class="tj-count" role="status" aria-label={`${t("trafficMoves")}: ${play.moves}`} title={t("trafficMoves")}>
            <Moves />
            <b key={play.moves}>{play.moves}</b>
          </div>
          <div class="tj-par" aria-label={`${t("trafficPar")}: ${threeStarMoves(par, level)}`} title={t("trafficPar")}>
            <Flag />
            <span>{threeStarMoves(par, level)}</span>
          </div>
        </div>
        <Stars earned={earned} size={22} total={3} />
        <div class="tj-tools">
          <button class="btn round" onClick={undoMove} disabled={leaving || !play.history.length} aria-label={t("trafficUndo")} title={t("trafficUndo")}>
            <Icon name="undo" size={26} />
          </button>
          <button class="btn round" onClick={startAgain} disabled={leaving || !play.history.length} aria-label={t("trafficReset")} title={t("trafficReset")}>
            <Icon name="start" size={26} />
          </button>
        </div>
      </div>
      <div class="tj-area" ref={areaRef}>
        {size > 0 && (
          <svg
            ref={svg}
            class={`tj-svg ${leaving ? "solved" : ""}`}
            style={{ width: `${size}px`, height: `${size}px` }}
            viewBox={`${VIEW_X} ${VIEW_X} ${VIEW} ${VIEW}`}
            role="group"
            aria-label={t("trafficBoard")}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <rect class="tj-wall" x={-WALL} y={-WALL} width={SIZE * CELL + 2 * WALL} height={SIZE * CELL + 2 * WALL} rx={5} />
            <rect class="tj-floor" x={0} y={0} width={SIZE * CELL} height={SIZE * CELL} rx={2} />
            {Array.from({ length: SIZE * SIZE }, (_, k) => (
              <rect key={k} class="tj-cell" x={(k % SIZE) * CELL + 0.5} y={Math.floor(k / SIZE) * CELL + 0.5} width={CELL - 1} height={CELL - 1} rx={1.8} />
            ))}
            <g class="tj-exit" transform={`translate(${SIZE * CELL} ${row * CELL})`}>
              <rect x={-1} y={0.5} width={WALL + 2} height={CELL - 1} rx={1.5} />
              <path d="M-0.4 3 L1.2 5 L-0.4 7 M1.6 3 L3.2 5 L1.6 7" />
            </g>
            {reach.map(c => (
              <circle key={c} class="tj-dot" cx={vs[pick].horiz ? c * CELL + CELL / 2 : vs[pick].lane * CELL + CELL / 2} cy={vs[pick].horiz ? vs[pick].lane * CELL + CELL / 2 : c * CELL + CELL / 2} r={1.7} />
            ))}
            {vs.map((v, i) => {
              const at = drag && drag.i === i ? drag.at : i === 0 && leaving ? GOAL + SIZE + 2 : pos[i];
              const x = v.horiz ? at * CELL : v.lane * CELL;
              const y = v.horiz ? v.lane * CELL : at * CELL;
              const dragging = drag?.i === i;
              return (
                <g
                  key={i}
                  class={`tj-car ${dragging ? "drag" : ""} ${pick === i ? "pick" : ""} ${i === 0 && leaving ? "leave" : ""}`}
                  data-i={i}
                  data-place={pos[i]}
                  style={{ transform: `translate(${x}px, ${y}px)`, transitionDuration: i === 0 && leaving ? `${EXIT_MS}ms` : undefined }}
                >
                  <g transform={v.horiz ? undefined : `matrix(0 1 -1 0 ${CELL} 0)`}>
                    <Body v={v} paint={i === 0 ? TARGET : PAINT[(i - 1) % PAINT.length]} target={i === 0} />
                  </g>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}

export function Traffic({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round level={level} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
