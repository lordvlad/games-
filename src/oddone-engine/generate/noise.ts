/**
 * Noise facets: attributes that vary between options without leading to an answer. Each is spread over the options with a safe
 * split (see `safeSplits`): groups of equal value such that no group of one stands alone.
 */
import { rotOrder } from "../index-dict";
import { TURNS } from "../families/attribute";
import { glyphKind } from "../scene";
import type { Rng } from "../prng";
import { colourClique, FILL_VALUES, isChiralGlyph, legibleSizes, randomSafeAssignment, usedColours } from "./kit";
import type { NoiseId, Plan, Spec } from "./types";

/** Verifier facets a noise facet shows up as: a rejection on one of them is repaired by re-drawing the noise facet. */
export const NOISE_FACETS: Record<NoiseId, string[]> = {
  colour: ["attr:colour"],
  size: ["attr:size"],
  fill: ["attr:fill"],
  turn: ["attr:turn"],
  mirror: ["hand:mirror"],
  frame_shape: ["frame:shape"],
  frame_colour: ["frame:colour"],
  frame_fill: ["frame:fill"],
  count: ["count"],
};

function unitGlyphs(specs: readonly Spec[]): string[] {
  return specs.flatMap((s) => s.glyphs);
}

/** Values a noise facet can take for these options; empty when the facet is unavailable. */
export function noiseValues(plan: Plan, specs: readonly Spec[], id: NoiseId): string[] {
  const ix = plan.ix;
  const units = unitGlyphs(specs);
  const kinds = units.map((g) => glyphKind(ix, g)?.kind);
  const framed = specs.every((s) => s.frame !== null);
  const split = specs.some((s) => s.split !== null);
  if (split) return id === "size" ? ["small", "medium", "large"] : [];
  // words are set in one size and never turned, mirrored, filled or repeated for the sake of variety: the colour of WC is their only noise
  if (plan.hasW && id !== "colour") return [];
  switch (id) {
    case "colour": {
      if (!plan.hasC || plan.colourFree) return [];
      if (kinds.some((k) => k === "pictogram") && !units.every((g) => ix.pictos[ix.pIdx.get(g) as number]?.recolourable)) return [];
      return [...ix.cIds];
    }
    case "size": {
      // sizes at which the largest option's units stay legible
      const kind = plan.unitKind;
      const units = Math.max(...specs.map((s) => (s.noise.count !== undefined ? Number(s.noise.count) : s.glyphs.length)));
      const legal = legibleSizes(kind, units, framed);
      return framed ? legal.filter((x) => x !== "large") : legal;
    }
    case "fill":
      return kinds.every((k) => k === "shape" || k === "swatch") ? [...FILL_VALUES] : [];
    case "turn": {
      if (!units.every((g) => glyphKind(ix, g)?.kind !== "swatch" && rotOrderOf(plan, g) !== 0)) return [];
      return TURNS.map(String);
    }
    case "mirror":
      return units.every((g) => glyphKind(ix, g)?.kind !== "swatch" && isChiralGlyph(ix, g)) ? ["0", "1"] : [];
    case "frame_shape":
      return framed ? [...ix.sIds] : [];
    case "frame_colour":
      return framed && plan.hasC && !plan.colourFree ? [...ix.cIds] : [];
    case "frame_fill":
      return framed ? [...FILL_VALUES] : [];
    case "count": {
      // units that are copies of one glyph can be shown more or fewer times, within a step of the planned size
      if (specs.some((s) => new Set(s.glyphs).size !== 1 || s.frame || s.unitColours)) return [];
      const g = specs.map((s) => s.glyphs[0] as string);
      if (g.some((x) => glyphKind(ix, x)?.kind === "pictogram" && ix.pictos[ix.pIdx.get(x) as number]?.repeatable === false)) return [];
      const [lo, hi] = plan.tier.elements;
      const base = specs[0]?.glyphs.length ?? 1;
      const out: string[] = [];
      for (let k = Math.max(1, lo, base - 1); k <= Math.min(9, hi, base + 1); k++) out.push(String(k));
      return out;
    }
  }
}

function rotOrderOf(plan: Plan, glyph: string): number {
  const ix = plan.ix;
  const p = ix.pIdx.get(glyph);
  if (p !== undefined) return rotOrder(ix.pictos[p].rotation_order);
  const s = ix.sIdx.get(glyph);
  return s === undefined ? 4 : rotOrder(ix.shapes[s].rotation_order);
}

/** Noise facets available for the options and not used by the rule. */
export function availableNoise(plan: Plan, specs: readonly Spec[], locked: ReadonlySet<NoiseId> | "all"): NoiseId[] {
  if (locked === "all") return [];
  const out: NoiseId[] = [];
  for (const id of Object.keys(NOISE_FACETS) as NoiseId[]) {
    if (locked.has(id)) continue;
    if (noiseValues(plan, specs, id).length >= 2) out.push(id);
  }
  return out;
}

function setNoise(spec: Spec, id: NoiseId, value: string | undefined): void {
  if (value === undefined) delete spec.noise[id];
  else spec.noise[id] = value;
}

/** Spreads one noise facet over the options with a random safe split; returns false when no assignment was possible. */
export function applyNoise(plan: Plan, specs: Spec[], id: NoiseId, rng: Rng = plan.rng): boolean {
  const values = noiseValues(plan, specs, id);
  if (values.length < 2) return false;
  const maxGroups = Math.min(values.length, plan.n, 4);
  const groups = randomSafeAssignment(rng, plan.n, maxGroups);
  if (!groups) return false;
  const groupCount = Math.max(...groups) + 1;
  let chosen: string[] | null;
  if (id === "colour" || id === "frame_colour") {
    const others = usedColours(specs, [id]);
    chosen = colourClique(plan, groupCount, [], others);
  } else chosen = rng.sample(values, groupCount);
  if (!chosen || chosen.length < groupCount) return false;
  specs.forEach((s, i) => setNoise(s, id, chosen[groups[i] as number]));
  return true;
}

export function clearNoise(specs: Spec[], id: NoiseId): void {
  for (const s of specs) setNoise(s, id, undefined);
}
