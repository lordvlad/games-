/** Shared building blocks of the realisers: glyph pools, colour cliques, safe partitions and the spec -> scene step. */
import { colourUsable, rotOrder, type Index } from "../index-dict";
import { difficulty } from "../difficulty";
import type { Rng } from "../prng";
import { canonScene, detailLegible, elementExtent, glyphKind, wordExtent, type CScene, type GlyphKind } from "../scene";
import { wordWindow, type TierCfg } from "../tiers";
import type { Element, FamilyId, Fill, Scene, Size } from "../types";
import type { Plan, Spec } from "./types";

// ---- glyph pools ------------------------------------------------------------------------------------------------------------

export interface PoolOpts {
  recolourable?: boolean;
  repeatable?: boolean;
  /** No mirror axis: mirror images differ. */
  chiral?: boolean;
  /** Has a mirror axis. */
  symmetric?: boolean;
  /** A turn can be seen (not continuously symmetric). */
  turnable?: boolean;
}

const poolCache = new WeakMap<Index, Map<string, number[]>>();

function cached(ix: Index, key: string, build: () => number[]): number[] {
  let m = poolCache.get(ix);
  if (!m) {
    m = new Map();
    poolCache.set(ix, m);
  }
  let v = m.get(key);
  if (!v) {
    v = build();
    m.set(key, v);
  }
  return v;
}

/**
 * Pictograms usable at the plan's tier (familiarity) with the given properties. Indices into the dictionary's pictograms. Word modes
 * draw only on word glyphs of the plan's part of speech inside the tier's word window; the picture modes never draw on words.
 */
export function pictoPool(plan: Plan, o: PoolOpts = {}): number[] {
  const words = plan.hasW;
  const window = wordWindow(plan.tier);
  const key = `${words ? `w${plan.pos}|${window.join("-")}` : "p"}|${plan.tier.id}|${o.recolourable ? "r" : ""}${o.repeatable ? "t" : ""}${o.chiral ? "c" : ""}${o.symmetric ? "s" : ""}${o.turnable ? "u" : ""}`;
  return cached(plan.ix, key, () => {
    const out: number[] = [];
    plan.ix.pictos.forEach((p, i) => {
      if ((p.word !== undefined) !== words) return;
      if (p.word && p.word.pos !== plan.pos) return;
      if (p.familiarity < plan.tier.min_familiarity) return;
      if (p.word && p.familiarity > window[1] + 1e-9) return;
      if (o.recolourable && !p.recolourable) return;
      if (o.repeatable && p.repeatable === false) return;
      const axis = p.mirror_axes === "inf" || p.mirror_axes > 0;
      if (o.chiral && axis) return;
      if (o.symmetric && !axis) return;
      if (o.turnable && p.rotation_order === "inf") return;
      out.push(i);
    });
    return out;
  });
}

export function shapePool(plan: Plan, o: PoolOpts = {}): number[] {
  const key = `s|${o.chiral ? "c" : ""}${o.symmetric ? "s" : ""}${o.turnable ? "u" : ""}`;
  return cached(plan.ix, key, () => {
    const out: number[] = [];
    plan.ix.shapes.forEach((s, i) => {
      const axis = s.mirror_axes === "inf" || s.mirror_axes > 0;
      if (o.chiral && axis) return;
      if (o.symmetric && !axis) return;
      if (o.turnable && s.rotation_order === "inf") return;
      out.push(i);
    });
    return out;
  });
}

/** Glyph ids of the plan's unit kind, as a pool with the given properties. */
export function unitPool(plan: Plan, o: PoolOpts = {}): string[] {
  if (plan.unitKind === "pictogram") return pictoPool(plan, { ...o, recolourable: o.recolourable ?? (plan.hasC && !plan.colourFree) }).map((i) => plan.ix.pIds[i] as string);
  if (plan.unitKind === "shape") return shapePool(plan, o).map((i) => plan.ix.sIds[i] as string);
  return ["swatch"];
}

/** Whether two glyphs may appear in one puzzle (policy.excluded_pairs). */
export function glyphsCompatible(ix: Index, a: string, b: string): boolean {
  return a === b || !ix.excluded.has(a < b ? `${a}|${b}` : `${b}|${a}`);
}

export function isChiralGlyph(ix: Index, id: string): boolean {
  const p = ix.pIdx.get(id);
  if (p !== undefined) return ix.pictos[p].mirror_axes === 0;
  const s = ix.sIdx.get(id);
  return s !== undefined && ix.shapes[s].mirror_axes === 0;
}

