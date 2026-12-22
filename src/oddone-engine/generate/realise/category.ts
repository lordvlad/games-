/**
 * Category and finer category: n - 1 options show members of a concept, the odd one something outside it. For a category rule
 * the odd option is outside the concept's parent ("furniture" against food); for a finer category rule it is inside the parent
 * ("birds" against another animal).
 */
import { KEY_OUT, type Index } from "../../index-dict";
import { catFacetId, valueConcept } from "../../families/category";
import { conceptDistance, mainConcept } from "../../distance";
import { pictoPool, preferInRange, spreadPick } from "../kit";
import type { FamilyId } from "../../types";
import type { Draft, Plan, Realiser, Spec } from "../types";
import { carrierSets, compatibleSets, groupOf, makeDraft, pickByHistory, specsFor, unitsPerOption } from "./common";

export interface Candidate {
  p: number;
  value: string;
  members: string[];
  /** Glyphs of options that lack the concept, by kind. */
  odds: string[];
}

const cache = new WeakMap<Index, Map<string, Map<number, Map<string, string[]>>>>();

/** Pictograms of the tier's pool grouped by their key under each concept facet. */
function groupsOf(plan: Plan): Map<number, Map<string, string[]>> {
  const ix = plan.ix;
  const key = `${plan.tier.id}|${plan.hasC && !plan.colourFree ? "r" : ""}${plan.hasW ? `|w${plan.pos}` : ""}`;
  let m = cache.get(ix);
  if (!m) {
    m = new Map();
    cache.set(ix, m);
  }
  const hit = m.get(key);
  if (hit) return hit;
  const pool = pictoPool(plan, { recolourable: plan.hasC && !plan.colourFree });
  const P = ix.pIds.length;
  const out = new Map<number, Map<string, string[]>>();
  for (let k = -1; k < ix.kIds.length; k++) {
    if (k >= 0 && (ix.children[k] as number[]).length === 0) continue;
    const groups = new Map<string, string[]>();
    for (const pi of pool) {
      const key2 = ix.catKeys[(k + 1) * P + pi];
      if (key2 === null || key2 === undefined || key2.includes("+")) continue;
      const list = groups.get(key2);
      if (list) list.push(ix.pIds[pi] as string);
      else groups.set(key2, [ix.pIds[pi] as string]);
    }
    out.set(k, groups);
  }
  m.set(key, out);
  return out;
}

export function categoryCandidates(plan: Plan, finer: boolean): Candidate[] {
  const out: Candidate[] = [];
  const need = Math.max(plan.n - 1, 1);
  for (const [p, groups] of groupsOf(plan)) {
    for (const [value, members] of groups) {
      if (value === KEY_OUT || members.length < need) continue;
      let odds: string[];
      if (finer) odds = [...groups].filter(([k]) => k !== value && k !== KEY_OUT).flatMap(([, g]) => g);
      else odds = groups.get(KEY_OUT) ?? [];
      if (odds.length === 0) continue;
      if (p < 0 && !finer && plan.ix.roots.length < 2) continue;
      out.push({ p, value, members, odds });
    }
  }
  return out;
}

function makeRealiser(finer: boolean): Realiser {
  const family: FamilyId = finer ? "finer_category" : "category";
  return {
    family,
    supports: (mode) => mode.includes("P") || mode.includes("W"),
    pick(plan: Plan): Draft | null {
      const ix = plan.ix;
      const rng = plan.rng;
      const k = unitsPerOption(plan);
      const cands = categoryCandidates(plan, finer).filter((c) => c.members.length >= k);
      const cand = pickByHistory(plan, cands, "concept", (c) => `${c.p}:${c.value}`);
      if (!cand) return null;
      const sets = carrierSets(plan, plan.n - 1, k, cand.members, true);
      const oddPool = cand.odds.length >= k ? cand.odds : null;
      if (!sets || !oddPool) return null;
      const concept = valueConcept(ix, catFacetId(ix, cand.p), cand.value);
      const dist = (g: string): number => (concept === null ? 0.5 : conceptDistance(ix, concept, mainConcept(ix, ix.pIdx.get(g) as number)));
      const near = preferInRange(plan, oddPool, dist);
      const oddSet = spreadPick(rng, near.length >= k ? near : oddPool, k, (g) => groupOf(ix, g));
      if (!compatibleSets(ix, [...sets, oddSet])) return null;
      const all: string[][] = [];
      let s = 0;
      for (let i = 0; i < plan.n; i++) all.push(i === plan.odd ? oddSet : (sets[s++] as string[]));
      const specs = specsFor(plan, all);
      plan.history.note("concept", `${cand.p}:${cand.value}`);
      const rule = { family: "category" as const, facet: catFacetId(ix, cand.p), value: cand.value };
      const redraw = (index: number | null): boolean => {
        const targets = index === null ? specs.map((_, i) => i) : [index];
        for (const i of targets) {
          const from = i === plan.odd ? preferInRange(plan, cand.odds, dist) : cand.members;
          const taken = new Set(specs.flatMap((sp, j) => (j === i ? [] : sp.glyphs)));
          const free = from.filter((g) => !taken.has(g));
          const src = free.length >= k ? free : from;
          if (src.length < k) return false;
          (specs[i] as Spec).glyphs = spreadPick(rng, src, k, (g) => groupOf(ix, g));
        }
        return true;
      };
      return makeDraft(family, rule, specs, new Set(), redraw);
    },
  };
}

export const categoryRealiser = makeRealiser(false);
export const finerCategoryRealiser = makeRealiser(true);
