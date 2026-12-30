import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";
import { asGraph, cubeGraph, gridGraph, type Graph, type Shape } from "./graph";

export const GAME_ID = "friends";
export const MAX_LEVEL = 13;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 6 };

export type Rng = () => number;

/**
 * Number Link / Flow Free with emoji: dots, every friend (emoji) twice. Join each pair with a path along the edges; paths never touch
 * or cross, and **every dot is used** (the classic book rule, on all levels). Every puzzle has exactly one solution, proved by
 * `countSolutions` at generation time, so the board check is a plain validity check (`validate`) that would accept any valid cover;
 * with a unique solution that is the stored one.
 *
 * The engine works on an adjacency graph (`./graph`): levels 1-10 play on the flat n x n grid, levels 11-13 on the three visible
 * faces of a cube (isometric view), where paths also cross the folds and the corner has a triangle of three mutually adjacent dots.
 * The solver, the generator and the pen rules never look at coordinates, so any graph would do.
 */

// ---------------------------------------------------------------- levels

/** One board shape a level may draw: `n` x `n` dots (cube: `n` x `n` on each of the three faces) and `pairs` pairs of friends. */
export interface Variant {
  n: number;
  pairs: number;
  /** The board is the cube surface of face size `n` instead of the flat grid. */
  cube?: boolean;
}

export interface Level {
  level: number;
  variants: Variant[];
  /** Fewest dots a path may have (2 = the two friends may sit next to each other and still have to walk round). */
  minLen: number;
  /** How many of the friends are look-alikes (cat / tiger / lion faces) rather than clearly different animals. */
  alike: number;
}

/**
 * Thirteen levels, all "cover every dot": 3x3 with 2 pairs up to 8x8 with 8-9, then the cube surface (3 n^2 dots): n = 3, 4, 5 with
 * 3-4, 5-6 and 8-9 pairs. The more friends on a given board, the shorter the paths and the more forced the solution, so the tightest
 * boards come first at each size. On the 75 dots of n = 5, seven pairs have a unique solution so rarely that generation took about
 * 150 ms (p99) on a desktop; eight and nine take about 40 ms.
 */
export const LEVELS: Level[] = [
  { level: 1, variants: [{ n: 3, pairs: 2 }], minLen: 3, alike: 0 },
  { level: 2, variants: [{ n: 4, pairs: 3 }], minLen: 3, alike: 0 },
  { level: 3, variants: [{ n: 4, pairs: 4 }], minLen: 3, alike: 0 },
  { level: 4, variants: [{ n: 5, pairs: 4 }], minLen: 3, alike: 0 },
  { level: 5, variants: [{ n: 5, pairs: 5 }], minLen: 2, alike: 2 },
  { level: 6, variants: [{ n: 6, pairs: 5 }, { n: 6, pairs: 6 }], minLen: 2, alike: 3 },
  { level: 7, variants: [{ n: 6, pairs: 6 }], minLen: 2, alike: 4 },
  { level: 8, variants: [{ n: 7, pairs: 6 }, { n: 7, pairs: 7 }], minLen: 2, alike: 5 },
  { level: 9, variants: [{ n: 7, pairs: 7 }, { n: 7, pairs: 8 }, { n: 8, pairs: 8 }], minLen: 2, alike: 6 },
  { level: 10, variants: [{ n: 8, pairs: 8 }, { n: 8, pairs: 9 }], minLen: 2, alike: 8 },
  { level: 11, variants: [{ n: 3, pairs: 3, cube: true }, { n: 3, pairs: 4, cube: true }], minLen: 2, alike: 3 },
  { level: 12, variants: [{ n: 4, pairs: 5, cube: true }, { n: 4, pairs: 6, cube: true }], minLen: 2, alike: 6 },
  { level: 13, variants: [{ n: 5, pairs: 8, cube: true }, { n: 5, pairs: 9, cube: true }], minLen: 2, alike: 8 },
];
export const levelCfg = (level: number): Level => LEVELS[Math.min(MAX_LEVEL, Math.max(1, Math.round(level))) - 1];