export function isTurnableGlyph(ix: Index, id: string): boolean {
  const p = ix.pIdx.get(id);
  if (p !== undefined) return rotOrder(ix.pictos[p].rotation_order) !== 0;
  const s = ix.sIdx.get(id);
  return s === undefined ? false : rotOrder(ix.shapes[s].rotation_order) !== 0;
}

// ---- random choice helpers --------------------------------------------------------------------------------------------------

/**
 * Picks `count` items from `pool`, round-robin over the groups of `groupOf` (random group order, random member order), so that
 * the picks are as spread over groups as possible.
 */
export function spreadPick<T>(rng: Rng, pool: readonly T[], count: number, groupOf: (item: T) => string): T[] {
  const groups = new Map<string, T[]>();
  for (const item of rng.shuffled(pool)) {
    const g = groupOf(item);
    const list = groups.get(g);
    if (list) list.push(item);
    else groups.set(g, [item]);
  }
  const lists = rng.shuffled([...groups.values()]);
  const out: T[] = [];
  let round = 0;
  while (out.length < count) {
    let added = false;
    for (const l of lists) {
      if (round < l.length && out.length < count) {
        out.push(l[round] as T);
        added = true;
      }
    }
    if (!added) break;
    round++;
  }
  return out;
}

// ---- partitions --------------------------------------------------------------------------------------------------------------

const partitionCache = new Map<number, number[][]>();

function partitions(n: number, max: number = n): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (let first = Math.min(n, max); first >= 1; first--) for (const rest of partitions(n - first, first)) out.push([first, ...rest]);
  return out;
}

/** The splits of n options into groups that single out nobody: at least two groups, and not exactly one single-member group. */
export function safeSplits(n: number): number[][] {
  let v = partitionCache.get(n);
  if (!v) {
    v = partitions(n).filter((p) => p.length >= 2 && p.filter((x) => x === 1).length !== 1);
    partitionCache.set(n, v);
  }
  return v;
}

/** Number of possible splits of n options (all partitions), for documentation and tests. */
export function allSplits(n: number): number[][] {
  return partitions(n);
}

/** Assigns every option to a group of a random safe split with at most `maxGroups` groups. Returns the group of each option. */
export function randomSafeAssignment(rng: Rng, n: number, maxGroups: number, minGroups = 2): number[] | null {
  const options = safeSplits(n).filter((p) => p.length <= maxGroups && p.length >= minGroups);
  if (options.length === 0) return null;
  const sizes = rng.pick(options);
  const slots: number[] = [];
  sizes.forEach((s, g) => {
    for (let i = 0; i < s; i++) slots.push(g);
  });
  return rng.shuffle(slots);
}

// ---- colours ----------------------------------------------------------------------------------------------------------------

/** `size` palette colours that may all be used together, containing `must` (and compatible with `also`). Null if impossible. */
export function colourClique(plan: Plan, size: number, must: readonly string[] = [], also: readonly string[] = []): string[] | null {
  const ix = plan.ix;
  const fixed = [...new Set([...must])];
  for (let i = 0; i < fixed.length; i++) for (let j = i + 1; j < fixed.length; j++) if (!colourUsable(ix, fixed[i] as string, fixed[j] as string)) return null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const chosen = [...fixed];
    for (const c of plan.rng.shuffled(ix.cIds)) {
      if (chosen.length >= size) break;
      if (chosen.includes(c)) continue;
      if (chosen.every((o) => colourUsable(ix, c, o)) && also.every((o) => colourUsable(ix, c, o))) chosen.push(c);
    }
    if (chosen.length >= size) return chosen;
  }
  return null;
}

// ---- specs and scenes -------------------------------------------------------------------------------------------------------

export const SIZE_VALUES: readonly Size[] = ["small", "medium", "large"];
export const FILL_VALUES: readonly Fill[] = ["solid", "outline", "striped"];

export function newSpec(plan: Plan, glyphs: string[]): Spec {
  const unit = plan.unitKind;
  return {
    glyphs,
    unitColours: null,
    colour: unit === "pictogram" ? null : plan.hasC ? plan.baseColour : null,
    size: "medium",
    fill: "solid",
    turn: 0,
    mirror: false,
    frame: null,
    split: null,
    noise: {},
  };
}

/** The arrangement for `k` units, constant over the puzzle through `styleSeed`. */
export function arrangementFor(plan: Plan, k: number, ks: readonly number[]): string {
  if (k <= 1) return "single";
  if (plan.hasW) return "row"; // words are set as lines of text
  const styles = ["row", "scatter", "grid"];
  if (ks.every((x) => x >= 3 || x <= 1)) styles.push("ring");
  if (k <= 9 && ks.every((x) => x === k || x <= 1)) for (const [id, slots] of plan.ix.templates) if (slots === k) styles.push(id);
  const style = styles[plan.styleSeed % styles.length] as string;
  return style === "ring" && k < 3 ? "row" : style;
}

