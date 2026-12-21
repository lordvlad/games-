import { type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";

export const GAME_ID = "traffic";
export const MAX_LEVEL = 10;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };
/** The youngest band plays levels up to this one however far its rating climbs. */
export const TINY_CAP = 4;

export type Rng = () => number;

/** The board is SIZE x SIZE; the exit is the gap on the right edge of the red car's row. */
export const SIZE = 6;
/** Position of the red car when its front is at the exit (it covers the last two cells of its row). */
export const GOAL = SIZE - 2;

/**
 * A vehicle slides along one lane only: a row (`horiz`) or a column. Its place on the board is one number, the first cell it
 * covers along the lane, so a whole board is `Vehicle[]` plus `number[]` (one place per vehicle). Vehicle 0 is the red target car.
 */
export interface Vehicle {
  /** Row (horizontal vehicles) or column (vertical ones). */
  lane: number;
  /** Cells covered: cars 2, trucks 3. */
  len: 2 | 3;
  horiz: boolean;
}

export interface Puzzle {
  level: number;
  vehicles: Vehicle[];
  /** Start place of every vehicle. */
  start: number[];
  /** Fewest drags that bring the red car to the exit (found by search). */
  par: number;
  /** The level's window held; false when the generator had to settle for the deepest board it found. */
  inWindow: boolean;
}

// ---- levels ----

export interface Level {
  level: number;
  /** Vehicles on the board including the red car: fewest and most. */
  vehicles: [number, number];
  /** Most trucks (3 cells) among them. */
  trucks: number;
  /** Window for the fewest drags a solution needs. */
  moves: [number, number];
}

/**
 * Ten levels by the fewest drags a solution needs (one drag of any distance is one move) and by crowding. The windows were set
 * by measuring what the generator reaches within its climb budget (README has the figures): most boards land inside, the
 * hardest levels fall back to the deepest board found now and then.
 */
export const LEVELS: Level[] = [
  { level: 1, vehicles: [5, 6], trucks: 0, moves: [1, 3] },
  { level: 2, vehicles: [6, 8], trucks: 1, moves: [3, 4] },
  { level: 3, vehicles: [8, 9], trucks: 2, moves: [5, 6] },
  { level: 4, vehicles: [8, 10], trucks: 2, moves: [6, 8] },
  { level: 5, vehicles: [9, 10], trucks: 3, moves: [8, 10] },
  { level: 6, vehicles: [10, 11], trucks: 3, moves: [9, 11] },
  { level: 7, vehicles: [10, 12], trucks: 3, moves: [11, 12] },
  { level: 8, vehicles: [11, 12], trucks: 4, moves: [12, 13] },
  { level: 9, vehicles: [11, 12], trucks: 4, moves: [13, 15] },
  { level: 10, vehicles: [11, 12], trucks: 4, moves: [15, 60] },
];
export const levelCfg = (level: number): Level => LEVELS[Math.min(MAX_LEVEL, Math.max(1, Math.round(level))) - 1];

// ---- board ----

const CELLS = SIZE * SIZE;
/** Index (row * SIZE + column) of the k-th cell of vehicle `v` at place `p`. */
const cellOf = (v: Vehicle, p: number, k: number) => (v.horiz ? v.lane * SIZE + p + k : (p + k) * SIZE + v.lane);

/** Vehicle number + 1 on every cell it covers, 0 on empty cells. */
export function occupancy(vs: Vehicle[], pos: number[], into = new Uint8Array(CELLS)): Uint8Array {
  into.fill(0);
  for (let i = 0; i < vs.length; i++) for (let k = 0; k < vs[i].len; k++) into[cellOf(vs[i], pos[i], k)] = i + 1;
  return into;
}

/** Furthest places vehicle `i` can slide to either way (inclusive; the place it is at is inside) on an occupancy grid that holds it. */
export function slideRange(vs: Vehicle[], pos: number[], i: number, grid: Uint8Array): [number, number] {
  const v = vs[i];
  let lo = pos[i];
  while (lo > 0 && grid[cellOf(v, lo - 1, 0)] === 0) lo--;
  let hi = pos[i];
  while (hi < SIZE - v.len && grid[cellOf(v, hi, v.len)] === 0) hi++;
  return [lo, hi];
}

export const isSolved = (pos: number[]) => pos[0] === GOAL;

// ---- search ----

/**
 * A board is one integer: vehicle i's place is a digit in its own radix (a car has 5 places in its lane, a truck 4), so even
 * twelve cars fit a small integer and boards are cheap Map keys.
 */
