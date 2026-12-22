/**
 * Pure geometry of an odd-one-out option: an engine `Scene` and the engine `Dictionary` become a flat draw list in a 100 x 100
 * frame. No Preact, no DOM. The same frame and padding are used for every option; nothing here adds or removes a visible
 * difference the engine did not prove:
 *
 * - The scene is drawn in its canonical form (`canonScene`): unordered arrangements are sorted, so the order the generator
 *   built the elements in never shows, and equal pictures (as the engine counts them) are drawn identically.
 * - Sizes use the engine's own `elementExtent` (share of the inner frame, 88 units): an element is never drawn smaller.
 *   Only the contents of a nested scene may shrink (by one common factor), because they must fit inside the frame shape.
 * - A pictogram without a colour shows its natural artwork when the dictionary declares natural colours, else it is tinted in
 *   the neutral ink; a pictogram with a colour is tinted with it (see `paintOf`).
 */
import type { Dictionary, Fill, Scene, Size } from "../../oddone-engine";
import { buildIndex, labelOf, type Index } from "../../oddone-engine/index-dict";
import { outlinePolygon, splitRegions, type Pt } from "../../oddone-engine/outline";
import { canonScene, elementExtent, type CElement, type CScene, type GlyphKind } from "../../oddone-engine/scene";

/** Side of the square drawing frame; every option uses the same one. */
export const FRAME = 100;
/** Padding between the frame and the arrangement. */
export const PAD = 6;
/** Width of the arrangement area. */
export const INNER = FRAME - 2 * PAD;
/** Neutral ink: the colour of elements without a colour. */
export const ink = "#4b5578";

/** Share of the frame width an element of this size takes (small 0.6, medium 0.8, large 1), straight from the engine. */
export function sizeFactor(size: Size): number {
  return elementExtent("single", 1, size);
}

// ---- types --------------------------------------------------------------------------------------------------------------

export type XY = [number, number];

/** Outline of a shape or swatch in the element's own coordinates (centre 0,0, y down, before mirror and turn). */
export type Geometry =
  | { type: "circle"; r: number }
  | { type: "poly"; points: XY[] }
  | { type: "rect"; half: number; radius: number };

export interface SplitDraw {
  /** Both regions of the cut, in the element's own coordinates. */
  regions: [XY[], XY[]];
  /** Index (0 or 1) of the shaded region. */
  shaded: 0 | 1;
  /** The cut, from one end to the other. */
  cut: [XY, XY];
}

export interface DrawItem {
  /** Index in the canonical element list of the scene. */
  index: number;
  /** "frame" is the container of a nested scene; everything else is "content". */
  role: "content" | "frame";
  kind: GlyphKind;
  glyph: string;
  cx: number;
  cy: number;
  /** Side of the element's box in frame units (what the engine calls the extent). */
  extent: number;
  /** Radius of a circle around (cx, cy) that contains everything drawn, whatever the turn. */
  reach: number;
  /** Degrees clockwise. Mirror (about the vertical axis through the centre) is applied before the turn. */
  turn: number;
  mirror: boolean;
  size: Size;
  fill: Fill;
  /** Palette colour as a hex string; null = neutral ink. For a "duotone" pictogram: the colour it is tinted with. */
  colour: string | null;
  /** Pictograms only: "duotone" = drawn in `colour` (or ink); "none" = the natural artwork. */
  tint: "duotone" | "none";
  /** Pictograms only: the emoji text. */
  emoji: string | null;
  /** Words only: the word to set (as the dictionary spells it in the locale) and its font size in frame units; text is centred on (cx, cy). */
  text: string | null;
  fontSize: number;
  /** Shapes and swatches only. */
  geometry: Geometry | null;
  /** Split scenes only. */
  split: SplitDraw | null;
  /** Outline stroke width. */
  stroke: number;
  /** A white rim keeps content visible on a solid or striped frame (it could have the frame's colour). */
  halo: boolean;
  /** Darker version of `colour` (null for ink): a thin edge stroke for solid and striped fills, an underlay for outlines. */
  edge: string | null;
}

export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SceneLayout {
  arrangement: string;
  /** Lines of a linked scene, drawn first (under the elements). */
  lines: Line[];
  /** Back to front. */
  items: DrawItem[];
  /** Width of a line. */
  lineWidth: number;
}

// ---- lattice ------------------------------------------------------------------------------------------------------------