/** Plain scene of a spec (not yet canonical). */
export function specToScene(plan: Plan, spec: Spec, ks: readonly number[]): Scene {
  const ix = plan.ix;
  const nz = spec.noise;
  const size = (nz.size as Size | undefined) ?? spec.size;
  const fill = (nz.fill as Fill | undefined) ?? spec.fill;
  const turn = nz.turn !== undefined ? Number(nz.turn) : spec.turn;
  const mirror = nz.mirror !== undefined ? nz.mirror === "1" : spec.mirror;
  const colourNoise = nz.colour !== undefined;
  const glyphs = nz.count !== undefined ? new Array<string>(Number(nz.count)).fill(spec.glyphs[0] as string) : spec.glyphs;
  const content: Element[] = glyphs.map((g, i) => {
    const el: Element = { glyph: g };
    const kind = glyphKind(ix, g);
    const colour = colourNoise ? (nz.colour as string) : spec.unitColours ? (spec.unitColours[i] ?? null) : spec.colour;
    if (colour !== null && colour !== undefined) el.colour = colour;
    if (kind && kind.kind !== "pictogram" && fill !== "solid") el.fill = fill;
    el.size = size;
    if (turn) el.turn = turn;
    if (mirror) el.mirror = true;
    return el;
  });
  if (spec.split) return { arrangement: "split", elements: content.slice(0, 1), split: spec.split };
  if (spec.frame) {
    const f = spec.frame;
    const frame: Element = { glyph: nz.frame_shape ?? f.glyph };
    const fc = nz.frame_colour !== undefined ? nz.frame_colour : f.colour;
    if (fc !== null) frame.colour = fc;
    const ff = (nz.frame_fill as Fill | undefined) ?? f.fill;
    if (ff !== "solid") frame.fill = ff;
    frame.size = f.size;
    if (f.turn) frame.turn = f.turn;
    if (f.mirror) frame.mirror = true;
    return { arrangement: "nested", elements: [frame, ...content] };
  }
  return { arrangement: arrangementFor(plan, content.length, ks), elements: content };
}

/** Number of content units of every spec (after count noise), used to choose one arrangement style for the puzzle. */
export function unitCounts(specs: readonly Spec[]): number[] {
  return specs.map((s) => (s.noise.count !== undefined ? Number(s.noise.count) : s.glyphs.length));
}

export function buildScenes(plan: Plan, specs: readonly Spec[]): CScene[] | null {
  const ks = unitCounts(specs);
  const out: CScene[] = [];
  for (const s of specs) {
    const c = canonScene(plan.ix, specToScene(plan, s, ks));
    if (!c) return null;
    out.push(c);
  }
  return out;
}

/** Raw scenes of the specs (for scene legality checks before canonicalisation). */
export function rawScenes(plan: Plan, specs: readonly Spec[]): Scene[] {
  const ks = unitCounts(specs);
  return specs.map((s) => specToScene(plan, s, ks));
}

/** Palette colours that the specs show, ignoring the noise facets in `except`. */
export function usedColours(specs: readonly Spec[], except: readonly string[] = []): string[] {
  const out = new Set<string>();
  for (const s of specs) {
    if (s.colour !== null && !except.includes("colour")) out.add(s.colour);
    if (s.unitColours && !except.includes("colour")) for (const c of s.unitColours) if (c !== null) out.add(c);
    if (s.frame?.colour && !except.includes("frame_colour")) out.add(s.frame.colour);
    for (const [k, v] of Object.entries(s.noise)) if ((k === "colour" || k === "frame_colour") && !except.includes(k)) out.add(v);
  }
  return [...out];
}

export function cloneSpec(s: Spec): Spec {
  return { ...s, glyphs: s.glyphs.slice(), unitColours: s.unitColours ? s.unitColours.slice() : null, frame: s.frame ? { ...s.frame } : null, split: s.split ? { ...s.split } : null, noise: { ...s.noise } };
}

// ---- difficulty window ------------------------------------------------------------------------------------------------------

/** Cost range of a family's rules (before repricing): the cheapest and the dearest rule the realiser can plant. */
export const FAMILY_COST: Record<FamilyId, [number, number]> = {
  identity: [0.5, 0.5],
  single_attribute: [1, 2],
  count: [2, 2],
  category: [3, 3],
  finer_category: [4, 4],
  relation: [4, 4],
  number_property: [5, 5],
  within_option_match: [5, 7],
  symmetry_regions: [6, 7],
  turn_mirror: [6, 8],
  conditional: [8, 8],
};

