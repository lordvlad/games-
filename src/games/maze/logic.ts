import { starsFor } from "../../core/adaptive";
import type { Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";

export const GAME_ID = "maze";

export type Rng = () => number;

/** Small seeded generator (mulberry32) so tests and replays can fix a maze. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MazeLevel {
  level: number;
  /** Rooms in the grid (about; the exact columns x rows follow the screen's shape). */
  cells: number;
  /** 0..1: how much corridors run on (long winding dead ends) rather than branch often (many short stubs). */
  bias: number;
  /** Extra openings that make a second route around part of the way. */
  loops: number;
  /** Stars that must be picked up before the goal opens. */
  stars: number;
}

export const LEVELS: MazeLevel[] = [
  { level: 1, cells: 12, bias: 0.3, loops: 0, stars: 0 },
  { level: 2, cells: 20, bias: 0.4, loops: 0, stars: 0 },
  { level: 3, cells: 30, bias: 0.5, loops: 0, stars: 0 },
  { level: 4, cells: 48, bias: 0.6, loops: 1, stars: 0 },
  { level: 5, cells: 64, bias: 0.65, loops: 1, stars: 0 },
  { level: 6, cells: 66, bias: 0.7, loops: 1, stars: 1 },
  { level: 7, cells: 100, bias: 0.75, loops: 2, stars: 1 },
  { level: 8, cells: 132, bias: 0.8, loops: 3, stars: 2 },
  { level: 9, cells: 170, bias: 0.85, loops: 3, stars: 3 },
  { level: 10, cells: 220, bias: 0.9, loops: 4, stars: 4 },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 3, teen: 5, adult: 6 };

/** Start / goal pairs: a friendly walker and what it is looking for. */
export const BUDDIES: [string, string][] = [
  ["🐭", "🧀"], ["🐶", "🦴"], ["🐝", "🌸"], ["🐰", "🥕"], ["🐵", "🍌"],
  ["🐻", "🍯"], ["🐢", "🥬"], ["🐱", "🐟"], ["🦊", "🍇"], ["🐷", "🍎"],
];

// ---- the maze ----

export const N = 1, E = 2, S = 4, W = 8;
export type Dir = 1 | 2 | 4 | 8;
const DIRS: Dir[] = [N, E, S, W];

export interface Maze {
  cols: number;
  rows: number;
  /** Per room, the sides without a wall (bit set of N, E, S, W). */
  open: Uint8Array;
  start: number;
  goal: number;
  /** Rooms holding a star. */
  items: number[];
  /** Fewest room-to-room steps for a run that picks up every star and ends in the goal. */
  optimal: number;
}

export const cellX = (m: Pick<Maze, "cols">, c: number) => c % m.cols;
export const cellY = (m: Pick<Maze, "cols">, c: number) => Math.floor(c / m.cols);

/** Room next to `c` through side `d` (not checked against walls or the border). */
export const step = (m: Pick<Maze, "cols">, c: number, d: Dir) => c + (d === E ? 1 : d === W ? -1 : d === S ? m.cols : -m.cols);

const inside = (m: Pick<Maze, "cols" | "rows">, c: number, d: Dir) => {
  const x = c % m.cols, y = Math.floor(c / m.cols);
  return d === N ? y > 0 : d === S ? y < m.rows - 1 : d === E ? x < m.cols - 1 : x > 0;
};
const opposite = (d: Dir): Dir => (d === N ? S : d === S ? N : d === E ? W : E);

/** Rooms reachable from `c` in one step. */
export function neighbours(m: Pick<Maze, "cols" | "open">, c: number): number[] {
  const out: number[] = [];
  for (const d of DIRS) if (m.open[c] & d) out.push(step(m, c, d));
  return out;
}

/** Columns x rows for about `cells` rooms, wider than tall by `aspect` (1..2.5, so a phone held sideways gets a long board). */
export function gridFor(cells: number, aspect: number): { cols: number; rows: number } {
  const a = Math.min(2.5, Math.max(1, aspect));
  const rows = Math.max(2, Math.round(Math.sqrt(cells / a)));
  return { cols: Math.max(rows, Math.round(cells / rows)), rows };
}

