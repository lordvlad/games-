/** Relation: n - 1 options show things for which a fact is true, the odd one something for which it is explicitly false. */
import { relFacetId } from "../../families/relation";
import { FALSE, TRUE, type Index } from "../../index-dict";
import { conceptDistance, mainConcept } from "../../distance";
import { pictoPool, preferInRange, spreadPick } from "../kit";
import type { Draft, Plan, Realiser, Spec } from "../types";
import { carrierSets, compatibleSets, groupOf, makeDraft, pickByHistory, specsFor, unitsPerOption } from "./common";

export interface Candidate {
  rel: number;
  slot: number;
  trues: string[];
  falses: string[];
}

const cache = new WeakMap<Index, Map<string, Candidate[]>>();

export function relationCandidates(plan: Plan): Candidate[] {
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
  const K = ix.kIds.length;
  const out: Candidate[] = [];
  ix.relations.forEach((r, rel) => {
    r.objects.forEach((_, slot) => {
      const trues: string[] = [];
      const falses: string[] = [];
      for (const pi of pool) {
        const t = r.truth[pi * r.objects.length + slot];
        if (t === TRUE) trues.push(ix.pIds[pi] as string);
        // an explicit "no" only for things the relation is about
        else if (t === FALSE && ix.memb[pi * K + r.subject] === TRUE) falses.push(ix.pIds[pi] as string);
      }
      out.push({ rel, slot, trues, falses });
    });
  });
  m.set(key, out);
  return out;
}

export const relationRealiser: Realiser = {
  family: "relation",
  supports: (mode) => mode.includes("P") || mode.includes("W"),
  pick(plan: Plan): Draft | null {
    const ix = plan.ix;
    const rng = plan.rng;
    const k = unitsPerOption(plan);
    const cands = relationCandidates(plan).filter((c) => c.trues.length >= Math.max(plan.n - 1, k) && c.falses.length >= k);
    const cand = pickByHistory(plan, cands, "relation", (c) => `${c.rel}:${c.slot}`);
    if (!cand) return null;
    const sets = carrierSets(plan, plan.n - 1, k, cand.trues, true);
    if (!sets) return null;
    const trueConcepts = sets.flat().map((g) => mainConcept(ix, ix.pIdx.get(g) as number));
    const dist = (g: string): number => {
      const oc = mainConcept(ix, ix.pIdx.get(g) as number);
      return Math.min(1, ...trueConcepts.map((tc) => (tc < 0 || oc < 0 ? 1 : conceptDistance(ix, oc, tc))));
    };
    const near = preferInRange(plan, cand.falses, dist);
    const oddSet = spreadPick(rng, near.length >= k ? near : cand.falses, k, (g) => groupOf(ix, g));
    if (!compatibleSets(ix, [...sets, oddSet])) return null;
    const all: string[][] = [];
    let s = 0;
    for (let i = 0; i < plan.n; i++) all.push(i === plan.odd ? oddSet : (sets[s++] as string[]));
    const specs = specsFor(plan, all);
    plan.history.note("relation", `${cand.rel}:${cand.slot}`);
    const r = ix.relations[cand.rel]!;
    const rule = { family: "relation" as const, facet: relFacetId(r.id, ix.kIds[r.objects[cand.slot] as number] as string), value: "1" };
    const redraw = (index: number | null): boolean => {
      const targets = index === null ? specs.map((_, i) => i) : [index];
      for (const i of targets) {
        const from = i === plan.odd ? cand.falses : cand.trues;
        const taken = new Set(specs.flatMap((sp, j) => (j === i ? [] : sp.glyphs)));
        const free = from.filter((g) => !taken.has(g));
        const src = free.length >= k ? free : from;
        if (src.length < k) return false;
        (specs[i] as Spec).glyphs = spreadPick(rng, src, k, (g) => groupOf(ix, g));
      }
      return true;
    };
    return makeDraft("relation", rule, specs, new Set(), redraw);
  },
};