class Codec {
  readonly radix: number[];
  readonly weight: number[];
  constructor(vs: Vehicle[]) {
    this.radix = vs.map(v => SIZE - v.len + 1);
    this.weight = [];
    let w = 1;
    for (const r of this.radix) {
      this.weight.push(w);
      w *= r;
    }
  }
  encode(pos: number[]) {
    return pos.reduce((k, p, i) => k + p * this.weight[i], 0);
  }
  decode(key: number, into: number[]) {
    for (let i = 0; i < this.radix.length; i++) {
      into[i] = key % this.radix[i];
      key = (key - into[i]) / this.radix[i];
    }
  }
}

/** Component size beyond which a layout is dropped (keeps generation fast; crowded boards stay far below). */
const MAX_STATES = 8000;

/** Scratch space shared by searches (they never overlap): the hash table of boards seen and the list of moves found. */
const TABLE = new Int32Array(1 << Math.ceil(Math.log2(MAX_STATES * 2)));
const TABLE_MASK = TABLE.length - 1;
const EDGE_FROM = new Int32Array(MAX_STATES * 24);
const EDGE_TO = new Int32Array(MAX_STATES * 24);

export interface Explored {
  codec: Codec;
  /** Every board reachable from the start, as keys. */
  keys: number[];
  /** Fewest drags to a solved board from each of them. */
  dist: Int16Array;
}

/**
 * Breadth-first search over boards (a move slides one vehicle any distance). Moves are reversible, so the boards reachable from
 * the start form one component; a second search from all its solved boards at once gives every board its optimal solution
 * length. Null when no board of the component is solved or it is too big.
 */
export function explore(vs: Vehicle[], start: number[], cap = MAX_STATES): Explored | null {
  const n = vs.length;
  const codec = new Codec(vs);
  const { weight, radix } = codec;
  // lane geometry: cell of place p is origin + p * stride
  const origin = vs.map(v => (v.horiz ? v.lane * SIZE : v.lane));
  const stride = vs.map(v => (v.horiz ? 1 : SIZE));
  const last = vs.map(v => SIZE - v.len);
  // open-addressing table: board key -> index into `keys` (+ 1)
  TABLE.fill(0);
  const keys = [codec.encode(start)];
  const slot = (k: number) => {
    let h = (Math.imul(k, 0x9e3779b1) >>> 7) & TABLE_MASK;
    while (TABLE[h] !== 0 && keys[TABLE[h] - 1] !== k) h = (h + 1) & TABLE_MASK;
    return h;
  };
  TABLE[slot(keys[0])] = 1;
  let edges = 0;
  const pos = new Array<number>(n);
  const grid = new Uint8Array(CELLS);
  for (let s = 0; s < keys.length; s++) {
    codec.decode(keys[s], pos);
    occupancy(vs, pos, grid);
    for (let i = 0; i < n; i++) {
      const o = origin[i];
      const d = stride[i];
      const len = vs[i].len;
      let lo = pos[i];
      while (lo > 0 && grid[o + (lo - 1) * d] === 0) lo--;
      let hi = pos[i];
      while (hi < last[i] && grid[o + (hi + len) * d] === 0) hi++;
      for (let q = lo; q <= hi; q++) {
        if (q === pos[i]) continue;
        const k = keys[s] + (q - pos[i]) * weight[i];
        const h = slot(k);
        let j = TABLE[h] - 1;
        if (j < 0) {
          if (keys.length >= cap) return null;
          j = keys.length;
          TABLE[h] = j + 1;
          keys.push(k);
        }
        if (edges >= EDGE_FROM.length) return null;
        EDGE_FROM[edges] = s;
        EDGE_TO[edges++] = j;
      }
    }
  }
  // adjacency lists (compressed rows) from the edge list
  const m = keys.length;
  const first = new Int32Array(m + 1);
  for (let e = 0; e < edges; e++) first[EDGE_FROM[e] + 1]++;
  for (let s = 0; s < m; s++) first[s + 1] += first[s];
  const fill = first.slice(0, m);
  const next = new Int32Array(edges);
  for (let e = 0; e < edges; e++) next[fill[EDGE_FROM[e]]++] = EDGE_TO[e];

  const dist = new Int16Array(m).fill(-1);
  const queue = new Int32Array(m);
  let tail = 0;
  for (let s = 0; s < m; s++) {
    if (keys[s] % radix[0] === GOAL) {
      dist[s] = 0;
      queue[tail++] = s;
    }
  }
  if (!tail) return null;
  for (let h = 0; h < tail; h++) {
    const s = queue[h];
    for (let e = first[s]; e < first[s + 1]; e++) {
      const u = next[e];
      if (dist[u] < 0) {
        dist[u] = dist[s] + 1;
        queue[tail++] = u;
      }
    }
  }
  return { codec, keys, dist };
}