// ---------------------------------------------------------------- friends and colours

/** Clearly different friends (levels 1-4 use only these). No joined (ZWJ) emoji: old phones draw them as two symbols. */
export const DISTINCT = ["🐶", "🐱", "🐸", "🐵", "🐘", "🦆", "🐙", "🐢", "🐝", "🐳", "🦋", "🐧", "🐔", "🦒", "🐞", "🍎", "🍌", "🍓"];
/** Groups that look alike at a glance; higher levels draw several friends from the same group. */
export const LOOKALIKES = [
  ["🐱", "🐯", "🦁", "🐈"],
  ["🐶", "🐺", "🦊", "🐕"],
  ["🐭", "🐹", "🐰", "🐀"],
  ["🐻", "🐼", "🐨", "🐷"],
  ["🐮", "🐴", "🦓", "🐗"],
  ["🐵", "🙈", "🐒", "🦍"],
];

/** Soft but clearly different path colours (nine pairs at most); the friend is the second cue for colour-blind players. */
export const PALETTE = ["#f28f86", "#f5b361", "#e6cc4f", "#a3d65e", "#5ec28a", "#4fc3c8", "#6fa0ef", "#a186e8", "#ec86c2"];

/** `count` different friends; `alike` of them from look-alike groups (as many whole groups of 2-4 as fit), the rest clearly different. */
export function pickFriends(count: number, alike: number, rng: Rng = Math.random): string[] {
  const out: string[] = [];
  const want = Math.min(alike, count);
  for (const group of shuffle(LOOKALIKES, rng)) {
    if (out.length >= want) break;
    const take = Math.min(group.length, Math.max(2, Math.min(3, want - out.length)), count - out.length);
    for (const e of shuffle(group, rng).slice(0, take)) out.push(e);
  }
  for (const e of shuffle(DISTINCT, rng)) {
    if (out.length >= count) break;
    if (!out.includes(e) && !LOOKALIKES.some(g => g.includes(e) && out.some(o => g.includes(o)))) out.push(e);
  }
  return shuffle(out, rng);
}

// ---------------------------------------------------------------- puzzle

/** Cells are numbered by the board's graph: row by row on the grid (cell = row * n + col), face by face on the cube. */
export interface Pair {
  a: number;
  b: number;
  emoji: string;
}

export interface Puzzle {
  level: number;
  /** Grid: dots per side. Cube: cells per side of each face. */
  n: number;
  /** The board is the cube surface (3 n^2 dots) instead of the flat n x n grid. */
  cube?: boolean;
  pairs: Pair[];
  /** The one solution: a path per pair from `a` to `b`. */
  solution: number[][];
}

/** The graph a puzzle is played on. */
export const graphOf = (p: Pick<Puzzle, "n" | "cube">): Graph => (p.cube ? cubeGraph(p.n) : gridGraph(p.n));

/** Orthogonal neighbours of every cell of a board (a `Graph`, or `n` for the flat n x n grid). */
export const neighbours = (shape: Shape): number[][] => asGraph(shape).nb;
export const adjacent = (shape: Shape, a: number, b: number) => asGraph(shape).nb[a].includes(b);

// ---------------------------------------------------------------- solver

export interface SolveResult {
  /** Solutions found, at most `limit`. */
  count: number;
  /** The first solution found: a path per pair from `a` to `b`. */
  solution: number[][] | null;
  /** The node budget ran out before the search finished (the count is then not final). */
  aborted: boolean;
  /** Search nodes visited (a measure of how much backtracking the board needs). */
  nodes: number;
}