/** Odd-to-shared distances a family can actually produce (rough): category needs an odd option from far away, finer one from close by. */
export const FAMILY_DISTANCE: Record<FamilyId, [number, number]> = {
  identity: [0, 1],
  single_attribute: [0.25, 1],
  count: [0.125, 0.875],
  category: [0.85, 1],
  finer_category: [0, 0.8],
  relation: [0, 1],
  number_property: [0, 1],
  within_option_match: [0.1, 1],
  symmetry_regions: [0.5, 0.5],
  turn_mirror: [0.25, 1],
  conditional: [0.5, 0.5],
};

const KNOWLEDGE_FAMILIES: readonly FamilyId[] = ["category", "finer_category", "relation"];

export interface Window {
  /** Element counts per option that can still reach the tier's band. */
  elements: number[];
  /** Per element count: the odd-to-shared distances that can reach the band. */
  distance: (elements: number) => [number, number];
}

/**
 * Which element counts and which odd-to-shared distances can still give a difficulty inside the tier's band, for a family with
 * the given cost, whatever the noise (within the tier's range) and the remaining parts turn out to be.
 */
export function planningWindow(tier: TierCfg, family: FamilyId, costRange: [number, number], n: number, minE: number, maxE: number): Window {
  const [bLo, bHi] = tier.band;
  const kMax = KNOWLEDGE_FAMILIES.includes(family) ? Math.max(0.1, 1 - Math.max(0.55, tier.min_familiarity)) : 0;
  const M = (n - 4) / 4;
  const dFor = (E: number): [number, number] | null => {
    const C = Math.min(1, (E - 1) / 8);
    let lo = 1;
    let hi = 0;
    for (let N = tier.noise[0]; N <= tier.noise[1]; N++) {
      for (const cost of costRange) {
        const base = 40 * Math.min(1, cost / 10) + 20 * Math.min(1, N / 5) + 10 * C + 5 * M;
        // D = base + 15 (1 - d) + 10 K, K in [0, kMax]
        const dLo = 1 - (bHi - base) / 15;
        const dHi = 1 - (bLo - base - 10 * kMax) / 15;
        const a = Math.max(0, dLo);
        const b = Math.min(1, dHi);
        if (a <= b) {
          lo = Math.min(lo, a);
          hi = Math.max(hi, b);
        }
      }
    }
    return lo <= hi ? [lo, hi] : null;
  };
  const [fLo, fHi] = FAMILY_DISTANCE[family];
  const clip = (r: [number, number] | null): [number, number] | null => {
    if (!r) return null;
    const lo = Math.max(r[0], fLo);
    const hi = Math.min(r[1], fHi);
    return lo <= hi + 1e-9 ? [lo, Math.max(lo, hi)] : null;
  };
  const elements: number[] = [];
  for (let E = minE; E <= maxE; E++) if (clip(dFor(E))) elements.push(E);
  return { elements, distance: (E) => clip(dFor(E)) ?? [0, 1] };
}

/** Candidates whose distance lies in the plan's window (with a little slack), or all of them when none does. */
export function preferInRange<T>(plan: Plan, items: readonly T[], distance: (t: T) => number): T[] {
  const [lo, hi] = plan.dRange;
  const inside = items.filter((t) => {
    const d = distance(t);
    return d >= lo - 0.03 && d <= hi + 0.03;
  });
  return inside.length > 0 ? inside : [...items];
}

/** Whether some noise count within the tier's range puts the difficulty inside the band (knowledge ignored). */
export function fitsBand(plan: Plan, cost: number, distance: number, elements: number): boolean {
  const [lo, hi] = plan.tier.band;
  for (let N = plan.tier.noise[0]; N <= plan.tier.noise[1]; N++) {
    const d = difficulty({ cost, noiseFacets: N, distance, elements, familiarity: null, options: plan.n });
    if (d >= lo && d <= hi) return true;
  }
  return false;
}

// ---- legibility ---------------------------------------------------------------------------------------------------------------

/** Whether units of a kind stay legible at a size in an option with `units` units (inside a frame or not). */
export function legibleAt(kind: GlyphKind | "word", units: number, framed: boolean, size: Size): boolean {
  if (kind === "word") return detailLegible(kind, wordExtent(units, size));
  return detailLegible(kind, elementExtent("row", units, size) * (framed ? 0.85 : 1));
}

/** Sizes at which `units` units of the kind stay legible. */
export function legibleSizes(kind: GlyphKind | "word", units: number, framed: boolean): Size[] {
  return SIZE_VALUES.filter((s) => legibleAt(kind, units, framed, s));
}
