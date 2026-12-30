import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";

export const GAME_ID = "numpath";
export const MAX_LEVEL = 10;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 3, teen: 5, adult: 5 };

export type Rng = () => number;
export type Pt = [number, number];

/**
 * What the route counts: `n` numbers `from, from + step, ...`. Plain counting is `{ from: 1, step: 1, n: N }`, counting down
 * `{ from: N, step: -1, n: N }`, in twos `{ from: 2, step: 2, n }`.
 */
export interface Rule {
  from: number;
  step: number;
  n: number;
}
export const seqOf = (r: Rule): number[] => Array.from({ length: r.n }, (_, k) => r.from + r.step * k);
export const lastOf = (r: Rule) => r.from + r.step * (r.n - 1);

export interface Level {
  level: number;
  /** Circles on the board. */
  nodes: number;
  /** One of these is drawn per puzzle (a clear single instruction each). */
  rules: Rule[];
  /** Exponent of the board shape |x|^p + |y|^p = 1: 2 is the circle of the printed puzzle, larger bends it towards a rounded square so that more big circles fit. */
  shape: number;
  /** Circle radius in board units (the board is 100 wide). */
  r: number;
  /** Mean number of lines per circle the network is thinned to (the thinnest the generator may go). */
  degree: number;
  /** Longest wrong route (circles) that must exist, and the longest one allowed. */
  minDecoy: number;
  maxDecoy: number;
  /** How hard decoys push towards equal numbers side by side (0..1). */
  twins: number;
}

const up = (n: number): Rule => ({ from: 1, step: 1, n });
const down = (n: number): Rule => ({ from: n, step: -1, n });
const by = (step: number, n: number): Rule => ({ from: step, step, n });

/**
 * Ten levels. 1-6 follow the printed puzzle (a web of circles in a big circle: 12 circles to 5, then 40 circles to 10), 7-8 count
 * higher, 9 counts down or in twos and fives, 10 is the big one. The board bends from a circle to a rounded square as the circles
 * multiply, so they stay big enough to hit with a finger (about 28-30 px on a phone at level 10).
 */
export const LEVELS: Level[] = [
  { level: 1, nodes: 12, rules: [up(5)], shape: 2, r: 8.2, degree: 2.6, minDecoy: 2, maxDecoy: 3, twins: 0 },
  { level: 2, nodes: 16, rules: [up(6)], shape: 2, r: 7.2, degree: 2.8, minDecoy: 3, maxDecoy: 4, twins: 0.1 },
  { level: 3, nodes: 20, rules: [up(7)], shape: 2, r: 6.5, degree: 3, minDecoy: 3, maxDecoy: 5, twins: 0.2 },
  { level: 4, nodes: 26, rules: [up(8)], shape: 2, r: 5.8, degree: 3.2, minDecoy: 4, maxDecoy: 6, twins: 0.3 },
  { level: 5, nodes: 32, rules: [up(9)], shape: 2, r: 5.2, degree: 3.4, minDecoy: 5, maxDecoy: 8, twins: 0.4 },
  { level: 6, nodes: 40, rules: [up(10)], shape: 2.2, r: 4.8, degree: 3.6, minDecoy: 6, maxDecoy: 9, twins: 0.5 },
  { level: 7, nodes: 48, rules: [up(12)], shape: 3, r: 4.6, degree: 3.7, minDecoy: 7, maxDecoy: 11, twins: 0.6 },
  { level: 8, nodes: 54, rules: [up(15)], shape: 3.2, r: 4.4, degree: 3.8, minDecoy: 9, maxDecoy: 14, twins: 0.7 },
  { level: 9, nodes: 56, rules: [down(17), by(2, 15), by(5, 12)], shape: 3.2, r: 4.4, degree: 3.8, minDecoy: 9, maxDecoy: 15, twins: 0.7 },
  { level: 10, nodes: 60, rules: [up(20), down(20), by(2, 15)], shape: 3.6, r: 4.2, degree: 3.9, minDecoy: 10, maxDecoy: 19, twins: 0.8 },
];
export const levelCfg = (level: number): Level => LEVELS[Math.min(MAX_LEVEL, Math.max(1, Math.round(level))) - 1];