/** Fewest drags that solve the board, or null when it cannot be solved. Stops as soon as a solved board turns up. */
export function solve(vs: Vehicle[], start: number[]): number | null {
  const n = vs.length;
  const codec = new Codec(vs);
  const seen = new Set<number>([codec.encode(start)]);
  let level: number[] = [codec.encode(start)];
  const pos = new Array<number>(n);
  const grid = new Uint8Array(CELLS);
  for (let d = 0; level.length; d++) {
    const nextLevel: number[] = [];
    for (const key of level) {
      codec.decode(key, pos);
      if (isSolved(pos)) return d;
      occupancy(vs, pos, grid);
      for (let i = 0; i < n; i++) {
        const [lo, hi] = slideRange(vs, pos, i, grid);
        for (let q = lo; q <= hi; q++) {
          const k = key + (q - pos[i]) * codec.weight[i];
          if (!seen.has(k)) {
            seen.add(k);
            nextLevel.push(k);
          }
        }
      }
    }
    level = nextLevel;
  }
  return null;
}

// ---- generation ----

const int = (n: number, rng: Rng) => Math.floor(rng() * n);
/** Mutations tried while a layout is still too easy; then the deepest board seen is used instead of failing. */
const STEPS = 70;
/** Changes in a row that bring no deeper board before the climb starts over from a new layout. */
const STALL = 18;
/** Share of vehicles lying across (horizontal), and of the vehicles that are trucks while the level allows any. */
const HORIZONTAL = 0.4;
const TRUCK = 0.35;

/** Drops one more random vehicle on free cells of `grid` (kept up to date); false when it found no room. None may lie along the red car's row. */
function addVehicle(vs: Vehicle[], pos: number[], grid: Uint8Array, trucks: number, rng: Rng): boolean {
  for (let tries = 0; tries < 80; tries++) {
    const horiz = rng() < HORIZONTAL;
    const len = trucks > 0 && rng() < TRUCK ? 3 : 2;
    const lane = int(SIZE, rng);
    if (horiz && lane === vs[0].lane) continue;
    const p = int(SIZE - len + 1, rng);
    const v: Vehicle = { lane, len, horiz };
    let free = true;
    for (let k = 0; k < len; k++) free = free && grid[cellOf(v, p, k)] === 0;
    if (!free) continue;
    vs.push(v);
    pos.push(p);
    for (let k = 0; k < len; k++) grid[cellOf(v, p, k)] = vs.length;
    return true;
  }
  return false;
}

/** A random solved board: the red car at the exit and the other vehicles dropped on free cells. */
function randomLayout(cfg: Level, rng: Rng): { vs: Vehicle[]; pos: number[] } {
  const vs: Vehicle[] = [{ lane: 2 + int(2, rng), len: 2, horiz: true }];
  const pos = [GOAL];
  const grid = occupancy(vs, pos);
  const want = cfg.vehicles[0] + int(cfg.vehicles[1] - cfg.vehicles[0] + 1, rng);
  let trucks = cfg.trucks;
  while (vs.length < want && addVehicle(vs, pos, grid, trucks, rng)) if (vs[vs.length - 1].len === 3) trucks--;
  return { vs, pos };
}

/** A change to a board: a random other vehicle in place of one (or one more while the level wants more); the red car stays put. */
function mutate(cfg: Level, vs: Vehicle[], pos: number[], rng: Rng): { vs: Vehicle[]; pos: number[] } {
  const nv = vs.slice();
  const np = pos.slice();
  const grow = nv.length < cfg.vehicles[0] || (nv.length < cfg.vehicles[1] && rng() < 0.3);
  if (!grow) {
    const i = 1 + int(nv.length - 1, rng);
    nv.splice(i, 1);
    np.splice(i, 1);
  }
  addVehicle(nv, np, occupancy(nv, np), cfg.trucks - nv.filter(v => v.len === 3).length, rng);
  return { vs: nv, pos: np };
}

/** A layout searched whole: every board of its component with its optimal length, and one of the deepest boards. */
interface Searched {
  vs: Vehicle[];
  ex: Explored;
  depth: number;
  deepest: number[];
}

function search(vs: Vehicle[], pos: number[], rng: Rng): Searched | null {
  const ex = explore(vs, pos);
  if (!ex) return null;
  const depth = ex.dist.reduce((m, d) => Math.max(m, d), 0);
  const deepest = new Array<number>(vs.length);
  ex.codec.decode(ex.keys[pickAt(ex, depth, rng)], deepest);
  return { vs, ex, depth, deepest };
}