/**
 * Counts the ways to join every pair with disjoint paths that together use every cell (stops at `limit`). Works on any graph.
 *
 * The board is read as a choice of edges: every friend takes exactly one edge, every other cell exactly two, and the chosen edges
 * must form no cycle and never link one pair's friend to another's. Unit propagation does most of the work: a cell that has all
 * its edges drops the rest, a cell that has only as many edges left as it needs takes them all (so a cell with two ways in is a
 * forced stretch of path), and an edge that would close a loop or join two different pairs is dropped. Branching picks a cell
 * with the fewest edges to spare, preferring one that already lies on a path, and tries an edge in then out. `maxNodes` bounds the
 * work; the result says when it was hit.
 */
export function countSolutions(shape: Shape, ends: readonly (readonly [number, number])[], limit = 2, maxNodes = 400_000): SolveResult {
  const { size: N, nb } = asGraph(shape);
  const eu: number[] = [];
  const ev: number[] = [];
  const inc: number[][] = Array.from({ length: N }, () => []);
  for (let u = 0; u < N; u++) {
    for (const v of nb[u]) {
      if (u < v) {
        inc[u].push(eu.length);
        inc[v].push(eu.length);
        eu.push(u);
        ev.push(v);
      }
    }
  }
  const E = eu.length;
  /** Per edge: 0 undecided, 1 on a path, 2 not used. */
  const state = new Uint8Array(E);
  /** Links a cell needs (1 for a friend, 2 otherwise), has, and could still get. */
  const need = new Uint8Array(N).fill(2);
  const have = new Uint8Array(N);
  const open = new Uint8Array(N);
  /** The pair a friend belongs to, -1 for other cells. */
  const pairOf = new Int16Array(N).fill(-1);
  ends.forEach(([a, b], i) => {
    need[a] = need[b] = 1;
    pairOf[a] = pairOf[b] = i;
  });
  for (let c = 0; c < N; c++) open[c] = inc[c].length;
  /** For the two tips of a growing stretch of path: the cell at the other end of it. */
  const far = new Int16Array(N);
  for (let c = 0; c < N; c++) far[c] = c;

  // undo trail: one entry per decided edge (a >= 0: the edge joined the stretches with tips a and b, whose old far ends are saved)
  const tEdge = new Int32Array(E + 1);
  const tA = new Int16Array(E + 1);
  const tB = new Int16Array(E + 1);
  const tFarA = new Int16Array(E + 1);
  const tFarB = new Int16Array(E + 1);
  let top = 0;

  // cells whose surroundings changed and must be looked at again
  const queue = new Int16Array(N + 1);
  const queued = new Uint8Array(N);
  let qHead = 0;
  let qLen = 0;
  const enqueue = (c: number) => {
    if (queued[c]) return;
    queued[c] = 1;
    queue[(qHead + qLen++) % queue.length] = c;
  };
  const flush = () => {
    while (qLen) {
      queued[queue[qHead]] = 0;
      qHead = (qHead + 1) % queue.length;
      qLen--;
    }
  };

  /** Could an edge between the tips `u` and `v` be on a path: not a loop, and not between two different pairs' friends. */
  const linkable = (u: number, v: number) => {
    const a = far[u];
    const b = far[v];
    if (a === v) return false;
    const pa = pairOf[a];
    const pb = pairOf[b];
    return pa < 0 || pb < 0 || pa === pb;
  };

  const decide = (e: number, used: boolean): boolean => {
    if (state[e] !== 0) return state[e] === (used ? 1 : 2);
    const u = eu[e];
    const v = ev[e];
    state[e] = used ? 1 : 2;
    open[u]--;
    open[v]--;
    tEdge[top] = e;
    tA[top] = -1;
    if (used) {
      if (have[u] >= need[u] || have[v] >= need[v] || !linkable(u, v)) {
        top++;
        return false;
      }
      const a = far[u];
      const b = far[v];
      tA[top] = a;
      tB[top] = b;
      tFarA[top] = far[a];
      tFarB[top] = far[b];
      have[u]++;
      have[v]++;
      far[a] = b;
      far[b] = a;
    }
    top++;
    enqueue(u);
    enqueue(v);
    return true;
  };

  const undoTo = (to: number) => {
    flush();
    while (top > to) {
      top--;
      const e = tEdge[top];
      if (tA[top] >= 0) {
        have[eu[e]]--;
        have[ev[e]]--;
        far[tB[top]] = tFarB[top];
        far[tA[top]] = tFarA[top];
      }
      state[e] = 0;
      open[eu[e]]++;
      open[ev[e]]++;
    }
  };

  const propagate = (): boolean => {
    while (qLen) {
      const c = queue[qHead];
      qHead = (qHead + 1) % queue.length;
      qLen--;
      queued[c] = 0;
      const h = have[c];
      const o = open[c];
      const nd = need[c];
      let ok = h <= nd && h + o >= nd;
      if (ok && o > 0) {
        // all links in: drop the rest; no spare edge: take them all; otherwise c is a tip and may rule edges out
        for (const e of inc[c]) {
          if (state[e] !== 0) continue;
          const w = eu[e] === c ? ev[e] : eu[e];
          if (h === nd) ok = decide(e, false);
          else if (h + o === nd) ok = decide(e, true);
          else if (have[w] >= need[w] || !linkable(c, w)) ok = decide(e, false);
          if (!ok) break;
        }
      }
      if (!ok) {
        flush();
        return false;
      }
    }
    return true;
  };

  let count = 0;
  let solution: number[][] | null = null;
  let nodes = 0;
  let aborted = false;

  const search = (): void => {
    if (aborted || count >= limit) return;
    if (++nodes > maxNodes) {
      aborted = true;
      return;
    }
    let best = -1;
    let bestKey = Infinity;
    for (let c = 0; c < N; c++) {
      if (open[c] === 0) continue;
      const key = (open[c] - (need[c] - have[c])) * 10 + (have[c] === 0 ? 5 : 0) + open[c];
      if (key < bestKey) {
        bestKey = key;
        best = c;
      }
    }
    if (best < 0) {
      // every edge decided, so every cell has its links: stretches of path between partners, no loops
      count++;
      solution ??= ends.map(([a, b]) => {
        const path = [a];
        for (let prev = -1, cur = a; cur !== b; ) {
          const e = inc[cur].find(x => state[x] === 1 && (eu[x] === cur ? ev[x] : eu[x]) !== prev)!;
          prev = cur;
          cur = eu[e] === cur ? ev[e] : eu[e];
          path.push(cur);
        }
        return path;
      });
      return;
    }
    const e = inc[best].find(x => state[x] === 0)!;
    const mark = top;
    for (const used of [true, false]) {
      if (decide(e, used) && propagate()) search();
      undoTo(mark);
      if (aborted || count >= limit) return;
    }
  };

  for (let c = 0; c < N; c++) enqueue(c);
  if (propagate()) search();
  return { count, solution, aborted, nodes };
}

