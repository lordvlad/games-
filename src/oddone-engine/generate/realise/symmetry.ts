/** Symmetry and regions: mirror axis, turn symmetry, shaded region touching the base, shape of the shaded region. */
import { shapeCuts } from "../../families/symmetry";
import type { Index } from "../../index-dict";
import { regionShapeName, splitRegions } from "../../outline";
import { cloneSpec, newSpec, shapePool, spreadPick, unitPool } from "../kit";
import type { Draft, NoiseId, Plan, Realiser, Spec } from "../types";
import { carrierSets, groupAtLevel, groupOf, makeDraft, specsFor, unitsPerOption } from "./common";

interface Triple {
  shape: string;
  cut: string;
  shaded: number;
  touches: boolean;
  name: string;
}

const tripleCache = new WeakMap<Index, Triple[]>();

function triples(plan: Plan): Triple[] {
  const ix = plan.ix;
  const hit = tripleCache.get(ix);
  if (hit) return hit;
  const out: Triple[] = [];
  ix.shapes.forEach((def, si) => {
    for (const cut of shapeCuts(ix, si)) {
      const regions = splitRegions(def.outline, cut);
      regions?.forEach((r, shaded) => out.push({ shape: ix.sIds[si] as string, cut, shaded, touches: r.touchesBase, name: regionShapeName(r.corners) }));
    }
  });
  tripleCache.set(ix, out);
  return out;
}

type Kind = "axis" | "rotation" | "contact" | "region";

function kinds(plan: Plan): Kind[] {
  const out: Kind[] = [];
  if (plan.unitKind !== "swatch") out.push("axis");
  if (plan.unitKind === "shape" && !plan.framed) out.push("rotation");
  if (plan.hasS && !plan.hasP && triples(plan).length > 0) out.push("contact", "region");
  return out;
}

export const symmetryRealiser: Realiser = {
  family: "symmetry_regions",
  supports: (mode, ix) => mode !== "C" && !mode.includes("W") && (!mode.includes("S") || ix.shapes.length > 0),
  pick(plan: Plan): Draft | null {
    const ks = kinds(plan);
    if (ks.length === 0) return null;
    const kind = plan.rng.pickWeighted(ks, (k) => plan.history.weight("symmetry", k));
    plan.history.note("symmetry", kind);
    if (kind === "contact" || kind === "region") return regions(plan, kind);
    return axisOrRotation(plan, kind);
  },
};

function axisOrRotation(plan: Plan, kind: "axis" | "rotation"): Draft | null {
  const ix = plan.ix;
  const rng = plan.rng;
  const k = unitsPerOption(plan);
  let major: string[];
  let minor: string[];
  if (kind === "axis") {
    major = unitPool(plan, { symmetric: true });
    minor = unitPool(plan, { chiral: true });
  } else {
    const shapes = shapePool(plan).map((i) => ix.sIds[i] as string);
    major = shapes.filter((s) => ix.shapes[ix.sIdx.get(s) as number]!.rotation_order !== 1);
    minor = shapes.filter((s) => ix.shapes[ix.sIdx.get(s) as number]!.rotation_order === 1);
  }
  if (minor.length < k || major.length < k) return null;
  // an odd option of the same kind as the others (same concept group) leaves no cheap knowledge argument against it
  let majorPick = major;
  let minorPick = minor;
  if (plan.unitKind === "pictogram") {
    for (const level of [0, 1, 2] as const) {
      const keys = [...new Set(minor.map((g) => groupAtLevel(ix, g, level)))].filter((key) => major.filter((g) => groupAtLevel(ix, g, level) === key).length >= Math.max(plan.n - 1, k + 1));
      if (keys.length > 0) {
        const key = rng.pick(keys);
        majorPick = major.filter((g) => groupAtLevel(ix, g, level) === key);
        minorPick = minor.filter((g) => groupAtLevel(ix, g, level) === key);
        break;
      }
    }
  }
  const sets = carrierSets(plan, plan.n - 1, k, majorPick, true);
  const oddSets = carrierSets(plan, 1, k, minorPick, true);
  if (!sets || !oddSets) return null;
  const all: string[][] = [];
  let s = 0;
  for (let i = 0; i < plan.n; i++) all.push(i === plan.odd ? (oddSets[0] as string[]) : (sets[s++] as string[]));
  const specs = specsFor(plan, all);
  const rule = { family: "symmetry_regions" as const, facet: kind === "axis" ? "sym:axis" : "sym:rotation", value: "1" };
  const redraw = (index: number | null): boolean => {
    const targets = index === null ? specs.map((_, i) => i) : [index];
    for (const i of targets) {
      const from = i === plan.odd ? minor : major;
      const taken = new Set(specs.flatMap((sp, j) => (j === i ? [] : sp.glyphs)));
      const free = from.filter((g) => !taken.has(g));
      const src = free.length >= k ? free : from;
      (specs[i] as Spec).glyphs = spreadPick(rng, src, k, (g) => groupOf(ix, g));
    }
    return true;
  };
  return makeDraft("symmetry_regions", rule, specs, new Set<NoiseId>(), redraw);
}

function regions(plan: Plan, kind: "contact" | "region"): Draft | null {
  const rng = plan.rng;
  const all = triples(plan);
  let major: Triple[];
  let minor: Triple[];
  let value = "1";
  let facet: string;
  if (kind === "contact") {
    major = all.filter((t) => t.touches);
    minor = all.filter((t) => !t.touches);
    facet = "contact:edge";
  } else {
    const names = [...new Set(all.map((t) => t.name))].filter((nm) => all.filter((t) => t.name === nm).length >= plan.n - 1);
    if (names.length === 0) return null;
    value = rng.pick(names);
    major = all.filter((t) => t.name === value);
    minor = all.filter((t) => t.name !== value);
    facet = "region:shape";
  }
  if (major.length < plan.n - 1 || minor.length === 0) return null;
  const picks = rng.sample(major, plan.n - 1);
  const oddT = rng.pick(minor);
  const specs: Spec[] = [];
  let p = 0;
  for (let i = 0; i < plan.n; i++) {
    const t = i === plan.odd ? oddT : (picks[p++] as Triple);
    const s = newSpec(plan, [t.shape]);
    s.split = { cut: t.cut, shaded: t.shaded };
    specs.push(s);
  }
  const rule = { family: "symmetry_regions" as const, facet, value };
  const redraw = (index: number | null): boolean => {
    const idxs = index === null ? specs.map((_, i) => i) : [index];
    for (const i of idxs) {
      const t = i === plan.odd ? rng.pick(minor) : rng.pick(major);
      const s = cloneSpec(specs[i] as Spec);
      s.glyphs = [t.shape];
      s.split = { cut: t.cut, shaded: t.shaded };
      specs[i] = s;
    }
    return true;
  };
  return makeDraft("symmetry_regions", rule, specs, new Set<NoiseId>(), redraw);
}