export interface Puzzle {
  level: number;
  rule: Rule;
  /** Circle centres on the 100 x 100 board. */
  pts: Pt[];
  r: number;
  /** Smallest distance between two centres. */
  spread: number;
  shape: number;
  /** Lines between circles, as index pairs a < b. */
  edges: [number, number][];
  adj: number[][];
  /** The number written in each circle. */
  labels: number[];
  /** The one route, circle indexes in order. */
  solution: number[];
  /** Length (circles) of the longest wrong route that is not a stretch of the solution. */
  decoy: number;
}

// ---- board shape and scatter ----

export const HALF = 49;
const C = 50;
/** Is the centre point inside the board shape (|x|^p + |y|^p <= 1) shrunk by `margin`? */
export function inside(pt: Pt, shape: number, margin: number): boolean {
  const h = HALF - margin;
  return Math.pow(Math.abs(pt[0] - C) / h, shape) + Math.pow(Math.abs(pt[1] - C) / h, shape) <= 1 + 1e-9;
}

/** SVG path of the board outline. */
export function boardPath(shape: number, half = HALF): string {
  const steps = 96;
  let d = "";
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const x = C + Math.sign(c) * Math.pow(Math.abs(c), 2 / shape) * half;
    const y = C + Math.sign(s) * Math.pow(Math.abs(s), 2 / shape) * half;
    d += `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d + "Z";
}

const dist2 = (a: Pt, b: Pt) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const dist = (a: Pt, b: Pt) => Math.sqrt(dist2(a, b));
const pick = <T>(xs: readonly T[], rng: Rng): T => xs[Math.floor(rng() * xs.length)];
function shuffle<T>(xs: T[], rng: Rng): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

function randomIn(shape: number, margin: number, rng: Rng): Pt {
  const h = HALF - margin;
  for (;;) {
    const p: Pt = [C + (rng() * 2 - 1) * h, C + (rng() * 2 - 1) * h];
    if (inside(p, shape, margin)) return p;
  }
}

/**
 * Blue-noise scatter: best-candidate sampling, then repulsion until no two centres are closer than `want`. Returns null if the
 * board is too small to get there (the caller tries again, the level tables keep this rare).
 */
export function scatter(n: number, shape: number, margin: number, want: number, rng: Rng): Pt[] | null {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    let best: Pt | null = null;
    let bestD = -1;
    for (let c = 0; c < 14; c++) {
      const p = randomIn(shape, margin, rng);
      let d = Infinity;
      for (const q of pts) d = Math.min(d, dist2(p, q));
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    pts.push(best!);
  }
  const h = HALF - margin;
  for (let it = 0; it < 600; it++) {
    let moved = false;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1];
        const d = Math.hypot(dx, dy);
        if (d >= want) continue;
        moved = true;
        const push = ((want - d) / 2) * 0.55;
        const ux = d > 1e-6 ? dx / d : 1, uy = d > 1e-6 ? dy / d : 0;
        pts[i][0] -= ux * push;
        pts[i][1] -= uy * push;
        pts[j][0] += ux * push;
        pts[j][1] += uy * push;
      }
    for (const p of pts) {
      const k = Math.pow(Math.abs(p[0] - C) / h, shape) + Math.pow(Math.abs(p[1] - C) / h, shape);
      if (k > 1) {
        const f = Math.pow(k, -1 / shape);
        p[0] = C + (p[0] - C) * f;
        p[1] = C + (p[1] - C) * f;
      }
    }
    if (!moved) break;
  }
  let min = Infinity;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) min = Math.min(min, dist(pts[i], pts[j]));
  return min >= want * 0.96 ? pts : null;
}

// ---- the network ----

/** Do the segments ab and cd cross (sharing an end does not count)? */
export function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Distance from a point to a segment. */
export function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

const adjOf = (n: number, edges: [number, number][]) => {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  return adj;
};

export function connected(n: number, adj: number[][], skip?: [number, number]): boolean {
  const seen = new Uint8Array(n);
  const todo = [0];
  seen[0] = 1;
  let count = 1;
  while (todo.length) {
    const v = todo.pop()!;
    for (const u of adj[v]) {
      if (skip && ((skip[0] === v && skip[1] === u) || (skip[0] === u && skip[1] === v))) continue;
      if (!seen[u]) {
        seen[u] = 1;
        count++;
        todo.push(u);
      }
    }
  }
  return count === n;
}

/**
 * Gabriel graph of the scattered points (an edge ab stays if no third point lies in the circle with diameter ab): planar by
 * construction, short edges only. Then the longest edges go while both ends keep 3 or more lines and the network stays whole,
 * until the mean degree falls to `degree`.
 */
function network(pts: Pt[], maxLen: number, degree: number, rng: Rng): { edges: [number, number][]; adj: number[][] } | null {
  const n = pts.length;
  let edges: [number, number][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const d2 = dist2(pts[i], pts[j]);
      if (d2 > maxLen * maxLen) continue;
      let ok = true;
      for (let k = 0; k < n && ok; k++) if (k !== i && k !== j && dist2(pts[i], pts[k]) + dist2(pts[j], pts[k]) < d2) ok = false;
      if (ok) edges.push([i, j]);
    }
  let adj = adjOf(n, edges);
  if (!connected(n, adj)) return null;
  const deg = adj.map(a => a.length);
  // thin: random order, but a long edge is a more likely candidate than a short one
  const order = shuffle(edges.map((e, k) => ({ k, w: dist(pts[e[0]], pts[e[1]]) * (0.6 + rng() * 0.8) })), rng).sort((a, b) => b.w - a.w);
  const drop = new Set<number>();
  let m = edges.length;
  for (const { k } of order) {
    if ((2 * m) / n <= degree) break;
    const [a, b] = edges[k];
    if (deg[a] <= 3 || deg[b] <= 3) continue;
    deg[a]--;
    deg[b]--;
    const rest = edges.filter((_, i) => i !== k && !drop.has(i));
    if (!connected(n, adjOf(n, rest))) {
      deg[a]++;
      deg[b]++;
      continue;
    }
    drop.add(k);
    m--;
  }
  edges = edges.filter((_, i) => !drop.has(i));
  adj = adjOf(n, edges);
  return { edges, adj };
}

// ---- solver ----

/**
 * Walks 1 -> N along the lines: f[k * n + v] = number of routes that reach circle v as their k-th number. Numbers strictly
 * follow the rule, so a circle can never be used twice and every walk is a proper route. Circles that hold no number of the rule
 * (idx -1) are dead.
 */
export function reach(adj: number[][], idx: Int16Array | number[], steps: number): Float64Array {
  const n = adj.length;
  const f = new Float64Array(steps * n);
  for (let v = 0; v < n; v++) if (idx[v] === 0) f[v] = 1;
  for (let k = 1; k < steps; k++)
    for (let v = 0; v < n; v++) {
      if (idx[v] !== k) continue;
      let s = 0;
      for (const u of adj[v]) s += f[(k - 1) * n + u];
      f[k * n + v] = Math.min(s, 1e9);
    }
  return f;
}

const indexOfLabels = (labels: number[], rule: Rule): number[] =>
  labels.map(v => {
    const k = (v - rule.from) / rule.step;
    return Number.isInteger(k) && k >= 0 && k < rule.n ? k : -1;
  });

/** How many complete routes (from a circle holding the first number along lines to the last) the labelled network has. */
export function countRoutes(adj: number[][], labels: number[], rule: Rule): number {
  const f = reach(adj, indexOfLabels(labels, rule), rule.n);
  const n = adj.length;
  let s = 0;
  for (let v = 0; v < n; v++) s += f[(rule.n - 1) * n + v];
  return s;
}

/** All complete routes (at most `limit`). */
export function routes(adj: number[][], labels: number[], rule: Rule, limit = 4): number[][] {
  const idx = indexOfLabels(labels, rule);
  const f = reach(adj, idx, rule.n);
  const n = adj.length;
  const out: number[][] = [];
  const back = (route: number[], k: number) => {
    if (out.length >= limit) return;
    if (k < 0) return void out.push(route.slice().reverse());
    for (const u of adj[route[route.length - 1]]) {
      if (idx[u] === k && f[k * n + u] > 0) {
        route.push(u);
        back(route, k - 1);
        route.pop();
      }
    }
  };
  for (let v = 0; v < n; v++) if (f[(rule.n - 1) * n + v] > 0) back([v], rule.n - 2);
  return out;
}

/** The longest wrong route: circles on the way that is not part of the solution (a fork off it counts). */
export function decoyLength(adj: number[][], labels: number[], rule: Rule, solution: number[]): number {
  const idx = indexOfLabels(labels, rule);
  const f = reach(adj, idx, rule.n);
  const n = adj.length;
  const on = new Set(solution);
  let best = 0;
  for (let v = 0; v < n; v++) if (!on.has(v) && idx[v] >= 0 && f[idx[v] * n + v] > 0) best = Math.max(best, idx[v] + 1);
  return best;
}

// ---- numbers ----

/** A random self-avoiding walk of `len` circles. */
function plant(adj: number[][], len: number, rng: Rng): number[] | null {
  const n = adj.length;
  const path: number[] = [];
  const used = new Uint8Array(n);
  let budget = 4000;
  const go = (v: number): boolean => {
    if (budget-- < 0) return false;
    path.push(v);
    used[v] = 1;
    if (path.length === len) return true;
    for (const u of shuffle(adj[v].filter(x => !used[x]), rng)) if (go(u)) return true;
    path.pop();
    used[v] = 0;
    return false;
  };
  return go(Math.floor(rng() * n)) ? path : null;
}

/**
 * Writes the numbers. The solution is planted first, then every other circle gets a number that keeps the route count at one
 * (circles are filled in random order; adding a number never removes a route, so what is kept stays unique). Numbers that would
 * continue a wrong route are preferred, as are numbers next to their neighbours in the sequence and (by `twins`) equal numbers
 * side by side, so that wrong turns run deep before they end. Rules that skip numbers also scatter numbers the rule never visits.
 */
function fillNumbers(adj: number[][], rule: Rule, cfg: Level, rng: Rng): { labels: number[]; solution: number[] } | null {
  const n = adj.length;
  const N = rule.n;
  const solution = plant(adj, N, rng);
  if (!solution) return null;
  const seq = seqOf(rule);
  const idx = new Array<number>(n).fill(-1);
  const labels = new Array<number>(n).fill(0);
  const count = new Array<number>(N).fill(0);
  const set = new Uint8Array(n);
  solution.forEach((v, k) => {
    idx[v] = k;
    labels[v] = seq[k];
    count[k]++;
    set[v] = 1;
  });
  const cap = Math.ceil(n / N) + 1;
  const strays: number[] = [];
  if (Math.abs(rule.step) !== 1) {
    const top = Math.max(...seq);
    for (let v = 1; v <= top; v++) if (!seq.includes(v)) strays.push(v);
  }
  const strayShare = strays.length ? 0.22 : 0;

  for (const x of shuffle([...Array(n).keys()].filter(v => !set[v]), rng)) {
    const f = reach(adj, idx, N);
    const options: { k: number; s: number }[] = [];
    for (let k = 0; k < N; k++) {
      if (count[k] >= cap) continue;
      const fed = k === 0 || adj[x].some(u => idx[u] === k - 1 && f[(k - 1) * n + u] > 0);
      if (fed && k + 1 > cfg.maxDecoy) continue;
      let s = rng() * 1.2 - count[k] * 0.45;
      if (fed) s += 0.8 + (k + 1) / N;
      for (const u of adj[x]) {
        if (idx[u] === k - 1 || idx[u] === k + 1) s += 0.5;
        if (idx[u] === k) s += cfg.twins * 1.6;
      }
      options.push({ k, s });
    }
    options.sort((a, b) => b.s - a.s);
    let done = false;
    if (strays.length && rng() < strayShare) {
      labels[x] = pick(strays, rng);
      idx[x] = -1;
      done = true;
    }
    for (const { k } of options) {
      if (done) break;
      idx[x] = k;
      const g = reach(adj, idx, N);
      let total = 0;
      for (let v = 0; v < n; v++) total += g[(N - 1) * n + v];
      if (total === 1) {
        labels[x] = seq[k];
        count[k]++;
        done = true;
      } else idx[x] = -1;
    }
    if (!done) {
      if (!strays.length) return null;
      labels[x] = pick(strays, rng);
      idx[x] = -1;
    }
    set[x] = 1;
  }
  return { labels, solution };
}

/** A fresh puzzle for the level: scattered circles, a planar network, numbers with exactly one route. */
export function generate(level: number, rng: Rng = Math.random): Puzzle {
  const cfg = levelCfg(level);
  const margin = cfg.r + 1.4;
  const want = cfg.r * 2.7;
  for (let attempt = 0; attempt < 400; attempt++) {
    const pts = scatter(cfg.nodes, cfg.shape, margin, want, rng);
    if (!pts) continue;
    const net = network(pts, want * 1.9, cfg.degree, rng);
    if (!net) continue;
    const { edges, adj } = net;
    if (edges.some(([a, b], i) => edges.some(([c, d], j) => j > i && a !== c && a !== d && b !== c && b !== d && crosses(pts[a], pts[b], pts[c], pts[d])))) continue;
    for (let tries = 0; tries < 8; tries++) {
      const rule = pick(cfg.rules, rng);
      const num = fillNumbers(adj, rule, cfg, rng);
      if (!num) continue;
      const decoy = decoyLength(adj, num.labels, rule, num.solution);
      if (decoy < cfg.minDecoy || decoy > cfg.maxDecoy) continue;
      const shown = pts.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100] as Pt);
      let spread = Infinity;
      for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) spread = Math.min(spread, dist(shown[i], shown[j]));
      return {
        level: cfg.level,
        rule,
        pts: shown,
        r: cfg.r,
        spread,
        shape: cfg.shape,
        edges,
        adj,
        labels: num.labels,
        solution: num.solution,
        decoy,
      };
    }
  }
  throw new Error(`no number path puzzle for level ${level}`);
}

// ---- scoring ----

const PACE: Record<Band, number> = { tiny: 3, kid: 1.8, teen: 1.25, adult: 1 };

/** Seconds for a quick solve: a look over the board, about two seconds per number and a little for every circle to scan. */
export function parSeconds(steps: number, nodes: number, band: Band): number {
  return (5 + 2.2 * steps + 0.2 * nodes) * PACE[band];
}

/** Wrong touches a 3-star round may have: the odd slip of a finger on small, close circles (a second one on the dense boards from level 6). */
export const slipsAllowed = (level: number) => (level >= 6 ? 2 : 1);

/** Wrong touches allowed for 2 stars; beyond it the round is a real struggle. Grows with the level (more and smaller circles to slip on). */
export const mistakeLimit = (level: number) => 3 + Math.floor((Math.max(1, level) - 1) / 3);

export function starsForMistakes(mistakes: number, level: number): Stars {
  return mistakes <= slipsAllowed(level) ? 3 : mistakes <= mistakeLimit(level) ? 2 : 1;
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

// ---- playing ----

/** Number the route needs after `len` circles (undefined once it is complete). */
export const nextNumber = (rule: Rule, len: number): number | undefined => (len >= rule.n ? undefined : rule.from + rule.step * len);

export type Touch = "start" | "next" | "back" | "wrong" | "none";

/**
 * What touching circle `v` does to a route: the first circle must hold the first number; later ones must be a neighbour of the
 * last holding the next number (`next`); the circle before the last (or, for a tap, any earlier one) steps back; a neighbour with
 * the wrong number is a mistake (`wrong`); anything else is ignored. `tap` allows stepping back to any earlier circle and
 * switching the start while only the start is drawn.
 */
export function touch(p: Puzzle, route: number[], v: number, tap: boolean): Touch {
  const len = route.length;
  const first = p.rule.from;
  if (!len) return p.labels[v] === first ? "start" : "none";
  const last = route[len - 1];
  if (v === last) return "none";
  const at = route.indexOf(v);
  if (at >= 0) return tap || at === len - 2 ? "back" : "none";
  if (p.adj[last].includes(v)) return p.labels[v] === nextNumber(p.rule, len) ? "next" : "wrong";
  if (tap && len === 1 && p.labels[v] === first) return "start";
  return "none";
}

/** The circle to light up for a hint: the next circle of the solution, or, if the route has left it, the last circle still on it. */
export function hintFor(p: Puzzle, route: number[]): number {
  let k = 0;
  while (k < route.length && k < p.solution.length && route[k] === p.solution[k]) k++;
  if (k === route.length) return p.solution[Math.min(k, p.solution.length - 1)];
  return k === 0 ? p.solution[0] : p.solution[k - 1];
}