// ---------------------------------------------------------------- generator

/**
 * A random partition of a board into `k` simple paths of at least `minLen` cells, none of which touches itself (no two cells of one
 * path are neighbours unless they are consecutive: an induced path of the graph, which on the cube also forbids bending round the
 * corner triangle), or null when this attempt gets stuck. That is the convention of printed Number Link books, and it is what makes
 * uniqueness likely: a path running alongside itself can nearly always be rerouted.
 *
 * Partitions into exactly `k` such paths are rare, partitions into a few more are not, so `k + spare` paths are grown and joined
 * down to `k`. Paths grow one after another from a free cell with the fewest free neighbours (dead ends first), towards random
 * target lengths, stepping mostly to the neighbour with the fewest free neighbours of its own so that paths hug walls and each
 * other; a path that leaves the free cells in pieces too small to be paths, or too many, is grown again; cells left over are
 * absorbed by neighbouring path ends. Then paths whose ends touch are joined (when the result is still induced) until `k` are left.
 */
export function layout(shape: Shape, k: number, minLen: number, rng: Rng, spare = 2): number[][] | null {
  const { size: N, nb } = asGraph(shape);
  const total = Math.min(k + spare, Math.floor(N / minLen));
  const free = new Uint8Array(N).fill(1);
  const own = new Int16Array(N).fill(-1);
  const comp = new Int16Array(N);
  const stack = new Int16Array(N);
  const deg = (c: number) => {
    let d = 0;
    for (const x of nb[c]) d += free[x];
    return d;
  };
  /** Cell `c` may follow end `e` of path `i` without touching that path anywhere else. */
  const fits = (c: number, e: number, i: number) => {
    for (const x of nb[c]) if (x !== e && own[x] === i) return false;
    return true;
  };
  /** The option with the fewest free neighbours of its own (random among ties). */
  const tightest = (opts: number[]) => {
    let best = opts[0];
    let bd = 9;
    let ties = 0;
    for (const c of opts) {
      const d = deg(c);
      if (d < bd) {
        bd = d;
        best = c;
        ties = 1;
      } else if (d === bd && rng() * ++ties < 1) best = c;
    }
    return best;
  };
  /** The free cells fall into at most `left` pieces, each big enough for a path. */
  const roomy = (left: number) => {
    comp.fill(-1);
    let pieces = 0;
    for (let c = 0; c < N; c++) {
      if (!free[c] || comp[c] >= 0) continue;
      let sp = 0;
      let size = 0;
      stack[sp++] = c;
      comp[c] = pieces;
      while (sp) {
        size++;
        for (const d of nb[stack[--sp]])
          if (free[d] && comp[d] < 0) {
            comp[d] = pieces;
            stack[sp++] = d;
          }
      }
      if (size < minLen) return false;
      pieces++;
    }
    return pieces <= left;
  };
  const lens = new Array<number>(total).fill(minLen);
  for (let extra = N - total * minLen; extra > 0; extra--) lens[Math.floor(rng() * total)]++;
  let paths: number[][] = [];
  for (let i = 0; i < total; i++) {
    let grown: number[] | null = null;
    for (let attempt = 0; attempt < 6 && !grown; attempt++) {
      const deadest: number[] = [];
      let sd = 9;
      for (let c = 0; c < N; c++) {
        if (!free[c]) continue;
        const d = deg(c);
        if (d < sd) {
          sd = d;
          deadest.length = 0;
        }
        if (d === sd) deadest.push(c);
      }
      if (!deadest.length) return null;
      const start = deadest[Math.floor(rng() * deadest.length)];
      const path = [start];
      free[start] = 0;
      own[start] = i;
      while (path.length < lens[i]) {
        const tip = path[path.length - 1];
        const opts = nb[tip].filter(c => free[c] && fits(c, tip, i));
        if (!opts.length) break;
        const next = rng() < 0.8 ? tightest(opts) : opts[Math.floor(rng() * opts.length)];
        path.push(next);
        free[next] = 0;
        own[next] = i;
      }
      if (path.length >= minLen && (i === total - 1 || roomy(total - i - 1))) grown = path;
      else {
        for (const c of path) {
          free[c] = 1;
          own[c] = -1;
        }
      }
    }
    if (!grown) return null;
    paths.push(grown);
  }
  // leftovers join a neighbouring path end
  const order = paths.map((_, i) => i);
  for (let moved = true; moved; ) {
    moved = false;
    for (let c = 0; c < N; c++) {
      if (!free[c]) continue;
      for (const i of shuffle(order, rng)) {
        const p = paths[i];
        const first = p[0];
        const last = p[p.length - 1];
        if (nb[c].includes(last) && fits(c, last, i)) p.push(c);
        else if (nb[c].includes(first) && fits(c, first, i)) p.unshift(c);
        else continue;
        free[c] = 0;
        own[c] = i;
        moved = true;
        break;
      }
    }
  }
  if (free.includes(1)) return null;
  // join paths whose ends touch, keeping every path induced, until k are left
  const at = new Int16Array(N);
  const induced = (cells: readonly number[]) => {
    cells.forEach((c, j) => (at[c] = j));
    return cells.every((c, j) => nb[c].every(x => Math.abs(at[x] - j) <= 1 || !cells.includes(x)));
  };
  while (paths.length > k) {
    const joins: number[][] = [];
    for (let i = 0; i < paths.length; i++) {
      for (let j = 0; j < paths.length; j++) {
        if (i === j) continue;
        const last = paths[i][paths[i].length - 1];
        if (nb[last].includes(paths[j][0])) joins.push([i, j, 0]);
        else if (nb[last].includes(paths[j][paths[j].length - 1])) joins.push([i, j, 1]);
      }
    }
    let joined: number[] | null = null;
    for (const [i, j, flip] of shuffle(joins, rng)) {
      const merged = [...paths[i], ...(flip ? [...paths[j]].reverse() : paths[j])];
      if (induced(merged)) {
        paths = paths.filter((_, t) => t !== i && t !== j);
        joined = merged;
        break;
      }
    }
    if (!joined) return null;
    paths.push(joined);
  }
  return paths.every(p => p.length >= minLen) ? paths : null;
}

