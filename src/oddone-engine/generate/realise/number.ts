/** Number property: even or odd side total / number of units, or an equal side total. */
import { colourClique, shapePool, unitPool } from "../kit";
import type { Draft, NoiseId, Plan, Realiser, Spec } from "../types";
import { carrierSets, frameBase, makeDraft, specsFor, unitRange, unitsPerOption } from "./common";

type Kind = "sides_parity" | "sides" | "count_parity";

function sidesOf(plan: Plan, glyph: string): number {
  return plan.ix.shapes[plan.ix.sIdx.get(glyph) as number]?.sides ?? 0;
}

/** Samples a multiset of `k` shapes (with replacement) whose side total satisfies `ok`, not yet in `seen`. */
function sampleShapes(plan: Plan, pool: readonly string[], k: number, ok: (total: number) => boolean, seen: Set<string>): string[] | null {
  for (let t = 0; t < 80; t++) {
    const units = Array.from({ length: k }, () => plan.rng.pick(pool));
    const total = units.reduce((a, g) => a + sidesOf(plan, g), 0);
    const key = [...units].sort().join("|");
    if (ok(total) && !seen.has(key)) {
      seen.add(key);
      return units;
    }
  }
  return null;
}

export const numberRealiser: Realiser = {
  family: "number_property",
  supports: () => true,
  pick(plan: Plan): Draft | null {
    const rng = plan.rng;
    const kinds: Kind[] = ["count_parity"];
    const shapeUnits = plan.unitKind === "shape" && !plan.framed;
    if (shapeUnits || plan.framed) kinds.push("sides_parity");
    if (shapeUnits && unitsPerOption(plan) >= 2) kinds.push("sides");
    const kind = rng.pickWeighted(kinds, (x) => plan.history.weight("number", x));
    plan.history.note("number", kind);
    if (kind === "count_parity") return countParity(plan);
    return plan.framed ? framedSides(plan) : unitSides(plan, kind === "sides");
  },
};

function unitSides(plan: Plan, equal: boolean): Draft | null {
  const rng = plan.rng;
  const k = unitsPerOption(plan);
  const pool = shapePool(plan).map((i) => plan.ix.sIds[i] as string);
  const seen = new Set<string>();
  const sets: string[][] = [];
  let majorityOk: (t: number) => boolean;
  let oddOk: (t: number) => boolean;
  let value: string;
  let facet: string;
  if (equal) {
    const first = Array.from({ length: k }, () => rng.pick(pool));
    const total = first.reduce((a, g) => a + sidesOf(plan, g), 0);
    majorityOk = (t) => t === total;
    oddOk = (t) => t !== total && Math.abs(t - total) <= 3;
    value = String(total);
    facet = "num:sides";
  } else {
    const parity = rng.int(2);
    majorityOk = (t) => t % 2 === parity;
    oddOk = (t) => t % 2 !== parity;
    value = parity === 0 ? "even" : "odd";
    facet = "num:sides:parity";
  }
  for (let i = 0; i < plan.n; i++) {
    const s = sampleShapes(plan, pool, k, i === plan.odd ? oddOk : majorityOk, seen);
    if (!s) return null;
    sets.push(s);
  }
  const specs = specsFor(plan, sets);
  const rule = { family: "number_property" as const, facet, value };
  const redraw = (index: number | null): boolean => {
    const targets = index === null ? specs.map((_, i) => i) : [index];
    for (const i of targets) {
      const s = sampleShapes(plan, pool, k, i === plan.odd ? oddOk : majorityOk, seen);
      if (!s) return false;
      (specs[i] as Spec).glyphs = s;
    }
    return true;
  };
  return makeDraft("number_property", rule, specs, new Set<NoiseId>(["count"]), redraw);
}

function framedSides(plan: Plan): Draft | null {
  const rng = plan.rng;
  const k = unitsPerOption(plan);
  const sets = carrierSets(plan, plan.n, k, unitPool(plan), true);
  if (!sets) return null;
  const parity = rng.int(2);
  const frames = plan.ix.sIds.filter((s) => sidesOf(plan, s) % 2 === parity);
  const oddFrames = plan.ix.sIds.filter((s) => sidesOf(plan, s) % 2 !== parity);
  if (frames.length === 0 || oddFrames.length === 0) return null;
  const base = frameBase(plan);
  const specs = specsFor(plan, sets, base);
  specs.forEach((s, i) => {
    (s.frame as NonNullable<Spec["frame"]>).glyph = i === plan.odd ? rng.pick(oddFrames) : rng.pick(frames);
  });
  const rule = { family: "number_property" as const, facet: "num:sides:parity", value: parity === 0 ? "even" : "odd" };
  return makeDraft("number_property", rule, specs, new Set<NoiseId>(["frame_shape"]), () => false);
}

function countParity(plan: Plan): Draft | null {
  const rng = plan.rng;
  const [lo, hi] = unitRange(plan);
  const parity = rng.int(2);
  const major = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((c) => c % 2 === parity);
  const minor = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((c) => c % 2 !== parity);
  if (major.length === 0 || minor.length === 0) return null;
  const pool = plan.unitKind === "pictogram" ? unitPool(plan).filter((g) => plan.ix.pictos[plan.ix.pIdx.get(g) as number]?.repeatable !== false) : unitPool(plan);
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
  const counts = glyphs.map((_, i) => (i === plan.odd ? rng.pick(minor) : rng.pick(major)));
  const specs = specsFor(plan, glyphs.map((g, i) => Array(counts[i]).fill(g)));
  if (colours) specs.forEach((s, i) => (s.colour = colours![i] as string));
  const rule = { family: "number_property" as const, facet: "num:count:parity", value: parity === 0 ? "even" : "odd" };
  return makeDraft("number_property", rule, specs, new Set<NoiseId>(["count"]), () => false);
}
