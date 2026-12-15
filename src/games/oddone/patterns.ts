/**
 * Procedural figure puzzles: a tile is a base shape plus attributes; all tiles but one share the level's rule, and the odd one
 * breaks exactly one rule attribute.
 *
 * Whether two tiles count as "the same figure" is worked out with a little group algebra instead of by eye, so a rotated or
 * mirrored copy can never be mistaken for a different figure (or the other way round):
 *
 *  - A figure is `t(F0)`: the shape with its fill region `F0` in a canonical frame, moved by `t = (a, th)`, "mirror if a, then
 *    rotate by th degrees". `th` is the rotation of the whole drawing (`alpha`) plus the fill's slot on the outline (`k` steps
 *    of 360/n degrees), because the outline looks the same after a 360/n turn.
 *  - `S` = the symmetries of the outline that also keep the fill region in place, found geometrically for every (shape, fill).
 *    Two tiles show the same figure when `t2^-1 * t1` is in `S`.
 *  - The level's `group` says which movements of the picture do not matter: "none" (orientation counts), "rot" (any turn, but a
 *    mirror image is different), "any" (turns and mirror images). With `rot`, tile a equals tile b when both have the same
 *    mirror flag or when `S` contains a reflection (the figure is its own mirror image). Mirror-image puzzles therefore only use
 *    fills without a reflection symmetry.
 */

export type Pt = readonly [number, number];
export type ShapeId = "circle" | "star" | "triangle" | "square" | "pentagon" | "hexagon";
export type FillId = "none" | "solid" | "corner" | "skewCorner" | "slice" | "halfWedge" | "band" | "diag" | "inner" | "innerTurn";
export type Group = "none" | "rot" | "any";
/** Things a puzzle rule can be about. `mirror` and `pose` are breaks only (they live inside `fill`'s comparison). */
export type Attr = "shape" | "fill" | "marks" | "color" | "size" | "line";
export type Break = Attr | "pose" | "mirror";

export interface Tile {
  shape: ShapeId;
  fill: FillId;
  /** Mirror flag of the fill (the outline is symmetric, so it shows only through the fill). */
  m: 0 | 1;
  /** Turn of the whole drawing, degrees. */
  alpha: number;
  /** Slot of the fill on the outline: it is turned by k * 360 / n degrees. */
  k: number;
  color: number;
  /** Drawn size factor. */
  size: number;
  /** 0 = solid outline, 1 = dashed. */
  line: 0 | 1;
  /** Dots under the figure; 0 = none. */
  marks: number;
}

export interface Rule {
  group: Group;
  /** Attributes that must be equal for two tiles to count as the same; every other attribute is free noise. */
  keys: Attr[];
}

export interface PatternQuestion {
  tiles: Tile[];
  odd: number;
  rule: Rule;
  /** Which rule attribute the odd tile breaks. */
  broke: Break;
}

export interface Variant {
  group: Group;
  /** Majority tiles are scattered around by turns (`group` rot/any) and mirrored too (`any`). */
  spin: boolean;
  /** Step of the random turns, degrees. */
  rotStep?: number;
  shapes: ShapeId[];
  fills: FillId[];
  /** One of these gets broken by the odd tile. */
  breaks: Break[];
  /** Attributes that differ from tile to tile without meaning anything. */
  noise: ("color" | "line" | "size")[];
  /** Break a fill for one of its close relatives (corner vs. skewed corner ...). */
  subtle?: boolean;
}

// ---- geometry ---------------------------------------------------------------------------------------------------------------

const rad = (deg: number) => (deg * Math.PI) / 180;
const ngon = (n: number, r: number, phase = 0): Pt[] =>
  Array.from({ length: n }, (_, i) => [r * Math.sin(rad(phase + (360 * i) / n)), -r * Math.cos(rad(phase + (360 * i) / n))] as Pt);

export interface ShapeDef {
  id: ShapeId;
  /** Order of the outline's rotation symmetry. */
  n: number;
  poly: Pt[];
  /** Regular polygon: carries the fill regions. */
  regular: boolean;
}

const star = (): Pt[] => Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.5 : 1.12;
  return [r * Math.sin(rad(36 * i)), -r * Math.cos(rad(36 * i))] as Pt;
});