/** Node budget for one uniqueness check; a layout that needs more is dropped (the common case finishes in a few hundred nodes). */
const SOLVER_NODES = 1_500;

/** A random puzzle of the level with exactly one solution. */
export function generate(level: number, rng: Rng = Math.random): Puzzle {
  const cfg = levelCfg(level);
  const { n, pairs: k, cube } = cfg.variants[Math.floor(rng() * cfg.variants.length)];
  const graph = cube ? cubeGraph(n) : gridGraph(n);
  for (;;) {
    const paths = layout(graph, k, cfg.minLen, rng);
    if (!paths) continue;
    const r = countSolutions(graph, paths.map(p => [p[0], p[p.length - 1]] as const), 2, SOLVER_NODES);
    if (r.count !== 1 || r.aborted) continue;
    const emoji = pickFriends(k, cfg.alike, rng);
    const order = shuffle(paths.map((_, i) => i), rng);
    const solution = order.map(i => (rng() < 0.5 ? paths[i] : [...paths[i]].reverse()));
    return { level: cfg.level, n, ...(cube ? { cube } : {}), pairs: solution.map((p, i) => ({ a: p[0], b: p[p.length - 1], emoji: emoji[i] })), solution };
  }
}

// ---------------------------------------------------------------- playing

/**
 * What the player has drawn: one path per pair (same order as `Puzzle.pairs`). `[]` is nothing, `[x]` just the pressed friend; a
 * path starts on one of its two friends (whichever was pressed) and grows one neighbouring dot at a time. The pointer functions below
 * never mutate: they return new arrays, so the component can keep them in state.
 *
 * The rules of the pen (Flow Free behaviour, documented in the README):
 * - pressing a friend starts that pair's path afresh from it (an old path of the pair is dropped, so a tap on a friend clears it);
 * - pressing the body of a path keeps it up to that dot and goes on from there; letting go without moving clears the whole path;
 * - stepping onto an empty dot extends the path; stepping back onto the path's own dot retracts it to there;
 * - stepping onto the body of another path cuts that path back to just before the dot (a mistake); other friends are never cut;
 * - reaching the partner joins the pair, and a joined path only accepts retracting.
 */
