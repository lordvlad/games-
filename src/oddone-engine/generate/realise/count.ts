/** Count: n - 1 options show the same number of units (or of units of one colour), one shows another number. */
import { priced } from "../../tiers";
import { colourClique, fitsBand, spreadPick, unitPool } from "../kit";
import type { Draft, NoiseId, Plan, Realiser, Spec } from "../types";
import { carrierSets, groupOf, makeDraft, specsFor, unitRange, unitsPerOption } from "./common";

export const countRealiser: Realiser = {
  family: "count",
  supports: () => true,
  pick(plan: Plan): Draft | null {
    const rng = plan.rng;
    const byColour = plan.hasC && !plan.colourFree && unitsPerOption(plan) >= 2 && rng.bool(0.4);
    return byColour ? pickByColour(plan) : pickTotal(plan);
  },
};

function pickTotal(plan: Plan): Draft | null {
  const rng = plan.rng;
  const [lo, hi] = unitRange(plan);
  if (hi <= lo) return null;
  const pairs: [number, number][] = [];
  for (let a = lo; a <= hi; a++) for (let b = lo; b <= hi; b++) if (a !== b) pairs.push([a, b]);
  const f = plan.framed ? 1 : 0;
  const cost = priced(plan.ix.dict, "count", 2);
  const fitting = pairs.filter(([a, b]) => fitsBand(plan, cost, Math.abs(a - b) / 8, (a * (plan.n - 1) + b) / plan.n + f));
  const [m, o] = rng.pick(fitting.length > 0 ? fitting : pairs);
  const pool = plan.unitKind === "pictogram" ? unitPool(plan, {}).filter((g) => plan.ix.pictos[plan.ix.pIdx.get(g) as number]?.repeatable !== false) : unitPool(plan);
  const counts = Array.from({ length: plan.n }, (_, i) => (i === plan.odd ? o : m));
  let glyphs: string[];
  let colours: string[] | null = null;
  if (plan.unitKind === "swatch") {
    glyphs = Array(plan.n).fill("swatch");
    colours = colourClique(plan, plan.n);
    if (!colours) return null;
  } else {
    const sets = carrierSets(plan, plan.n, 1, pool, true);
    if (!sets) return null;
    glyphs = sets.map((s) => s[0] as string);
  }
  const specs = specsFor(plan, glyphs.map((g, i) => Array(counts[i]).fill(g)));
  if (colours) specs.forEach((s, i) => (s.colour = colours![i] as string));
  const rule = { family: "count" as const, facet: "count", value: String(m) };
  const redraw = (index: number | null): boolean => {
    if (plan.unitKind === "swatch") return false;
    const idxs = index === null ? specs.map((_, i) => i) : [index];
    const taken = new Set(specs.map((s) => s.glyphs[0] as string));
    for (const i of idxs) {
      const free = pool.filter((g) => !taken.has(g));
      const g = (free.length ? spreadPick(rng, free, 1, (x) => groupOf(plan.ix, x)) : [rng.pick(pool)])[0] as string;
      taken.add(g);
      (specs[i] as Spec).glyphs = Array((specs[i] as Spec).glyphs.length).fill(g);
    }
    return true;
  };
  return makeDraft("count", rule, specs, new Set<NoiseId>(["count"]), redraw);
}

function pickByColour(plan: Plan): Draft | null {
  const rng = plan.rng;
  const K = unitsPerOption(plan);
  const clique = colourClique(plan, Math.min(5, Math.max(3, plan.n)));
  if (!clique || clique.length < 3) return null;
  const x = clique[0] as string;
  const rest = clique.slice(1);
  const m = rng.range(1, K);
  let o = rng.range(0, K);
  while (o === m) o = rng.range(0, K);
  let sets: string[][];
  if (plan.unitKind === "swatch") sets = Array.from({ length: plan.n }, () => Array(K).fill("swatch"));
  else {
    const picked = carrierSets(plan, plan.n, K, unitPool(plan), true);
    if (!picked) return null;
    sets = picked;
  }
  const specs = specsFor(plan, sets);
  specs.forEach((s, i) => {
    const countX = i === plan.odd ? o : m;
    const cols: string[] = [];
    for (let u = 0; u < K; u++) cols.push(u < countX ? x : (rng.pick(rest) as string));
    s.unitColours = rng.shuffle(cols);
  });
  const rule = { family: "count" as const, facet: `count:${x}`, value: String(m) };
  const pool = unitPool(plan);
  const redraw = (index: number | null): boolean => {
    if (plan.unitKind === "swatch") {
      // new colours for the distractor units
      const idxs = index === null ? specs.map((_, i) => i) : [index];
      for (const i of idxs) {
        const s = specs[i] as Spec;
        const countX = (s.unitColours as (string | null)[]).filter((c) => c === x).length;
        const cols: string[] = [];
        for (let u = 0; u < K; u++) cols.push(u < countX ? x : (rng.pick(rest) as string));
        s.unitColours = rng.shuffle(cols);
      }
      return true;
    }
    const sets2 = carrierSets(plan, plan.n, K, pool, true);
    if (!sets2) return false;
    const idxs = index === null ? specs.map((_, i) => i) : [index];
    for (const i of idxs) (specs[i] as Spec).glyphs = sets2[i] as string[];
    return true;
  };
  return makeDraft("count", rule, specs, new Set<NoiseId>(["colour", "frame_colour", "count"]), redraw);
}