/** A random board of the component at optimal length `d`. */
function pickAt(ex: Explored, d: number, rng: Rng): number {
  const states: number[] = [];
  for (let s = 0; s < ex.keys.length; s++) if (ex.dist[s] === d) states.push(s);
  return states[int(states.length, rng)];
}

/**
 * A puzzle for the level. A random solved board is searched whole: the search gives every reachable board its optimal length,
 * so a start is picked among the boards inside the level's window (a distance first, then a board at it, so the long ones are
 * not drowned by the many short ones). While even the deepest board is too easy, one vehicle of the layout is swapped (starting
 * from that deepest board) and the change kept when the new layout is at least as deep: a hill climb towards crowded,
 * interlocked boards, which drifts sideways over plateaus. A climb that stalls restarts from a new layout. After STEPS changes
 * the deepest board seen is used instead of failing. `rng` makes it reproducible; the youngest band never gets past TINY_CAP.
 */
export function generate(level: number, rng: Rng = Math.random, band?: Band): Puzzle {
  const cfg = levelCfg(band === "tiny" ? Math.min(level, TINY_CAP) : level);
  const [lo, hi] = cfg.moves;
  const fresh = (): Searched => {
    for (;;) {
      const first = randomLayout(cfg, rng);
      const found = search(first.vs, first.pos, rng);
      if (found) return found;
    }
  };
  let cur = fresh();
  let best = cur;
  let stalled = 0;
  for (let step = 0; step < STEPS && best.depth < lo; step++) {
    const m = mutate(cfg, cur.vs, cur.deepest, rng);
    const next = search(m.vs, m.pos, rng);
    if (next && next.depth >= cur.depth) {
      stalled = next.depth > cur.depth ? 0 : stalled + 1;
      cur = next;
    } else stalled++;
    if (cur.depth > best.depth) best = cur;
    if (stalled >= STALL) {
      cur = fresh();
      stalled = 0;
    }
  }
  const inWindow = best.depth >= lo;
  const par = inWindow ? lo + int(Math.min(hi, best.depth) - lo + 1, rng) : best.depth;
  const start = new Array<number>(best.vs.length);
  best.ex.codec.decode(best.ex.keys[pickAt(best.ex, par, rng)], start);
  return { level, vehicles: best.vs, start, par, inWindow };
}

// ---- playing ----

/** One game of one puzzle: where the vehicles are, drags made (undone ones and restarts included) and what undo can take back. */
export interface Play {
  pos: number[];
  moves: number;
  history: { vehicle: number; from: number }[];
}

export const begin = (p: Puzzle): Play => ({ pos: p.start, moves: 0, history: [] });

/** Where a dragged vehicle settles when let go at fractional place `at`: nearest place inside its free range. */
export function settle(vs: Vehicle[], play: Play, i: number, at: number): number {
  const [lo, hi] = slideRange(vs, play.pos, i, occupancy(vs, play.pos));
  return Math.min(hi, Math.max(lo, Math.round(at)));
}

/** A drag of vehicle `i` ends at fractional place `at`. It counts as a move only when the vehicle ended somewhere else than it began. */
export function release(vs: Vehicle[], play: Play, i: number, at: number): Play {
  const to = settle(vs, play, i, at);
  if (to === play.pos[i]) return play;
  const pos = play.pos.slice();
  pos[i] = to;
  return { pos, moves: play.moves + 1, history: [...play.history, { vehicle: i, from: play.pos[i] }] };
}

/** Takes the last move back; the move stays counted (a puzzle cannot be explored for free). */
export function undo(play: Play): Play {
  const last = play.history[play.history.length - 1];
  if (!last) return play;
  const pos = play.pos.slice();
  pos[last.vehicle] = last.from;
  return { pos, moves: play.moves, history: play.history.slice(0, -1) };
}

/** Back to the start layout; the moves made so far stay counted. */
export const restart = (p: Puzzle, play: Play): Play => (play.history.length ? { pos: p.start, moves: play.moves, history: [] } : play);

// ---- stars ----

/** Moves over par that still earn 3 stars: a little more at higher levels, where the optimum is harder to see. */
export const slack = (level: number) => 1 + Math.floor((Math.max(1, level) - 1) / 3);
export const threeStarMoves = (par: number, level: number) => par + slack(level);
export const twoStarMoves = (par: number, level: number) => Math.max(threeStarMoves(par, level) + 1, Math.ceil((par * 8) / 5));

export const starsForMoves = (moves: number, par: number, level: number): Stars => (moves <= threeStarMoves(par, level) ? 3 : moves <= twoStarMoves(par, level) ? 2 : 1);