export type Paths = number[][];
export const emptyPaths = (p: Puzzle): Paths => p.pairs.map(() => []);

/** The pair whose friend sits on `cell`, or -1. */
export const friendAt = (p: Puzzle, cell: number) => p.pairs.findIndex(q => q.a === cell || q.b === cell);

/** A path that runs from one friend of the pair to the other. */
export const isJoined = (q: Pair, path: readonly number[]) => path.length >= 2 && ((path[0] === q.a && path[path.length - 1] === q.b) || (path[0] === q.b && path[path.length - 1] === q.a));

/** Which pair uses each cell (friends always count for their pair), -1 for an empty dot. */
export function ownerMap(p: Puzzle, paths: readonly number[][]): Int8Array {
  const owner = new Int8Array(graphOf(p).size).fill(-1);
  p.pairs.forEach((q, i) => {
    owner[q.a] = i;
    owner[q.b] = i;
  });
  paths.forEach((path, i) => path.forEach(c => (owner[c] = i)));
  return owner;
}

export interface Press {
  paths: Paths;
  /** The pair being drawn. */
  active: number;
  /** The press was on a path's body: letting go without moving clears that path. */
  tap: boolean;
}

/** A finger goes down on `cell`: starts or takes up a path, or null when the dot is empty. */
export function press(p: Puzzle, paths: Paths, cell: number): Press | null {
  const next = paths.slice();
  const f = friendAt(p, cell);
  if (f >= 0) {
    next[f] = [cell];
    return { paths: next, active: f, tap: false };
  }
  const owner = ownerMap(p, paths)[cell];
  if (owner < 0) return null;
  next[owner] = paths[owner].slice(0, paths[owner].indexOf(cell) + 1);
  return { paths: next, active: owner, tap: true };
}

