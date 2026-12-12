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
import { BUDDIES, cellX, cellY, E, GAME_ID, generate, head, LEVELS, MAX_LEVEL, movePen, N, newPen, parSeconds, penPoint, S, START_LEVELS, starsForRun, W, type Maze as MazeData, type MazeLevel, type Pen } from "./logic";
import "./maze.css";

const now = () => performance.now() / 1000;
const MARGIN = 0.25;
const WALL = 0.09;
const TRAIL = 0.34;

/** Five-pointed star centred on (x, y). */
function starPath(x: number, y: number, outer: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? outer * 0.48 : outer;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    pts.push(`${(x + r * Math.cos(a)).toFixed(3)},${(y + r * Math.sin(a)).toFixed(3)}`);
  }
  return `M${pts.join("L")}Z`;
}

/**
 * One maze. The buddy (start emoji) is the pen: grab it and drag along the corridors; it stays on the corridor centre line and
 * walls just stop it. Lifting the finger parks it, grab it again to carry on. Stars on the way must be collected before the goal opens.
 * Clock runs from the moment the maze shows; stars come from time against par and from steps beyond the shortest tour.
 */
function Round({ cfg, band, onDone }: { cfg: MazeLevel; band: Band; onDone: (stars: StarRating, detail?: RoundDetail) => void }) {
  const [areaRef, { w, h }] = useSize<HTMLDivElement>();
  const ready = w > 0 && h > 0;
  // Built once the board's shape is known. A portrait screen turns the grid 90 degrees (see `tr`), so it is always generated wide.
  const maze = useMemo<MazeData | null>(() => (ready ? generate(cfg, Math.random, Math.max(w, h) / Math.min(w, h)) : null), [ready]);
  const buddy = useMemo(() => BUDDIES[Math.floor(Math.random() * BUDDIES.length)], []);
  const par = useMemo(() => (maze ? parSeconds(cfg, maze.optimal, band) : 1), [maze]);

  const [pen, setPen] = useState<Pen | null>(null);
  const [got, setGot] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [held, setHeld] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [done, setDone] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const svg = useRef<SVGSVGElement>(null);
  const g = useRef({ start: 0, pen: null as Pen | null, got: new Set<number>(), moves: 0, detours: 0, bumps: 0, lastBack: true, blocked: false, lastBump: 0, drag: null as null | { id: number; ox: number; oy: number }, over: false });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => void timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(x => { clearTimeout(x); clearInterval(x as unknown as number); }), []);

  useEffect(() => {
    if (!maze || g.current.start) return;
    g.current.start = now();
    g.current.pen = newPen(maze);
    setPen(g.current.pen);
    const tick = setInterval(() => !g.current.over && setElapsed(now() - g.current.start), 100);
    timers.current.push(tick as unknown as ReturnType<typeof setTimeout>);
  }, [maze]);

  const tr = !!maze && maze.cols !== maze.rows && h > w;
  const vw = maze ? (tr ? maze.rows : maze.cols) : 1;
  const vh = maze ? (tr ? maze.cols : maze.rows) : 1;
  /** Room coordinates to view coordinates and back (a swap, so one function does both). */
  const P = (x: number, y: number): [number, number] => (tr ? [y, x] : [x, y]);

  const walls = useMemo(() => {
    if (!maze) return "";
    const seg = (x1: number, y1: number, x2: number, y2: number) => {
      const [a, b] = P(x1, y1), [c, d] = P(x2, y2);
      return `M${a} ${b}L${c} ${d}`;
    };
    let d = "";
    for (let c = 0; c < maze.cols * maze.rows; c++) {
      const x = cellX(maze, c), y = cellY(maze, c);
      if (!(maze.open[c] & N)) d += seg(x, y, x + 1, y);
      if (!(maze.open[c] & W)) d += seg(x, y, x, y + 1);
      if (y === maze.rows - 1) d += seg(x, y + 1, x + 1, y + 1);
      if (x === maze.cols - 1) d += seg(x + 1, y, x + 1, y + 1);
    }
    return d;
  }, [maze, tr]);

  const finish = (m: MazeData) => {
    const s = g.current;
    s.over = true;
    setDone(true);
    const seconds = now() - s.start;
    setElapsed(seconds);
    sound.celebrate();
    const mistakes = s.detours + s.bumps;
    later(() => onDone(starsForRun(par, seconds, m.optimal, s.moves), { tries: 1 + mistakes, mistakes, resultMs: seconds * 1000 }), 1000);
  };

  /** Finger at (fx, fy) in room units. */
  const drag = (m: MazeData, fx: number, fy: number) => {
    const s = g.current;
    if (!s.pen || s.over) return;
    const r = movePen(m, s.pen, fx, fy);
    s.pen = r.pen;
    for (const wk of r.walked) {
      s.moves++;
      if (wk.back && !s.lastBack) s.detours++;
      s.lastBack = wk.back;
      if (m.items.includes(wk.cell) && !s.got.has(wk.cell)) {
        s.got.add(wk.cell);
        setGot([...s.got]);
        sound.tap();
        buzz(8);
      }
    }
    if (r.walked.length) setMoves(s.moves);
    // Finger well past the end of the corridor: one bump per push, re-armed when the finger comes back.
    if (r.gap > 0.7 && !s.blocked && now() - s.lastBump > 0.5) {
      s.blocked = true;
      s.lastBump = now();
      s.bumps++;
      sound.miss();
      buzz(10);
    } else if (r.gap < 0.45) s.blocked = false;
    const won = head(r.pen) === m.goal && s.got.size === m.items.length;
    // The goal catches the pen: it settles in the middle of the room.
    setPen(won ? { ...r.pen, off: 0 } : r.pen);
    if (won) finish(m);
  };

  /** Pointer position in room units, and how many pixels one unit is. */
  const where = (e: PointerEvent) => {
    const el = svg.current;
    const ctm = el?.getScreenCTM();
    if (!el || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const [x, y] = P(p.x, p.y);
    return { x, y, px: ctm.a };
  };

  const down = (e: PointerEvent) => {
    const s = g.current;
    const at = where(e);
    if (!maze || !s.pen || s.over || !at) return;
    e.preventDefault();
    const p = penPoint(maze, s.pen);
    const grab = Math.max(1, 52 / at.px);
    if (Math.hypot(at.x - p.x, at.y - p.y) > grab) {
      setNudge(true);
      later(() => setNudge(false), 700);
      return;
    }
    s.drag = { id: e.pointerId, ox: p.x - at.x, oy: p.y - at.y };
    svg.current?.setPointerCapture(e.pointerId);
    setHeld(true);
    sound.tap();
  };
  const move = (e: PointerEvent) => {
    const d = g.current.drag;
    const at = where(e);
    if (!maze || !d || d.id !== e.pointerId || !at) return;
    drag(maze, at.x + d.ox, at.y + d.oy);
  };
  const up = (e: PointerEvent) => {
    if (g.current.drag?.id !== e.pointerId) return;
    g.current.drag = null;
    g.current.blocked = false;
    setHeld(false);
  };

  const seconds = elapsed;
  const live = maze ? starsForRun(par, Math.max(seconds, 0.1), maze.optimal, moves) : 3;
  const total = maze?.items.length ?? 0;
  const open = got.length === total;

  const place = (c: number): [number, number] => (maze ? P(cellX(maze, c) + 0.5, cellY(maze, c) + 0.5) : [0, 0]);
  const trail = maze && pen ? [...pen.path.map(place), P(penPoint(maze, pen).x, penPoint(maze, pen).y)].map(([x, y]) => `${x} ${y}`).join("L") : "";
  const [penX, penY] = maze && pen ? P(penPoint(maze, pen).x, penPoint(maze, pen).y) : [0, 0];
  const moved = !!pen && (pen.path.length > 1 || pen.off !== 0);

  return (
    <>
      <div class="clock" aria-live="off">
        <span class="pill">
          <Icon name="clock" size={22} />
          <b class="time">{seconds.toFixed(1)}</b>
        </span>
        {total > 0 && (
          <span class={`pill stash ${open ? "full" : ""}`} aria-label={`${got.length}/${total}`}>
            <Icon name="star" size={22} />
            <b>{got.length}/{total}</b>
          </span>
        )}
        <Stars earned={live} size={26} total={3} />
      </div>
      <div class="board-area maze-area" ref={areaRef}>
        {maze && pen && (
          <svg
            ref={svg}
            class={`maze-svg ${done ? "won" : ""} ${nudge ? "nudge" : ""}`}
            viewBox={`${-MARGIN} ${-MARGIN} ${vw + 2 * MARGIN} ${vh + 2 * MARGIN}`}
            role="img"
            aria-label={t("maze")}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <rect class="maze-panel" x={-MARGIN} y={-MARGIN} width={vw + 2 * MARGIN} height={vh + 2 * MARGIN} rx={0.3} />
            <rect class="maze-floor" x={0} y={0} width={vw} height={vh} />
            {maze.items.map(c => {
              if (got.includes(c)) return null;
              const [x, y] = place(c);
              return <path key={c} class="maze-star" d={starPath(x, y, 0.3)} />;
            })}
            <g class={`maze-goal ${open ? "open" : "locked"}`}>
              <circle class="maze-halo" cx={place(maze.goal)[0]} cy={place(maze.goal)[1]} r={0.4} />
              <text class="maze-emoji" x={place(maze.goal)[0]} y={place(maze.goal)[1]} font-size={0.7}>{buddy[1]}</text>
            </g>
            <path class="maze-trail" d={`M${trail}`} stroke-width={TRAIL} />
            <path class="maze-walls" d={walls} stroke-width={WALL} />
            {!done && !held && <circle class={moved ? "" : "maze-ring"} cx={penX} cy={penY} r={0.46} fill="none" />}
            <g transform={`translate(${penX} ${penY})`}>
              <g class={`maze-pen ${held ? "held" : ""}`}>
                <circle class="disc" r={0.34} />
                <text class="maze-emoji" font-size={0.56}>{buddy[0]}</text>
              </g>
            </g>
          </svg>
        )}
      </div>
    </>
  );
}

export function Maze({ profile }: { profile: Profile }) {
  return (
    <GameShell profile={profile} game={{ id: GAME_ID, maxLevel: MAX_LEVEL, start: START_LEVELS }}>
      {({ level, onDone }) => <Round cfg={LEVELS[level - 1]} band={profile.band} onDone={onDone} />}
    </GameShell>
  );
}