export interface Lattice {
  cols: number;
  rows: number;
  /** Width of a cell as a share of the frame width (1 / cols). */
  cell: number;
  /** Cell centres in [0, 1] x [0, 1], row-major; a short last row is centred; the rows block is centred vertically. */
  cells: { x: number; y: number }[];
}

/** cols = ceil(sqrt(k)), rows = ceil(k / cols): the lattice the engine's `elementExtent` assumes. */
export function latticeCells(k: number): Lattice {
  if (k <= 0) return { cols: 1, rows: 0, cell: 1, cells: [] };
  const cols = Math.ceil(Math.sqrt(k));
  const rows = Math.ceil(k / cols);
  const cells: { x: number; y: number }[] = [];
  for (let i = 0; i < k; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const inRow = r === rows - 1 ? k - (rows - 1) * cols : cols;
    cells.push({ x: (c + 0.5 + (cols - inRow) / 2) / cols, y: 0.5 + (r + 0.5 - rows / 2) / cols });
  }
  return { cols, rows, cell: 1 / cols, cells };
}

const px = (u: number): number => PAD + u * INNER;
const round3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Deterministic value in [0, 1) from two integers. */
function hash01(a: number, b: number): number {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// ---- glyph geometry -----------------------------------------------------------------------------------------------------

/** Largest distance of a shape's vertices from its centre that stays inside its box once turned (0.5 = the inscribed circle). */
const REACH_LIMIT = 0.54;
const SWATCH_SIDE = 0.78;
const SWATCH_ROUND = 0.16;

interface ShapeGeo {
  poly: Pt[] | null;
  /** Scale that keeps the turned polygon within REACH_LIMIT of its box. */
  scale: number;
}

const shapeCache = new Map<string, ShapeGeo>();

function shapeGeo(outline: string): ShapeGeo {
  let g = shapeCache.get(outline);
  if (g) return g;
  const p = outlinePolygon(outline);
  if (p === null || p === "circle") g = { poly: null, scale: 1 };
  else {
    let far = 0;
    for (const [x, y] of p) far = Math.max(far, Math.hypot(x - 0.5, y - 0.5));
    g = { poly: p as Pt[], scale: far > REACH_LIMIT ? REACH_LIMIT / far : 1 };
  }
  shapeCache.set(outline, g);
  return g;
}

/** Unit-square point (y up) to element coordinates (y down). */
function local(p: Pt, scale: number, extent: number): XY {
  return [round3((p[0] - 0.5) * extent * scale), round3(-(p[1] - 0.5) * extent * scale)];
}

interface Built {
  geometry: Geometry | null;
  split: SplitDraw | null;
  reach: number;
}

function buildGeometry(ix: Index, el: CElement, extent: number, splitSpec: CScene["split"]): Built {
  if (el.kind === "pictogram") return { geometry: null, split: null, reach: extent * 0.5 };
  if (el.kind === "swatch") {
    const half = (SWATCH_SIDE * extent) / 2;
    const radius = SWATCH_ROUND * SWATCH_SIDE * extent;
    return { geometry: { type: "rect", half, radius }, split: null, reach: (half - radius) * Math.SQRT2 + radius };
  }
  const def = ix.shapes[el.gi];
  const sg = shapeGeo(def.outline);
  if (sg.poly === null) return { geometry: { type: "circle", r: extent / 2 }, split: null, reach: extent / 2 };
  const points = sg.poly.map((p) => local(p, sg.scale, extent));
  let reach = 0;
  for (const [x, y] of points) reach = Math.max(reach, Math.hypot(x, y));
  let split: SplitDraw | null = null;
  if (splitSpec) {
    const regions = splitRegions(def.outline, splitSpec.cut);
    if (regions && regions.length === 2) {
      const r0 = regions[0].polygon;
      const r1 = regions[1].polygon;
      const shared: Pt[] = r0.filter((a) => r1.some((b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6));
      if (shared.length >= 2) {
        const a = shared[0] as Pt;
        let b = shared[1] as Pt;
        for (const q of shared) if (Math.hypot(q[0] - a[0], q[1] - a[1]) > Math.hypot(b[0] - a[0], b[1] - a[1])) b = q;
        split = {
          regions: [r0.map((p) => local(p, sg.scale, extent)), r1.map((p) => local(p, sg.scale, extent))],
          shaded: splitSpec.shaded === 1 ? 1 : 0,
          cut: [local(a, sg.scale, extent), local(b, sg.scale, extent)],
        };
      }
    }
  }
  return { geometry: { type: "poly", points }, split, reach };
}

// ---- index cache --------------------------------------------------------------------------------------------------------

const indexCache = new WeakMap<Dictionary, Index>();

function indexOf(dict: Dictionary): Index {
  let ix = indexCache.get(dict);
  if (!ix) {
    ix = buildIndex(dict);
    indexCache.set(dict, ix);
  }
  return ix;
}

// ---- items --------------------------------------------------------------------------------------------------------------

interface Ctx {
  ix: Index;
  dict: Dictionary;
  locale: string;
  splitSpec: CScene["split"];
}

const hexOf = (ctx: Ctx, id: string | null): string | null => (id === null ? null : (ctx.dict.colours?.[id]?.hex ?? null));

/** A darker version of a hex colour: the thin edge that keeps very light fills (white, yellow) visible on a white tile. */
export function darken(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (shift: number): string =>
    Math.round(((n >> shift) & 255) * 0.62)
      .toString(16)
      .padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/**
 * What a pictogram shows. No colour: its natural artwork when it has natural colours, else the neutral ink as a duotone tint
 * (so a vehicle never shows platform colours). A colour: tinted, unless it is the single natural colour (the engine's
 * canonical form already turns that into "no colour").
 */
function paintOf(ctx: Ctx, el: CElement): { colour: string | null; tint: "duotone" | "none" } {
  if (el.kind !== "pictogram" || el.word) return { colour: hexOf(ctx, el.colour), tint: "none" };
  const def = ctx.ix.pictos[el.gi];
  if (!def.recolourable) return { colour: null, tint: "none" };
  if (el.colour !== null) return { colour: hexOf(ctx, el.colour), tint: "duotone" };
  return { colour: null, tint: def.natural_colours.length > 0 ? "none" : "duotone" };
}

function makeItem(ctx: Ctx, el: CElement, index: number, role: "content" | "frame", cx: number, cy: number, extent: number, halo: boolean): DrawItem {
  const paint = paintOf(ctx, el);
  const built = buildGeometry(ctx.ix, el, extent, role === "content" && ctx.splitSpec ? ctx.splitSpec : null);
  const emoji = el.kind === "pictogram" && !el.word ? ctx.ix.pictos[el.gi].asset : null;
  return {
    index,
    role,
    kind: el.kind,
    glyph: el.glyph,
    cx: round3(cx),
    cy: round3(cy),
    extent: round3(extent),
    reach: round3(built.reach),
    turn: el.turn,
    mirror: el.mirror,
    size: el.size,
    fill: el.fill,
    colour: paint.colour,
    tint: paint.tint,
    emoji,
    text: null,
    fontSize: 0,
    geometry: built.geometry,
    split: built.split,
    stroke: round3(extent * (role === "frame" ? 0.05 : 0.07)),
    edge: paint.colour === null ? null : darken(paint.colour),
    halo,
  };
}

// ---- cell assignment ----------------------------------------------------------------------------------------------------

type P2 = { x: number; y: number };

/** Hill-climbs over swaps of lattice cells until `cost` stops falling; deterministic. */
function arrangeCells(cells: P2[], cost: (pos: P2[]) => number): P2[] {
  let pos = cells.slice();
  let best = cost(pos);
  for (let pass = 0; pass < 12; pass++) {
    let improved = false;
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) {
        const next = pos.slice();
        next[i] = pos[j] as P2;
        next[j] = pos[i] as P2;
        const c = cost(next);
        if (c < best - 1e-9) {
          pos = next;
          best = c;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return pos;
}

function distToSegment(p: P2, a: P2, b: P2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

// ---- arrangements -------------------------------------------------------------------------------------------------------

function latticeAbs(k: number): P2[] {
  return latticeCells(k).cells.map((c) => ({ x: px(c.x), y: px(c.y) }));
}

function ringPositions(ext: number[]): P2[] | null {
  const k = ext.length;
  if (k < 3) return null;
  const sin = Math.sin(Math.PI / k);
  let rMin = 0;
  for (let i = 0; i < k; i++) rMin = Math.max(rMin, ((ext[i] as number) + (ext[(i + 1) % k] as number)) / 2 / (2 * sin));
  const rMax = INNER / 2 - Math.max(...ext) / 2;
  if (rMin > rMax + 1e-9) return null;
  const r = Math.min(rMax, rMin * 1.2);
  const start = -Math.PI / 2 + (k % 2 === 0 ? Math.PI / k : 0);
  return ext.map((_, i) => ({ x: FRAME / 2 + r * Math.cos(start + (2 * Math.PI * i) / k), y: FRAME / 2 + r * Math.sin(start + (2 * Math.PI * i) / k) }));
}

function templatePositions(slots: number[][] | undefined, ext: number[]): P2[] | null {
  const k = ext.length;
  if (!slots || slots.length !== k) return null;
  const pos = slots.map((s) => ({ x: px((s[0] as number) + (s[2] as number) / 2), y: px((s[1] as number) + (s[3] as number) / 2) }));
  for (let i = 0; i < k; i++) {
    const p = pos[i] as P2;
    const e = ext[i] as number;
    if (p.x - e / 2 < PAD - 1e-9 || p.x + e / 2 > FRAME - PAD + 1e-9 || p.y - e / 2 < PAD - 1e-9 || p.y + e / 2 > FRAME - PAD + 1e-9) return null;
    for (let j = i + 1; j < k; j++) {
      const q = pos[j] as P2;
      if (Math.hypot(p.x - q.x, p.y - q.y) < (e + (ext[j] as number)) / 2 - 1e-9) return null;
    }
  }
  return pos;
}

function scatterPositions(ext: number[]): P2[] {
  const k = ext.length;
  const lat = latticeCells(k);
  const cellPx = INNER * lat.cell;
  return lat.cells.map((c, i) => {
    const room = (cellPx - (ext[i] as number)) / 2;
    const max = Math.max(0, Math.min(0.12 * cellPx, room));
    return { x: px(c.x) + (hash01(i, k) * 2 - 1) * max, y: px(c.y) + (hash01(i, k + 97) * 2 - 1) * max };
  });
}

/** Moves the second element of every pair toward the first until they overlap by ~30% of the smaller extent. */
function overlapPositions(ext: number[], pairs: [number, number][]): P2[] {
  const k = ext.length;
  const lat = latticeAbs(k);
  const dist = (p: P2, q: P2): number => Math.hypot(p.x - q.x, p.y - q.y);
  let pos = arrangeCells(lat, (p) => pairs.reduce((s, [a, b]) => s + dist(p[a] as P2, p[b] as P2), 0));
  const paired = (i: number, j: number): boolean => pairs.some(([a, b]) => (a === i && b === j) || (a === j && b === i));
  const clash = (p: P2[], moved: number[]): number => {
    let bad = 0;
    for (const m of moved) {
      for (let o = 0; o < k; o++) {
        if (o === m || moved.includes(o) && o < m) continue;
        if (paired(m, o)) continue;
        const gap = dist(p[m] as P2, p[o] as P2) - ((ext[m] as number) + (ext[o] as number)) / 2;
        if (gap < -1e-6) bad += -gap;
      }
    }
    return bad;
  };
  for (const [a, b] of pairs) {
    const pa = pos[a] as P2;
    const pb = pos[b] as P2;
    const d = dist(pa, pb);
    const want = ((ext[a] as number) + (ext[b] as number)) / 2 - 0.3 * Math.min(ext[a] as number, ext[b] as number);
    if (d <= want + 1e-9) continue;
    const ux = (pb.x - pa.x) / d;
    const uy = (pb.y - pa.y) / d;
    const shift = d - want;
    const tries: { pos: P2[]; moved: number[] }[] = [];
    const withMove = (ma: number, mb: number): P2[] => {
      const next = pos.slice();
      next[a] = { x: pa.x + ux * ma, y: pa.y + uy * ma };
      next[b] = { x: pb.x - ux * mb, y: pb.y - uy * mb };
      return next;
    };
    tries.push({ pos: withMove(0, shift), moved: [b] });
    tries.push({ pos: withMove(shift, 0), moved: [a] });
    tries.push({ pos: withMove(shift / 2, shift / 2), moved: [a, b] });
    let best = tries[0] as (typeof tries)[number];
    let bestBad = Infinity;
    for (const t of tries) {
      const bad = clash(t.pos, t.moved);
      if (bad < bestBad - 1e-9) {
        best = t;
        bestBad = bad;
      }
    }
    pos = best.pos;
  }
  // centre the group in the frame (a translation keeps every relation)
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  pos.forEach((p, i) => {
    const h = (ext[i] as number) / 2;
    x0 = Math.min(x0, p.x - h);
    x1 = Math.max(x1, p.x + h);
    y0 = Math.min(y0, p.y - h);
    y1 = Math.max(y1, p.y + h);
  });
  const dx = FRAME / 2 - (x0 + x1) / 2;
  const dy = FRAME / 2 - (y0 + y1) / 2;
  return pos.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

/** Lattice positions with partners of a linked scene next to each other and no line through a third element. */
function linkedPositions(ext: number[], pairs: [number, number][]): P2[] {
  const k = ext.length;
  return arrangeCells(latticeAbs(k), (p) => {
    let cost = 0;
    for (const [a, b] of pairs) {
      const pa = p[a] as P2;
      const pb = p[b] as P2;
      cost += Math.hypot(pa.x - pb.x, pa.y - pb.y);
      for (let o = 0; o < k; o++) if (o !== a && o !== b && distToSegment(p[o] as P2, pa, pb) < (ext[o] as number) * 0.5) cost += 1000;
    }
    return cost;
  });
}

// ---- nested -------------------------------------------------------------------------------------------------------------

/** Area the engine's legibility check assumes for the contents of a frame (share of the option width). */
const NESTED_AREA = 0.85;
/** Contents of a nested scene shrink by at most this factor (awkward frames such as stars leave little room). */
export const MIN_SHRINK = 0.2;

function regionOf(item: DrawItem): XY[] {
  const g = item.geometry;
  let pts: XY[];
  if (g === null) {
    const r = item.extent * 0.42;
    pts = Array.from({ length: 32 }, (_, i): XY => [r * Math.cos((2 * Math.PI * i) / 32), r * Math.sin((2 * Math.PI * i) / 32)]);
  } else if (g.type === "circle") pts = Array.from({ length: 64 }, (_, i): XY => [g.r * Math.cos((2 * Math.PI * i) / 64), g.r * Math.sin((2 * Math.PI * i) / 64)]);
  else if (g.type === "rect") pts = [[-g.half, -g.half], [g.half, -g.half], [g.half, g.half], [-g.half, g.half]];
  else pts = g.points;
  const rad = (item.turn * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return pts.map(([x0, y0]): XY => {
    const x = item.mirror ? -x0 : x0;
    return [item.cx + x * cos - y0 * sin, item.cy + x * sin + y0 * cos];
  });
}

/** Whether a disc lies inside the polygon, at least `margin` away from its edges. */
function discInside(poly: XY[], x: number, y: number, r: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as XY;
    const [xj, yj] = poly[j] as XY;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    if (distToSegment({ x, y }, { x: xi, y: yi }, { x: xj, y: yj }) < r) return false;
  }
  return inside;
}

// ---- words --------------------------------------------------------------------------------------------------------------

/** Average width of one character as a share of the font size (a sans-serif word with a capital); the fit is deliberately roomy. */
export const CHAR_W = 0.6;
/** Share of the arrangement width a word may take. */
const WORD_FIT = 0.94;
/** Largest font size (frame units) a single word is set in; words of seven characters and more shrink to fit the width instead. */
export const WORD_FONT_MAX = 26;

/**
 * Font size of a word on a line of height `line` (frame units): the same size for every short word (so the length of a word never looks
 * like a difference between options), smaller only when the word would not fit the width, or the line.
 */
export function wordFont(text: string, line: number, size: Size): number {
  const scale = sizeFactor(size) / sizeFactor("medium");
  const cap = Math.min(WORD_FONT_MAX, line * 0.5) * scale;
  const fit = (INNER * WORD_FIT * scale) / (Math.max(text.length, 1) * CHAR_W);
  return round3(Math.min(cap, fit));
}

/** Words are lines of text, one below the other, centred: the same frame and padding as every other option. Text, not artwork: `text` is the word. */
function layoutWords(ctx: Ctx, canon: CScene): SceneLayout {
  const k = canon.els.length;
  const line = INNER / k;
  const items = canon.els.map((el, i) => {
    const text = labelOf(ctx.dict, el.glyph, ctx.locale);
    const fontSize = wordFont(text, line, el.size);
    const width = text.length * CHAR_W * fontSize;
    const it = makeItem(ctx, el, i, "content", FRAME / 2, PAD + (i + 0.5) * line, line, false);
    return { ...it, text, fontSize, emoji: null, reach: round3(Math.hypot(width / 2, fontSize / 2)) };
  });
  return { arrangement: canon.arrangement, lines: [], items, lineWidth: 2.4 };
}

// ---- layout -------------------------------------------------------------------------------------------------------------

/** `locale` names the language of the words (default: the dictionary's own). */
export function layoutScene(scene: Scene, dict: Dictionary, ix: Index = indexOf(dict), locale: string = dict.meta.default_locale): SceneLayout {
  const canon = canonScene(ix, scene);
  if (!canon || canon.els.length === 0) return { arrangement: scene.arrangement, lines: [], items: [], lineWidth: 0 };
  const ctx: Ctx = { ix, dict, locale, splitSpec: canon.split };
  if (canon.els.every((e) => e.word)) return layoutWords(ctx, canon);
  const { arrangement, els } = canon;
  const lineWidth = 2.4;

  if (arrangement === "single" || arrangement === "split") {
    const el = els[0] as CElement;
    const e = INNER * elementExtent(arrangement, 1, el.size);
    return { arrangement, lines: [], items: [makeItem(ctx, el, 0, "content", FRAME / 2, FRAME / 2, e, false)], lineWidth };
  }

  if (arrangement === "nested") return layoutNested(ctx, canon, lineWidth);

  const k = els.length;
  const ext = els.map((e) => INNER * elementExtent(arrangement, k, e.size));
  let pos: P2[] | null = null;
  let lines: Line[] = [];
  if (arrangement === "ring") pos = ringPositions(ext);
  else if (arrangement === "scatter") pos = scatterPositions(ext);
  else if (arrangement === "overlap") pos = overlapPositions(ext, canon.pairs);
  else if (arrangement === "linked") pos = linkedPositions(ext, canon.pairs);
  else if (arrangement !== "row" && arrangement !== "grid") pos = templatePositions(dict.templates?.[arrangement]?.slots, ext);
  pos ??= latticeAbs(k);
  if (arrangement === "linked") {
    lines = canon.pairs.map(([a, b]) => ({ x1: round3((pos as P2[])[a]!.x), y1: round3((pos as P2[])[a]!.y), x2: round3((pos as P2[])[b]!.x), y2: round3((pos as P2[])[b]!.y) }));
  }
  const items = els.map((el, i) => makeItem(ctx, el, i, "content", (pos as P2[])[i]!.x, (pos as P2[])[i]!.y, ext[i] as number, false));
  return { arrangement, lines, items, lineWidth };
}

function layoutNested(ctx: Ctx, canon: CScene, lineWidth: number): SceneLayout {
  const els = canon.els;
  const frameEl = els[0] as CElement;
  const frame = makeItem(ctx, frameEl, 0, "frame", FRAME / 2, FRAME / 2, INNER * elementExtent("nested", 1, frameEl.size), false);
  const contents = els.slice(1);
  const k = contents.length;
  if (k === 0) return { arrangement: "nested", lines: [], items: [frame], lineWidth };
  const lat = latticeCells(k);
  const box = NESTED_AREA * INNER;
  const base = contents.map((e) => NESTED_AREA * INNER * elementExtent("nested", k, e.size));
  const region = regionOf(frame);
  const margin = frame.fill === "outline" || frame.fill === "striped" || frame.fill === "solid" ? frame.stroke / 2 + 0.8 : 0.8;
  // largest common shrink factor t (and smallest vertical shift) with every content disc inside the frame shape
  let found: { t: number; dy: number } | null = null;
  const shifts: number[] = [0];
  for (let s = 2; s <= 16; s += 2) shifts.push(s, -s);
  search: for (let t = 1; t >= MIN_SHRINK - 1e-9; t -= 0.02) {
    for (const dy of shifts) {
      let ok = true;
      for (let i = 0; i < k && ok; i++) {
        const c = lat.cells[i] as { x: number; y: number };
        const x = FRAME / 2 + (c.x - 0.5) * box * t;
        const y = FRAME / 2 + dy + (c.y - 0.5) * box * t;
        ok = discInside(region, x, y, ((base[i] as number) * t) / 2 + margin);
      }
      if (ok) {
        found = { t, dy };
        break search;
      }
    }
  }
  const { t, dy } = found ?? { t: MIN_SHRINK, dy: 0 };
  const halo = frame.fill !== "outline";
  const items: DrawItem[] = [frame];
  contents.forEach((el, i) => {
    const c = lat.cells[i] as { x: number; y: number };
    items.push(makeItem(ctx, el, i + 1, "content", FRAME / 2 + (c.x - 0.5) * box * t, FRAME / 2 + dy + (c.y - 0.5) * box * t, (base[i] as number) * t, halo));
  });
  return { arrangement: "nested", lines: [], items, lineWidth };
}