export interface Step {
  paths: Paths;
  /** `extend`: a dot was added; `retract`: the path went back; `none`: nothing changed (a refused step, or not a neighbour). */
  kind: "none" | "extend" | "retract";
  /** The pair whose path this step cut back (a mistake), or -1. */
  cut: number;
  /** The step reached the partner friend. */
  joined: boolean;
}

/** The pen of pair `k` moves to `cell`, a neighbour of its tip. */
export function drag(p: Puzzle, paths: Paths, k: number, cell: number): Step {
  const none: Step = { paths, kind: "none", cut: -1, joined: false };
  const path = paths[k];
  const tip = path[path.length - 1];
  if (tip === undefined || !adjacent(graphOf(p), tip, cell)) return none;
  const next = paths.slice();
  const at = path.indexOf(cell);
  if (at >= 0) {
    next[k] = path.slice(0, at + 1);
    return { paths: next, kind: "retract", cut: -1, joined: false };
  }
  if (isJoined(p.pairs[k], path)) return none;
  const f = friendAt(p, cell);
  if (f >= 0 && f !== k) return none;
  let cut = -1;
  if (f < 0) {
    const owner = ownerMap(p, paths)[cell];
    if (owner >= 0) {
      cut = owner;
      next[owner] = paths[owner].slice(0, paths[owner].indexOf(cell));
    }
  }
  next[k] = [...path, cell];
  return { paths: next, kind: "extend", cut, joined: f === k };
}

/** The finger lifts: a tap on a body clears the path; a stub of just the friend is dropped. */
export function release(paths: Paths, k: number, tap: boolean): Paths {
  if (!tap && paths[k].length >= 2) return paths;
  const next = paths.slice();
  next[k] = [];
  return next;
}

/**
 * The neighbour of `tip` the finger at (x, y) points to, or -1 while it is still on the tip's dot. Cells are 1 x 1 and cell c covers
 * [col, col + 1) x [row, row + 1). The finger must be 0.6 from the tip's centre (0.1 into the next dot) before it steps, and the
 * dominant axis wins, so a wobbling diagonal never skips a dot and never flaps between two; call it again for a fast finger.
 */
export function nextCell(n: number, tip: number, x: number, y: number): number {
  const col = tip % n;
  const row = (tip - col) / n;
  const dx = x - col - 0.5;
  const dy = y - row - 0.5;
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 0.6) return -1;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const c = col + (dx > 0 ? 1 : -1);
    return c >= 0 && c < n ? tip + (c - col) : -1;
  }
  const r = row + (dy > 0 ? 1 : -1);
  return r >= 0 && r < n ? tip + (r - row) * n : -1;
}

export type Verdict = "ok" | "missing" | "shape" | "cross" | "gap";

/**
 * Is this a finished board? Every pair joined by a path of orthogonal steps without repeated dots (else `missing` / `shape`), no dot
 * used by two paths (`cross`; a path through another pair's friend counts), and every dot used (`gap`). It checks validity, never
 * equality with the stored solution, so any valid cover is accepted (the generator makes it the only one).
 */