export const SHAPES: Record<ShapeId, ShapeDef> = {
  circle: { id: "circle", n: 360, poly: ngon(72, 0.98), regular: false },
  star: { id: "star", n: 5, poly: star(), regular: false },
  triangle: { id: "triangle", n: 3, poly: ngon(3, 1.08), regular: true },
  square: { id: "square", n: 4, poly: ngon(4, 1.22, 45), regular: true },
  pentagon: { id: "pentagon", n: 5, poly: ngon(5, 1.08), regular: true },
  hexagon: { id: "hexagon", n: 6, poly: ngon(6, 1.02), regular: true },
};

const lerp = (a: Pt, b: Pt, f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
const scale = (p: Pt, f: number): Pt => [p[0] * f, p[1] * f];
const rot = (p: Pt, deg: number): Pt => [p[0] * Math.cos(rad(deg)) - p[1] * Math.sin(rad(deg)), p[0] * Math.sin(rad(deg)) + p[1] * Math.cos(rad(deg))];

/** Fills drawn only on regular polygons; every shape also has `none` and `solid`. */
export const REGION_FILLS: FillId[] = ["corner", "skewCorner", "slice", "halfWedge", "band", "diag", "inner", "innerTurn"];

/** Fill regions in the canonical frame (vertex 0 first, clockwise). */
export function regions(shape: ShapeId, fill: FillId): Pt[][] {
  const { poly, n, regular } = SHAPES[shape];
  if (fill === "none") return [];
  if (fill === "solid") return [poly];
  if (!regular) throw new Error(`${fill} needs a regular polygon, not ${shape}`);
  const v = (i: number) => poly[((i % n) + n) % n];
  const c: Pt = [0, 0];
  switch (fill) {
    case "corner": return [[v(0), lerp(v(0), v(1), 0.5), lerp(v(0), v(-1), 0.5)]];
    case "skewCorner": return [[v(0), lerp(v(0), v(1), 0.92), lerp(v(0), v(-1), 0.3)]];
    case "slice": return [[c, v(0), v(1)]];
    case "halfWedge": return [[c, v(0), lerp(v(0), v(1), 0.5)]];
    case "band": return [[v(0), v(1), lerp(v(1), c, 0.45), lerp(v(0), c, 0.45)]];
    case "diag": return [[v(0), v(1), lerp(v(1), v(2), 0.5)]];
    case "inner": return [poly.map(p => scale(p, 0.5))];
    case "innerTurn": return [poly.map(p => rot(scale(p, 0.5), 180 / n))];
  }
  return [];
}

/** Fills a shape can carry. */
export const fillsFor = (shape: ShapeId): FillId[] => (SHAPES[shape].regular ? ["none", "solid", ...REGION_FILLS] : ["none", "solid"]);

/** 1 inside, 0 outside, -1 too close to an edge to tell. */
function inside(poly: readonly Pt[], [x, y]: Pt): -1 | 0 | 1 {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    // distance to segment j-i
    const dx = xi - xj;
    const dy = yi - yj;
    const t = Math.max(0, Math.min(1, ((x - xj) * dx + (y - yj) * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(x - (xj + t * dx), y - (yj + t * dy)) < 1e-3) return -1;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit ? 1 : 0;
}

/** Is the point part of the fill region (any polygon)? -1 = undecided (on an edge). */
export function inFill(regs: readonly (readonly Pt[])[], p: Pt): -1 | 0 | 1 {
  let out: -1 | 0 | 1 = 0;
  for (const r of regs) {
    const s = inside(r, p);
    if (s === 1) return 1;
    if (s === -1) out = -1;
  }
  return out;
}

export const outlineHas = (shape: ShapeId, p: Pt) => inside(SHAPES[shape].poly, p);

// ---- group algebra ----------------------------------------------------------------------------------------------------------

/** x -> Rot(th) * Mirror^a * x, th in whole degrees. */
export interface G {
  a: 0 | 1;
  th: number;
}
const norm = (th: number) => ((Math.round(th) % 360) + 360) % 360;
export const mul = (g: G, h: G): G => ({ a: (g.a ^ h.a) as 0 | 1, th: norm(g.th + (g.a ? -h.th : h.th)) });
export const inv = (g: G): G => ({ a: g.a, th: norm(g.a ? g.th : -g.th) });
export const applyG = (g: G, [x, y]: Pt): Pt => rot([g.a ? -x : x, y], g.th);

export interface Stabilizer {
  /** Every symmetry of the outline keeps the fill (solid, centred shapes). */
  full: boolean;
  elems: G[];
}

const cache = new Map<string, Stabilizer>();
let samples: Pt[] | null = null;
const grid = (): Pt[] => {
  if (!samples) {
    samples = [];
    const N = 37;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) samples.push([-1.25 + ((i + 0.31) * 2.5) / N, -1.25 + ((j + 0.67) * 2.5) / N]);
  }
  return samples;
};

/** Symmetries of the shape's outline that map the fill region onto itself, found by sampling. */
export function stabilizer(shape: ShapeId, fill: FillId): Stabilizer {
  const key = `${shape}/${fill}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let s: Stabilizer;
  if (fill === "none" || fill === "solid" || fill === "inner" || fill === "innerTurn") s = { full: true, elems: [] };
  else {
    const { n } = SHAPES[shape];
    const regs = regions(shape, fill);
    const elems: G[] = [];
    for (const a of [0, 1] as const)
      for (let j = 0; j < n; j++) {
        const g: G = { a, th: (360 * j) / n };
        const gi = inv(g);
        let ok = true;
        for (const p of grid()) {
          const u = inFill(regs, p);
          const v = inFill(regs, applyG(gi, p));
          if (u !== -1 && v !== -1 && u !== v) { ok = false; break; }
        }
        if (ok) elems.push(norm(g.th) === g.th ? g : { a, th: norm(g.th) });
      }
    s = { full: false, elems };
  }
  cache.set(key, s);
  return s;
}

const stabHas = (shape: ShapeId, s: Stabilizer, g: G) => (s.full ? norm(g.th) % (360 / SHAPES[shape].n) === 0 : s.elems.some(e => e.a === g.a && e.th === norm(g.th)));
/** The fill is its own mirror image (some reflection keeps it). */
export const hasMirrorSymmetry = (shape: ShapeId, fill: FillId) => { const s = stabilizer(shape, fill); return s.full || s.elems.some(e => e.a === 1); };

export const SLOT = (shape: ShapeId) => 360 / SHAPES[shape].n;
/** Net movement of the fill: whole-drawing turn plus slot. */
export const pose = (t: Tile): G => ({ a: t.m, th: norm(t.alpha + t.k * SLOT(t.shape)) });

/** Do two tiles show the same figure (shape, fill region and its pose) when the picture may be moved as `group` allows? */
export function sameFigure(a: Tile, b: Tile, group: Group): boolean {
  if (a.shape !== b.shape || a.fill !== b.fill) return false;
  if (group === "any") return true;
  const s = stabilizer(a.shape, a.fill);
  const ta = pose(a);
  const tb = pose(b);
  if (group === "rot") return ta.a === tb.a || s.full || s.elems.some(e => e.a === 1);
  return stabHas(a.shape, s, mul(inv(tb), ta));
}

export function equivalent(a: Tile, b: Tile, rule: Rule): boolean {
  if (!sameFigure(a, b, rule.group)) return false;
  return rule.keys.every(k => (k === "shape" || k === "fill" ? true : a[k] === b[k]));
}

/** Tile indices grouped by equivalence. */
export function classes(tiles: readonly Tile[], rule: Rule): number[][] {
  const out: number[][] = [];
  tiles.forEach((t, i) => {
    const c = out.find(cl => equivalent(tiles[cl[0]], t, rule));
    if (c) c.push(i);
    else out.push([i]);
  });
  return out;
}

/** Share of the figures' area that has to differ for a human to see the difference at tile size. */
export const MIN_DIFF = 0.06;

const diffGrid: Record<string, Pt[]> = {};
const insideGrid = (shape: ShapeId): Pt[] => {
  if (!diffGrid[shape]) {
    diffGrid[shape] = [];
    const N = 41;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const p: Pt = [-1.3 + ((i + 0.43) * 2.6) / N, -1.3 + ((j + 0.29) * 2.6) / N];
      if (outlineHas(shape, p) === 1) diffGrid[shape].push(p);
    }
  }
  return diffGrid[shape];
};
const diffCache = new Map<string, number>();

/**
 * Share of the outline's area where the fills of two tiles differ, at the alignment `group` allows that makes them most alike
 * (so a figure only counts as different if it is different however you turn it).
 */
export function figureDiff(a: Tile, b: Tile, group: Group): number {
  const { shape } = a;
  const n = SHAPES[shape].n;
  const ta = pose(a);
  const tb = pose(b);
  // canonical poses: what matters is the mirror parity (rot), nothing (any), or the exact pose (none)
  const ga: G = group === "none" ? ta : { a: 0, th: 0 };
  const gb: G = group === "none" ? tb : { a: (ta.a ^ tb.a) as 0 | 1, th: 0 };
  const key = `${shape}/${a.fill}/${b.fill}/${group}/${ga.a}${ga.th}/${gb.a}${gb.th}`;
  const hit = diffCache.get(key);
  if (hit !== undefined) return hit;
  const ra = regions(shape, a.fill);
  const rb = regions(shape, b.fill);
  const pts = insideGrid(shape);
  const aligns: G[] = [];
  if (group === "none") aligns.push({ a: 0, th: 0 });
  else for (const m of group === "any" ? [0, 1] as const : [0] as const) for (let j = 0; j < n; j++) aligns.push({ a: m, th: (360 * j) / n });
  let best = 1;
  for (const h of aligns) {
    const gi = inv(mul(h, gb));
    const gj = inv(ga);
    let x = 0;
    for (const p of pts) if ((inFill(ra, applyG(gj, p)) === 1) !== (inFill(rb, applyG(gi, p)) === 1)) x++;
    best = Math.min(best, x / pts.length);
  }
  diffCache.set(key, best);
  return best;
}

// ---- generator --------------------------------------------------------------------------------------------------------------

/** Hues that stay apart for red-green colour blindness: blue, orange, purple, teal, pink. */
export const PALETTE = ["#4a6fd0", "#e8873a", "#8d5fc4", "#2fa39b", "#d6568f"];
export const BASE_SIZE = 0.72;
export const SIZES = { small: 0.46, big: 1 };
const NOISE_SIZES = [0.6, 0.8, 1];
const FAMILIES: FillId[][] = [["corner", "skewCorner"], ["slice", "halfWedge"], ["band", "diag"], ["inner", "innerTurn"]];

const ALL_ATTRS: Attr[] = ["shape", "fill", "marks", "color", "size", "line"];

type Rng = () => number;
const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)];

/**
 * Values for one noise attribute: random, at least two kinds on show, and never "all but one alike" (that would make a second
 * odd one out).
 */
function scatter<T>(n: number, values: readonly T[], rng: Rng): T[] {
  for (let i = 0; i < 200; i++) {
    const v = Array.from({ length: n }, () => pick(values, rng));
    const counts = new Map<T, number>();
    for (const x of v) counts.set(x, (counts.get(x) ?? 0) + 1);
    if (counts.size >= 2 && Math.max(...counts.values()) < n - 1) return v;
  }
  // 2 values for n = 3 cannot avoid "2 + 1": fall back to something varied
  return Array.from({ length: n }, (_, i) => values[i % values.length]);
}

const randomPose = (t: Tile, v: Variant, nTurns: number, rng: Rng): Pick<Tile, "alpha" | "k" | "m"> => {
  const step = v.rotStep ?? 90;
  return {
    alpha: Math.floor(rng() * nTurns) * step,
    k: Math.floor(rng() * SHAPES[t.shape].n),
    m: v.group === "any" ? (rng() < 0.5 ? 1 : 0) : t.m,
  };
};

/** Another fill for the odd tile: any other fill of the shape, or a close relative when `subtle`. */
function otherFill(base: FillId, shape: ShapeId, v: Variant, rng: Rng): FillId | null {
  let options = v.fills.filter(f => f !== base && fillsFor(shape).includes(f));
  if (v.subtle) {
    const rel = FAMILIES.find(f => f.includes(base))?.filter(f => f !== base && options.includes(f));
    if (rel?.length) options = rel;
  }
  return options.length ? pick(options, rng) : null;
}

/** Builds one question for a variant with `n` tiles. The result is re-checked with `classes`; failed attempts are discarded. */
export function buildPattern(v: Variant, n: number, rng: Rng = Math.random): PatternQuestion {
  const noise = new Set(v.noise);
  const keys = ALL_ATTRS.filter(a => !noise.has(a as never));
  const marksOn = v.breaks.includes("marks");
  const rule: Rule = { group: v.group, keys };
  const nTurns = Math.round(360 / (v.rotStep ?? 90));
  for (let attempt = 0; attempt < 500; attempt++) {
    const brk = pick(v.breaks, rng);
    const shape = pick(v.shapes, rng);
    const fills = v.fills.filter(f => fillsFor(shape).includes(f));
    if (!fills.length) continue;
    const fill = pick(fills, rng);
    const base: Tile = {
      shape,
      fill,
      m: 0,
      alpha: 0,
      k: v.group === "none" ? Math.floor(rng() * SHAPES[shape].n) : 0,
      color: Math.floor(rng() * PALETTE.length),
      size: BASE_SIZE,
      line: 0,
      marks: marksOn ? 1 + Math.floor(rng() * 3) : 0,
    };
    const majority = (): Tile => {
      const t = { ...base };
      if (v.spin) Object.assign(t, randomPose(t, v, nTurns, rng));
      return t;
    };
    const tiles = Array.from({ length: n - 1 }, majority);
    const odd = v.spin ? majority() : { ...base };
    let ok = true;
    switch (brk) {
      case "color": odd.color = (base.color + 1 + Math.floor(rng() * (PALETTE.length - 1))) % PALETTE.length; break;
      case "size": odd.size = rng() < 0.5 ? SIZES.small : SIZES.big; break;
      case "line": odd.line = 1; break;
      case "marks": odd.marks = base.marks === 1 ? 2 + Math.floor(rng() * 2) : pick([1, base.marks + 1, base.marks + 2].filter(x => x !== base.marks && x <= 4), rng); break;
      case "shape": {
        const others = v.shapes.filter(s => s !== shape && fillsFor(s).includes(fill));
        if (!others.length) ok = false;
        else odd.shape = pick(others, rng);
        break;
      }
      case "fill": {
        const f = otherFill(fill, shape, v, rng);
        if (!f) ok = false;
        else odd.fill = f;
        break;
      }
      case "mirror":
        if (hasMirrorSymmetry(shape, fill)) ok = false;
        else odd.m = (1 - base.m) as 0 | 1;
        break;
      case "pose": {
        const choices: Pick<Tile, "k" | "m">[] = [];
        for (const m of [0, 1] as const) for (let k = 0; k < SHAPES[shape].n; k++) choices.push({ k, m });
        const alt = choices.filter(c => !sameFigure(base, { ...base, ...c }, "none"));
        if (!alt.length) ok = false;
        else Object.assign(odd, pick(alt, rng));
        break;
      }
    }
    if (!ok) continue;
    // A different figure must also LOOK different: enough of the area has to change, whatever the best alignment.
    if ((brk === "fill" || brk === "mirror" || brk === "pose") && figureDiff(tiles[0], odd, v.group) < MIN_DIFF) continue;
    // Noise attributes: scattered over all tiles, the odd one included.
    const all = [...tiles, odd];
    if (noise.has("color")) {
      const values = scatter(n, PALETTE.map((_, i) => i), rng);
      all.forEach((t, i) => { t.color = values[i]; });
    }
    if (noise.has("line")) {
      const values = scatter<0 | 1>(n, [0, 1], rng);
      all.forEach((t, i) => { t.line = values[i]; });
    }
    if (noise.has("size")) {
      const values = scatter(n, NOISE_SIZES, rng);
      all.forEach((t, i) => { t.size = values[i]; });
    }
    // Place the odd tile at a uniformly random position.
    const at = Math.floor(rng() * n);
    const ordered = [...tiles.slice(0, at), odd, ...tiles.slice(at)];
    const cl = classes(ordered, rule);
    if (cl.length === 2 && cl.some(c => c.length === 1 && c[0] === at) && cl.some(c => c.length === n - 1)) return { tiles: ordered, odd: at, rule, broke: brk };
  }
  throw new Error("could not build a pattern question");
}

