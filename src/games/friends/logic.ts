import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";

export const GAME_ID = "friends";
export const MAX_LEVEL = 10;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

export type Rng = () => number;

/**
 * Number Link / Flow Free with emoji: a square grid of dots, every friend (emoji) twice. Join each pair with a path along the grid
 * lines; paths never touch or cross, and **every dot is used** (the classic book rule, on all ten levels). Every puzzle has exactly one
 * solution, proved by `countSolutions` at generation time, so the board check is a plain validity check (`validate`) that would accept
 * any valid full cover; with a unique solution that is the stored one.
 */

// ---------------------------------------------------------------- levels

/** One board shape a level may draw: `n` x `n` dots and `pairs` pairs of friends. */
export interface Variant {
  n: number;
  pairs: number;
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
 * Ten levels, all "cover every dot": 3x3 with 2 pairs up to 8x8 with 8-9. Pairs per grid follow the brief; the more friends on a
 * given board, the shorter the paths and the more forced the solution, so the tightest boards come first at each size.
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

/** Cells are numbered row by row: cell = row * n + col. */
export interface Pair {
  a: number;
  b: number;
  emoji: string;
}

export interface Puzzle {
  level: number;
  n: number;
  pairs: Pair[];
  /** The one solution: a path per pair from `a` to `b`. */
  solution: number[][];
}

const NEIGHBOURS = new Map<number, number[][]>();
/** Orthogonal neighbours of every cell of an n x n grid (cached). */
export function neighbours(n: number): number[][] {
  let nb = NEIGHBOURS.get(n);
  if (!nb) {
    nb = Array.from({ length: n * n }, (_, c) => {
      const r = Math.floor(c / n);
      const col = c % n;
      const list: number[] = [];
      if (r > 0) list.push(c - n);
      if (col > 0) list.push(c - 1);
      if (col < n - 1) list.push(c + 1);
      if (r < n - 1) list.push(c + n);
      return list;
    });
    NEIGHBOURS.set(n, nb);
  }
  return nb;
}
export const adjacent = (n: number, a: number, b: number) => neighbours(n)[a].includes(b);

// ---------------------------------------------------------------- solver

export interface SolveResult {
  /** Solutions found, at most `limit`. */
  count: number;
  /** The first solution found: a path per pair from `a` to `b`. */
  solution: number[][] | null;
  /** The node budget ran out before the search finished (the count is then not final). */
  aborted: boolean;
}

/**
 * Counts the ways to join every pair with disjoint paths that together use every cell (stops at `limit`). Backtracking over the pair
 * whose growing head has the fewest ways out, pruned by dead ends: a free cell needs two neighbours that are free or open path ends,
 * and an unjoined friend needs a way in. `maxNodes` bounds the work; the result says when it was hit.
 */
export function countSolutions(n: number, ends: readonly (readonly [number, number])[], limit = 2, maxNodes = 400_000): SolveResult {
  const N = n * n;
  const nb = neighbours(n);
  const k = ends.length;
  const owner = new Int8Array(N).fill(-1);
  const head = new Int16Array(k);
  const target = new Int16Array(k);
  const done = new Uint8Array(k);
  const paths: number[][] = [];
  ends.forEach(([a, b], i) => {
    owner[a] = i;
    owner[b] = i;
    head[i] = a;
    target[i] = b;
    paths.push([a]);
  });
  let freeLeft = N - 2 * k;
  let count = 0;
  let solution: number[][] | null = null;
  let nodes = 0;
  let aborted = false;

  const comp = new Int16Array(N);
  const stack = new Int16Array(N);
  const touched = new Uint8Array(N);
  /** Can cell `d` (owned) still take one more path link? True for the head and target of a pair that is not joined yet. */
  const open = (d: number) => {
    const o = owner[d];
    return o >= 0 && !done[o] && (d === head[o] || d === target[o]);
  };

  const search = (): void => {
    if (aborted || count >= limit) return;
    if (++nodes > maxNodes) {
      aborted = true;
      return;
    }
    let best = -1;
    let bestMoves = 9;
    for (let i = 0; i < k; i++) {
      if (done[i]) continue;
      let m = 0;
      for (const c of nb[head[i]]) if (owner[c] === -1 || c === target[i]) m++;
      if (m === 0) return;
      if (m < bestMoves) {
        bestMoves = m;
        best = i;
      }
    }
    if (best < 0) {
      if (freeLeft === 0) {
        count++;
        solution ??= paths.map(p => [...p]);
      }
      return;
    }
    // dead ends: free cells and the targets of unjoined pairs must still be reachable
    for (let c = 0; c < N; c++) {
      if (owner[c] === -1) {
        let deg = 0;
        for (const d of nb[c]) if (owner[d] === -1 || open(d)) deg++;
        if (deg < 2) return;
      }
    }
    for (let i = 0; i < k; i++) {
      if (done[i]) continue;
      let deg = 0;
      for (const d of nb[target[i]]) if (owner[d] === -1 || d === head[i]) deg++;
      if (deg === 0) return;
    }
    // connectivity: every free region touches an open end, and every unjoined pair can still meet through one region
    comp.fill(-1);
    let regions = 0;
    for (let c = 0; c < N; c++) {
      if (owner[c] !== -1 || comp[c] >= 0) continue;
      let top = 0;
      stack[top++] = c;
      comp[c] = regions;
      while (top) {
        for (const d of nb[stack[--top]])
          if (owner[d] === -1 && comp[d] < 0) {
            comp[d] = regions;
            stack[top++] = d;
          }
      }
      regions++;
    }
    if (regions) {
      touched.fill(0, 0, regions);
      for (let i = 0; i < k; i++) {
        if (done[i]) continue;
        for (const d of nb[head[i]]) if (comp[d] >= 0) touched[comp[d]] = 1;
        for (const d of nb[target[i]]) if (comp[d] >= 0) touched[comp[d]] = 1;
      }
      for (let r = 0; r < regions; r++) if (!touched[r]) return;
    }
    for (let i = 0; i < k; i++) {
      if (done[i] || nb[head[i]].includes(target[i])) continue;
      let meet = false;
      for (const d of nb[head[i]]) if (comp[d] >= 0 && nb[target[i]].some(e => comp[e] === comp[d])) meet = true;
      if (!meet) return;
    }
    const h = head[best];
    for (const c of nb[h]) {
      if (owner[c] === -1) {
        owner[c] = best;
        head[best] = c;
        freeLeft--;
        paths[best].push(c);
        search();
        paths[best].pop();
        freeLeft++;
        head[best] = h;
        owner[c] = -1;
      } else if (c === target[best]) {
        done[best] = 1;
        paths[best].push(c);
        search();
        paths[best].pop();
        done[best] = 0;
      }
      if (aborted || count >= limit) return;
    }
  };
  search();
  return { count, solution, aborted };
}

// ---------------------------------------------------------------- generator

/**
 * A random partition of the n x n grid into `k` simple paths of at least `minLen` cells, none of which touches itself (no two cells
 * of one path are neighbours unless they are consecutive), or null when this attempt gets stuck. That is the convention of printed
 * Number Link books, and it is what makes uniqueness likely: a path running alongside itself can nearly always be rerouted. Paths
 * grow one after another from a free cell with the fewest free neighbours (dead ends first), towards random target lengths,
 * stepping mostly to the neighbour with the fewest free neighbours of its own so that paths hug walls and each other; cells left
 * over are absorbed by neighbouring path ends.
 */
export function layout(n: number, k: number, minLen: number, rng: Rng): number[][] | null {
  const N = n * n;
  const nb = neighbours(n);
  const free = new Uint8Array(N).fill(1);
  const own = new Int8Array(N).fill(-1);
  const deg = (c: number) => {
    let d = 0;
    for (const x of nb[c]) d += free[x];
    return d;
  };
  /** Cell `c` may follow end `e` of path `i` without touching that path anywhere else. */
  const fits = (c: number, e: number, i: number) => nb[c].every(x => x === e || own[x] !== i);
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
  const lens = new Array<number>(k).fill(minLen);
  for (let extra = N - k * minLen; extra > 0; extra--) lens[Math.floor(rng() * k)]++;
  const paths: number[][] = [];
  for (let i = 0; i < k; i++) {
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
    paths.push(path);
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
  return paths.every(p => p.length >= minLen) ? paths : null;
}

/** Node budget for one uniqueness check; a layout that needs more is dropped (the common case finishes in a few hundred nodes). */
const SOLVER_NODES = 2_000;

/** A random puzzle of the level with exactly one solution. */
export function generate(level: number, rng: Rng = Math.random): Puzzle {
  const cfg = levelCfg(level);
  const { n, pairs: k } = cfg.variants[Math.floor(rng() * cfg.variants.length)];
  for (;;) {
    const paths = layout(n, k, cfg.minLen, rng);
    if (!paths) continue;
    const r = countSolutions(n, paths.map(p => [p[0], p[p.length - 1]] as const), 2, SOLVER_NODES);
    if (r.count !== 1 || r.aborted) continue;
    const emoji = pickFriends(k, cfg.alike, rng);
    const order = shuffle(paths.map((_, i) => i), rng);
    const solution = order.map(i => (rng() < 0.5 ? paths[i] : [...paths[i]].reverse()));
    return { level: cfg.level, n, pairs: solution.map((p, i) => ({ a: p[0], b: p[p.length - 1], emoji: emoji[i] })), solution };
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
  const owner = new Int8Array(p.n * p.n).fill(-1);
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
  if (tip === undefined || !adjacent(p.n, tip, cell)) return none;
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
  const N = p.n * p.n;
  if (paths.length !== p.pairs.length) return "shape";
  if (!p.pairs.every((q, i) => isJoined(q, paths[i]))) return "missing";
  const user = new Int8Array(N).fill(-1);
  let used = 0;
  for (let i = 0; i < paths.length; i++) {
    for (let j = 0; j < paths[i].length; j++) {
      const c = paths[i][j];
      if (!Number.isInteger(c) || c < 0 || c >= N || (j > 0 && !adjacent(p.n, paths[i][j - 1], c))) return "shape";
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
  return (4 + cells + 1.5 * pairs) * PACE[band];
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