/** Growing-tree carver: `bias` is the chance to extend the newest room (long corridors, like a recursive backtracker); otherwise any room (short branches, like Prim). */
function carve(cols: number, rows: number, bias: number, rng: Rng): Uint8Array {
  const m = { cols, rows };
  const open = new Uint8Array(cols * rows);
  const seen = new Uint8Array(cols * rows);
  const first = Math.floor(rng() * cols * rows);
  const live = [first];
  seen[first] = 1;
  while (live.length) {
    const i = rng() < bias ? live.length - 1 : Math.floor(rng() * live.length);
    const c = live[i];
    const free = DIRS.filter(d => inside(m, c, d) && !seen[step(m, c, d)]);
    if (!free.length) {
      live.splice(i, 1);
      continue;
    }
    const d = free[Math.floor(rng() * free.length)];
    const n = step(m, c, d);
    open[c] |= d;
    open[n] |= opposite(d);
    seen[n] = 1;
    live.push(n);
  }
  return open;
}

/** Breadth-first distances (in room steps) from the given rooms; -1 where unreachable. */
export function distances(m: Pick<Maze, "cols" | "rows" | "open">, from: number[]): { dist: Int32Array; prev: Int32Array } {
  const dist = new Int32Array(m.cols * m.rows).fill(-1);
  const prev = new Int32Array(m.cols * m.rows).fill(-1);
  const queue = [...from];
  for (const c of from) dist[c] = 0;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    for (const n of neighbours(m, c)) {
      if (dist[n] >= 0) continue;
      dist[n] = dist[c] + 1;
      prev[n] = c;
      queue.push(n);
    }
  }
  return { dist, prev };
}

/** A shortest route from `a` to `b`, both included. */
export function shortestPath(m: Pick<Maze, "cols" | "rows" | "open">, a: number, b: number): number[] {
  const { prev } = distances(m, [a]);
  const path = [b];
  while (path[0] !== a) path.unshift(prev[path[0]]);
  return path;
}

const argmax = (d: Int32Array) => d.reduce((best, v, i) => (v > d[best] ? i : best), 0);
const edgeKey = (m: Pick<Maze, "cols" | "rows">, a: number, b: number) => (a < b ? a * m.cols * m.rows + b : b * m.cols * m.rows + a);

/** Number of walls knocked out beyond a spanning tree = independent loops. */
export const loopCount = (m: Pick<Maze, "cols" | "rows" | "open">) => {
  let edges = 0;
  for (let c = 0; c < m.cols * m.rows; c++) edges += ((m.open[c] & E) !== 0 ? 1 : 0) + ((m.open[c] & S) !== 0 ? 1 : 0);
  return edges - (m.cols * m.rows - 1);
};

/**
 * Opens one more wall so that part of the way gets a second route: the room pair must be far apart through the maze (a real
 * detour, not a 2x2 room) and the loop must pass over a stretch of the current solution. Returns false if no wall qualifies.
 */
function addLoop(m: Maze, rng: Rng): boolean {
  const solution = shortestPath(m, m.start, m.goal);
  const onWay = new Set<number>();
  for (let i = 1; i < solution.length; i++) onWay.add(edgeKey(m, solution[i - 1], solution[i]));
  const before = distances(m, [m.start]).dist[m.goal];
  const walls: [number, Dir][] = [];
  for (let c = 0; c < m.cols * m.rows; c++)
    for (const d of [E, S] as Dir[]) if (inside(m, c, d) && !(m.open[c] & d)) walls.push([c, d]);
  const order = shuffle(walls, rng);
  for (const minCycle of [Math.max(5, Math.round((m.cols + m.rows) / 2)), 4, 3]) {
    for (const [c, d] of order) {
      const n = step(m, c, d);
      const { dist, prev } = distances(m, [c]);
      if (dist[n] < minCycle) continue;
      let shares = false;
      for (let at = n; at !== c; at = prev[at]) if (onWay.has(edgeKey(m, at, prev[at]))) shares = true;
      if (!shares) continue;
      m.open[c] |= d;
      m.open[n] |= opposite(d);
      if (distances(m, [m.start]).dist[m.goal] >= 0.7 * before) return true;
      m.open[c] &= ~d;
      m.open[n] &= ~opposite(d);
    }
  }
  return false;
}