export function validate(p: Puzzle, paths: readonly number[][]): Verdict {
  const g = graphOf(p);
  const N = g.size;
  if (paths.length !== p.pairs.length) return "shape";
  if (!p.pairs.every((q, i) => isJoined(q, paths[i]))) return "missing";
  const user = new Int8Array(N).fill(-1);
  let used = 0;
  for (let i = 0; i < paths.length; i++) {
    for (let j = 0; j < paths[i].length; j++) {
      const c = paths[i][j];
      if (!Number.isInteger(c) || c < 0 || c >= N || (j > 0 && !adjacent(g, paths[i][j - 1], c))) return "shape";
      if (user[c] >= 0) return user[c] === i ? "shape" : "cross";
      user[c] = i;
      used++;
    }
  }
  return used === N ? "ok" : "gap";
}

export interface Hint {
  paths: Paths;
  pair: number;
  /** The dots that were revealed. */
  cells: number[];
}

/** How many dots a hint draws. */
export const HINT_STEP = 3;

/**
 * Draws the next stretch of the stored solution for the pair that needs the fewest more dots: its path is cut back to where it
 * agrees with the solution and extended by `HINT_STEP` dots (up to its partner); other paths that are in the way are cut back too
 * (they were wrong there). Null when the board already shows the solution.
 */
export function hint(p: Puzzle, paths: Paths): Hint | null {
  let pair = -1;
  let ref: number[] = [];
  let keep = 1;
  let fewest = Infinity;
  for (let i = 0; i < p.pairs.length; i++) {
    const cur = paths[i];
    const sol = cur[0] === p.pairs[i].b ? [...p.solution[i]].reverse() : p.solution[i];
    let m = 0;
    while (m < cur.length && cur[m] === sol[m]) m++;
    if (m === sol.length && cur.length === sol.length) continue;
    if (sol.length - Math.max(m, 1) < fewest) {
      fewest = sol.length - Math.max(m, 1);
      pair = i;
      ref = sol;
      keep = Math.max(m, 1);
    }
  }
  if (pair < 0) return null;
  const end = Math.min(ref.length, keep + HINT_STEP);
  const path = ref.slice(0, end);
  const next = paths.map((other, j) => {
    if (j === pair) return path;
    const at = other.findIndex(c => path.includes(c));
    return at < 0 ? other : other.slice(0, at);
  });
  return { paths: next, pair, cells: ref.slice(keep, end) };
}

// ---------------------------------------------------------------- stars

const PACE: Record<Band, number> = { tiny: 3, kid: 1.8, teen: 1.3, adult: 1 };

/** Seconds for full speed points: grows with the dots and the pairs, scaled per age band. */
export function parSeconds(cells: number, pairs: number, band: Band): number {
  return (4 + 1.3 * cells + 2 * pairs) * PACE[band];
}

/**
 * Mistakes are paths cut by another path (at most once per pair per stroke) and boards that join every pair but leave dots empty.
 * This many still earn 3 stars; up to three times as many earn 2. It grows with the level: cutting is how bigger boards are explored.
 */
export const mistakeLimit = (level: number) => 1 + Math.floor((Math.max(1, level) - 1) / 3);

export function starsForMistakes(mistakes: number, level: number): Stars {
  const a = mistakeLimit(level);
  return mistakes <= a ? 3 : mistakes <= 3 * a ? 2 : 1;
}

/** At par or better costs nothing; about three par times beyond it leaves nothing. */
export function timeScore(par: number, seconds: number): number {
  return Math.min(1, Math.max(0, 1 - (seconds - par) / (3 * par)));
}

/** Mistakes and time, whichever is worse; any hint caps the round at 2 stars. */
export function starsForRound(mistakes: number, seconds: number, par: number, hints: number, level: number): Stars {
  const s = Math.min(starsForMistakes(mistakes, level), starsFor(timeScore(par, seconds))) as Stars;
  return hints > 0 ? (Math.min(s, 2) as Stars) : s;
}
