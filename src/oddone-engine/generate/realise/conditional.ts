/**
 * Conditional: among the options that have value a of facet A, all but one have value b of facet B; the odd one has A = a and
 * B != b. Needs at least 6 options: the condition holds for 3 or more, and both facets keep safe splits on their own.
 */
import { colourClique, usedColours } from "../kit";
import { availableNoise, noiseValues } from "../noise";
import type { Draft, NoiseId, Plan, Realiser, Spec } from "../types";
import { carrierSets, makeDraft, redrawGlyphs, specsFor, unitsPerOption } from "./common";
import { unitPool } from "../kit";
import { condRuleOf } from "../../families/conditional";
import { TURNS } from "../../families/attribute";

/** Noise id -> verifier facet and the facet value of a noise value. */
const DIMS: Partial<Record<NoiseId, { facet: string; key: (v: string) => string }>> = {
  colour: { facet: "attr:colour", key: (v) => v },
  size: { facet: "attr:size", key: (v) => v },
  fill: { facet: "attr:fill", key: (v) => v },
  turn: { facet: "attr:turn", key: (v) => v },
  mirror: { facet: "hand:mirror", key: (v) => (v === "1" ? "mirrored" : "plain") },
};

export const conditionalRealiser: Realiser = {
  family: "conditional",
  supports: (mode) => !mode.includes("W"),
  pick(plan: Plan): Draft | null {
    if (plan.n < 6) return null;
    const rng = plan.rng;
    const k = unitsPerOption(plan);
    // carriers first, so that availability of turn / mirror can be judged on the real glyphs
    let pool = unitPool(plan);
    const ix = plan.ix;
    const order1 = pool.filter((g) => {
      const p = ix.pIdx.get(g);
      if (p !== undefined) return ix.pictos[p].rotation_order === 1;
      const s = ix.sIdx.get(g);
      return s !== undefined && ix.shapes[s].rotation_order === 1;
    });
    const chiral = order1.filter((g) => {
      const p = ix.pIdx.get(g);
      if (p !== undefined) return ix.pictos[p].mirror_axes === 0;
      const s = ix.sIdx.get(g);
      return s !== undefined && ix.shapes[s].mirror_axes === 0;
    });
    let sets: string[][];
    if (plan.unitKind === "swatch") sets = Array.from({ length: plan.n }, () => ["swatch"]);
    else {
      const wantTurn = rng.bool(0.3) && order1.length >= plan.n;
      if (wantTurn) pool = chiral.length >= plan.n && rng.bool(0.5) ? chiral : order1;
      const picked = carrierSets(plan, plan.n, k, pool, true);
      if (!picked) return null;
      sets = picked;
    }
    const specs = specsFor(plan, sets);
    let swatchColours: string[] | null = null;
    if (plan.unitKind === "swatch") {
      swatchColours = plan.colourFree || !plan.hasC ? null : colourClique(plan, plan.n);
      if (swatchColours) specs.forEach((s, i) => (s.colour = swatchColours![i] as string));
    }
    const ids = availableNoise(plan, specs, swatchColours ? new Set<NoiseId>(["colour"]) : new Set())
      .filter((id) => DIMS[id])
      .filter((id) => noiseValues(plan, specs, id).length >= 2);
    if (ids.length < 2) return null;
    const [aId, bId] = rng.sample(ids, 2) as [NoiseId, NoiseId];
    const pickPair = (id: NoiseId): [string, string] | null => {
      if (id === "colour") {
        const c = colourClique(plan, 2, [], usedColours(specs, ["colour"]));
        return c ? [c[0] as string, c[1] as string] : null;
      }
      const v = noiseValues(plan, specs, id);
      if (id === "turn") {
        const t = rng.sample(TURNS.slice(1).map(String), 2);
        return [t[0] as string, t[1] as string];
      }
      const t = rng.sample(v, 2);
      return [t[0] as string, t[1] as string];
    };
    const a = pickPair(aId);
    const b = pickPair(bId);
    if (!a || !b) return null;

    const m = rng.range(3, plan.n - 2);
    const idx = rng.shuffle(Array.from({ length: plan.n }, (_, i) => i).filter((i) => i !== plan.odd));
    const cond = new Set<number>([plan.odd, ...idx.slice(0, m - 1)]);
    const nonCond = idx.slice(m - 1);
    const x = rng.int(nonCond.length); // non-condition options that have b (the rest have the other value)
    const withB = new Set<number>(nonCond.slice(0, x));
    specs.forEach((s: Spec, i) => {
      const hasA = cond.has(i);
      s.noise[aId] = hasA ? a[0] : a[1];
      const hasB = hasA ? i !== plan.odd : withB.has(i);
      s.noise[bId] = hasB ? b[0] : b[1];
    });
    const dim = (id: NoiseId) => DIMS[id] as { facet: string; key: (v: string) => string };
    const rule = condRuleOf(dim(aId).facet, dim(aId).key(a[0]), dim(bId).facet, dim(bId).key(b[0]));
    const free = sets && plan.unitKind !== "swatch";
    return makeDraft("conditional", rule, specs, new Set<NoiseId>([aId, bId, "count"]), (index) => free && redrawGlyphs(plan, specs, pool, k, index));
  },
};
