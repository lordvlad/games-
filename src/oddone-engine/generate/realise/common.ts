/** Helpers shared by the realisers. */
import { mainConcept } from "../../distance";
import type { Index } from "../../index-dict";
import type { Rule } from "../../rules";
import type { FamilyId } from "../../types";
import { MAX_WORD_UNITS } from "../../types";
import { glyphsCompatible, newSpec, shapePool, spreadPick } from "../kit";
import type { Draft, FrameSpec, NoiseId, Plan, Spec } from "../types";

/** Content units per option when the plan asks for `plan.elements` elements. */
export function unitsPerOption(plan: Plan): number {
  return Math.max(1, plan.elements - (plan.framed ? 1 : 0));
}

/** Range of content units per option allowed by the tier (frame excluded). */
export function unitRange(plan: Plan, frame = plan.framed): [number, number] {
  const [lo, hi] = plan.tier.elements;
  const f = frame ? 1 : 0;
  return [Math.max(1, lo - f), Math.min(plan.hasW ? MAX_WORD_UNITS : 9 - f, hi - f)];
}

/** Grouping key that spreads picks over kinds of things: a pictogram's most specific concept, a shape's side count. */
export function groupOf(ix: Index, glyph: string): string {
  const p = ix.pIdx.get(glyph);
  if (p !== undefined) return String(mainConcept(ix, p));
  const s = ix.sIdx.get(glyph);
  return s === undefined ? glyph : `sides${ix.shapes[s].sides}`;
}

/**
 * Group of a glyph at a level of the concept tree: 0 = its most specific concept, 1 = the basic concept above it, 2 = the
 * top-level concept. Shapes group by side count at level 0 and all together above.
 */
export function groupAtLevel(ix: Index, glyph: string, level: 0 | 1 | 2): string {
  const p = ix.pIdx.get(glyph);
  if (p === undefined) return level === 0 ? groupOf(ix, glyph) : "shapes";
  const main = mainConcept(ix, p);
  if (level === 0 || main < 0) return String(main);
  const want = level === 1 ? 2 : 1;
  const up = (ix.ancestors[main] as number[]).filter((a) => (ix.depth[a] as number) === want);
  return String(up[0] ?? main);
}

export function compatibleSets(ix: Index, sets: readonly (readonly string[])[]): boolean {
  const all = [...new Set(sets.flat())];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (!glyphsCompatible(ix, all[i] as string, all[j] as string)) return false;
  return true;
}

/**
 * `n` sets of `k` distinct glyphs from `pool`, spread over kinds of things, all different from each other and without excluded
 * pairs. With k = 1 every option gets its own glyph. Null when the pool is too small.
 */
export function carrierSets(plan: Plan, n: number, k: number, pool: readonly string[], spread = true): string[][] | null {
  const ix = plan.ix;
  const rng = plan.rng;
  // weigh against recently used items: leave them out while enough fresh ones remain
  const fresh = pool.filter((g) => plan.history.weight("item", g) > 0.5);
  if (fresh.length >= Math.max(2 * n * k, 12)) pool = fresh;
  if (pool.length < Math.max(k, 1)) return null;
  // pricey rules: draw every option from one kind of thing, so that concept facets are constant and offer no rival
  if (plan.neutral && plan.unitKind === "pictogram") {
    for (const level of [0, 1, 2] as const) {
      const groups = new Map<string, string[]>();
      for (const g of pool) {
        const key = groupAtLevel(ix, g, level);
        const list = groups.get(key);
        if (list) list.push(g);
        else groups.set(key, [g]);
      }
      const big = [...groups.values()].filter((l) => l.length >= Math.max(n, k + 1));
      if (big.length > 0) {
        pool = rng.pick(big);
        spread = false;
        break;
      }
    }
  }
  for (let attempt = 0; attempt < 12; attempt++) {
    const sets: string[][] = [];
    if (k === 1) {
      const picks = spread ? spreadPick(rng, pool, n, (g) => groupOf(ix, g)) : rng.sample(pool, n);
      if (picks.length < n) return null;
      for (const p of picks) sets.push([p]);
    } else {
      const seen = new Set<string>();
      for (let i = 0; i < n; i++) {
        let set: string[] = [];
        for (let t = 0; t < 20; t++) {
          set = spread ? spreadPick(rng, pool, k, (g) => groupOf(ix, g)) : rng.sample(pool, k);
          if (!seen.has([...set].sort().join("|"))) break;
        }
        seen.add([...set].sort().join("|"));
        sets.push(set);
      }
    }
    if (compatibleSets(ix, sets) && (attempt >= 8 || naturalColoursSafe(plan, sets))) return rng.shuffle(sets);
  }
  return null;
}