/** Rooms off the solution for the stars, spread out, dead ends preferred, so each star costs a real excursion. */
function placeStars(m: Maze, count: number, rng: Rng): number[] {
  if (!count) return [];
  const way = shortestPath(m, m.start, m.goal);
  const off = distances(m, way).dist;
  const fromStart = distances(m, [m.start]).dist, fromGoal = distances(m, [m.goal]).dist;
  // Not on any shortest route (loops give several), so picking a star always costs at least one extra there-and-back.
  const detour = (c: number) => fromStart[c] + fromGoal[c] > fromStart[m.goal];
  const reach = Math.max(...off) >= 2 ? 2 : 1;
  const pool = Array.from(off, (d, c) => (d >= reach && detour(c) ? c : -1)).filter(c => c >= 0);
  const chosen: number[] = [];
  while (chosen.length < count && pool.length) {
    const sample = shuffle(pool, rng).slice(0, 10);
    const known = [m.start, m.goal, ...chosen];
    const apart = known.map(c => distances(m, [c]).dist);
    let best = sample[0], bestScore = -1;
    for (const c of sample) {
      const deadEnd = neighbours(m, c).length === 1 ? 3 : 0;
      const score = Math.min(...apart.map(d => d[c])) + deadEnd + off[c];
      if (score > bestScore) { best = c; bestScore = score; }
    }
    chosen.push(best);
    pool.splice(pool.indexOf(best), 1);
  }
  return chosen;
}

/** Fewest steps from start through every star to the goal (stars are few, so every order is tried). */
export function tourLength(m: Pick<Maze, "cols" | "rows" | "open" | "start" | "goal" | "items">): number {
  const points = [m.start, ...m.items, m.goal];
  const d = points.map(p => distances(m, [p]).dist);
  const k = m.items.length;
  let best = Infinity;
  const walk = (at: number, left: number[], sum: number) => {
    if (!left.length) {
      best = Math.min(best, sum + d[at][m.goal]);
      return;
    }
    for (const j of left) walk(j, left.filter(x => x !== j), sum + d[at][points[j]]);
  };
  walk(0, Array.from({ length: k }, (_, i) => i + 1), 0);
  return best;
}

/** A fresh maze for a level. `aspect` is the board's long side over its short side; the view turns the maze to fit portrait screens. */
export function generate(cfg: MazeLevel, rng: Rng = Math.random, aspect = 1.4): Maze {
  const { cols, rows } = gridFor(cfg.cells, aspect);
  const m: Maze = { cols, rows, open: carve(cols, rows, cfg.bias, rng), start: 0, goal: 0, items: [], optimal: 0 };
  // Double sweep finds two ends of the longest corridor: start and goal as far apart as the maze allows.
  const a = argmax(distances(m, [Math.floor(rng() * cols * rows)]).dist);
  const b = argmax(distances(m, [a]).dist);
  [m.start, m.goal] = rng() < 0.5 ? [a, b] : [b, a];
  for (let i = 0; i < cfg.loops; i++) if (!addLoop(m, rng)) break;
  m.items = placeStars(m, cfg.stars, rng);
  m.optimal = tourLength(m);
  return m;
}

// ---- the pen ----

export type Axis = "h" | "v";

/** The pen rides the corridor centre lines: `path` is the chain of rooms walked (the pen is in the last one), `off` its distance from that room's centre along `axis`. */
export interface Pen {
  path: number[];
  axis: Axis;
  off: number;
}

export const newPen = (m: Pick<Maze, "start">): Pen => ({ path: [m.start], axis: "h", off: 0 });
export const head = (pen: Pen) => pen.path[pen.path.length - 1];