function partitionSafe(keys: readonly string[]): boolean {
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  let singles = 0;
  for (const c of counts.values()) if (c === 1) singles++;
  return singles !== 1;
}

/**
 * Pictograms drawn in their own artwork show their natural colours; the options must not form an unsafe split by colour
 * (a colour that appears in exactly one option would single it out).
 */
function naturalColoursSafe(plan: Plan, sets: readonly (readonly string[])[]): boolean {
  if (plan.unitKind !== "pictogram") return true;
  const ix = plan.ix;
  const per = sets.map((s) => s.map((g) => ix.pictos[ix.pIdx.get(g) as number]?.natural_colours.join("+") ?? ""));
  if (!partitionSafe(per.map((c) => [...new Set(c)].sort().join("&")))) return false;
  const colours = new Set(per.flat().filter((c) => c !== ""));
  for (const colour of colours) if (!partitionSafe(per.map((c) => String(c.filter((x) => x === colour).length)))) return false;
  return true;
}

export function frameBase(plan: Plan): FrameSpec {
  const pool = shapePool(plan, { symmetric: true });
  const idx = pool.length ? plan.rng.pick(pool) : 0;
  return { glyph: plan.ix.sIds[idx] as string, colour: plan.hasC ? plan.baseColour : null, fill: "outline", size: "large", turn: 0, mirror: false };
}

/** Specs for glyph sets, with the plan's frame when the mode asks for one. */
export function specsFor(plan: Plan, sets: readonly (readonly string[])[], frame: FrameSpec | null = plan.framed ? frameBase(plan) : null): Spec[] {
  return sets.map((g) => {
    const s = newSpec(plan, g.slice());
    if (frame) s.frame = { ...frame };
    return s;
  });
}

export function makeDraft(family: FamilyId, rule: Rule, specs: Spec[], locked: Set<NoiseId> | "all", redraw: Draft["redraw"]): Draft {
  return { family, rule, specs, locked, redraw };
}

/** Options other than the odd one, in index order. */
export function others(plan: Plan): number[] {
  return Array.from({ length: plan.n }, (_, i) => i).filter((i) => i !== plan.odd);
}

/** Weighted random choice among candidates, down-weighting what the history shows as recently used. */
export function pickByHistory<T>(plan: Plan, items: readonly T[], kind: string, keyOf: (t: T) => string, base: (t: T) => number = () => 1): T | null {
  if (items.length === 0) return null;
  return plan.rng.pickWeighted(items, (t) => base(t) * plan.history.weight(kind, keyOf(t)));
}

/**
 * Re-draws the carrier glyphs of one option (or of all): fresh glyphs that no other option uses where the pool allows.
 * Used by the repair loop when a rival comes from the glyphs themselves (a concept shared by n - 1 of them, say).
 */
export function redrawGlyphs(plan: Plan, specs: Spec[], pool: readonly string[], k: number, index: number | null): boolean {
  if (index === null) {
    const sets = carrierSets(plan, specs.length, k, pool, true);
    if (!sets) return false;
    sets.forEach((g, i) => ((specs[i] as Spec).glyphs = g));
    return true;
  }
  const taken = new Set(specs.flatMap((s) => s.glyphs));
  const free = pool.filter((g) => !taken.has(g));
  const from = free.length >= k ? free : pool;
  if (from.length < k) return false;
  (specs[index] as Spec).glyphs = spreadPick(plan.rng, from, k, (g) => groupOf(plan.ix, g));
  return true;
}