/** Slack so a finger wobbling on a room boundary does not flip the pen back and forth. */
const HYS = 0.06;
const REACH = 0.5 + HYS;
/** How far the pen may creep towards a wall (the wall is at 0.5): it stops short of it. */
const BLOCK = 0.2;

export function penPoint(m: Pick<Maze, "cols">, pen: Pen): { x: number; y: number } {
  const c = head(pen);
  const x = cellX(m, c) + 0.5, y = cellY(m, c) + 0.5;
  return pen.axis === "h" ? { x: x + pen.off, y } : { x, y: y + pen.off };
}

export interface Walked {
  cell: number;
  /** True when the pen went back over the room it had come from. */
  back: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Drags the pen towards the finger at (fx, fy), in room units (a room is 1x1, the first room's top-left corner is the origin).
 * The pen only ever slides along corridor centre lines, so walls simply stop it: it can leave a room through an open side
 * and nothing else, however fast or sloppy the finger moves. Returns the new pen, the rooms entered on the way, and how far
 * the finger is from the pen afterwards (large = the finger is pushing against a wall).
 */
export function movePen(m: Maze, pen: Pen, fx: number, fy: number): { pen: Pen; walked: Walked[]; gap: number } {
  const path = pen.path.slice();
  const walked: Walked[] = [];
  let { axis, off } = pen;
  for (let guard = 0; guard < 4 * m.cols * m.rows; guard++) {
    const c = path[path.length - 1];
    const o = m.open[c];
    const dx = fx - (cellX(m, c) + 0.5), dy = fy - (cellY(m, c) + 0.5);
    const tH = clamp(dx, o & W ? -REACH : -BLOCK, o & E ? REACH : BLOCK);
    const tV = clamp(dy, o & N ? -REACH : -BLOCK, o & S ? REACH : BLOCK);
    const dH = Math.hypot(dx - tH, dy), dV = Math.hypot(dx, dy - tV);
    // Stay on the current arm unless the finger is clearly nearer the other one; turning happens at the room centre.
    let ax = axis;
    if (axis === "h" ? dV < dH * 0.75 : dH < dV * 0.75) ax = axis === "h" ? "v" : "h";
    if (ax !== axis && Math.abs(off) > 0.3) {
      off = 0;
      continue;
    }
    const t = ax === "h" ? tH : tV;
    axis = ax;
    if (Math.abs(t) >= REACH) {
      const sign = t > 0 ? 1 : -1;
      const n = step(m, c, ax === "h" ? (sign > 0 ? E : W) : sign > 0 ? S : N);
      const back = path.length > 1 && path[path.length - 2] === n;
      if (back) path.pop();
      else path.push(n);
      walked.push({ cell: n, back });
      off = t - sign;
      continue;
    }
    off = t;
    break;
  }
  const next: Pen = { path, axis, off };
  const p = penPoint(m, next);
  return { pen: next, walked, gap: Math.hypot(fx - p.x, fy - p.y) };
}

// ---- scoring ----

const bandPace: Record<Band, number> = { tiny: 3, kid: 1.8, teen: 1.2, adult: 1 };

/** Seconds for an excellent run: a look over the maze (grows with its size) plus tracing the shortest tour (one room per ~0.45 s). */
export function parSeconds(cfg: Pick<MazeLevel, "cells">, optimal: number, band: Band): number {
  return (1.5 + 0.06 * cfg.cells + 0.45 * optimal) * bandPace[band];
}

/** Steps beyond the shortest tour that cost nothing: the odd dead end or step back is part of finding the way. */
const FREE_STEPS = 1.3;
/** Time is a minor factor in a maze: up to twice par scores 1, slower decays. Detours past the free steps lower the efficiency factor. */
export function runScore(par: number, seconds: number, optimal: number, moves: number): number {
  const time = Math.min(1, (2 * par) / Math.max(0.1, seconds));
  const eff = Math.min(1, (FREE_STEPS * optimal) / Math.max(optimal, moves));
  return time * eff ** 0.7;
}

export function starsForRun(par: number, seconds: number, optimal: number, moves: number): Stars {
  return starsFor(runScore(par, seconds, optimal, moves));
}
