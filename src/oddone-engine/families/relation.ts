/** Relation: "all but one are used for cutting" (a fact of the dictionary about every option). */
import { conceptDistance, mainConcept } from "../distance";
import { FALSE, TRUE, UNKNOWN, type Index } from "../index-dict";
import { defineFamily, fill, type FacetDef, type Templates } from "../rules";
import type { CScene } from "../scene";
import { nameOf } from "../words";
import { sceneName } from "./identity";

export const REL_PREFIX = "rel:";

const TEMPLATES: Record<string, Templates> = {
  en: { all: "For the others the following is true: {relation} {object}. For this one, {odd}, it is not." },
  de: { all: "Bei den anderen trifft zu: {relation} {object}. Bei diesem, {odd}, nicht." },
};

export function relFacetId(relation: string, object: string): string {
  return `${REL_PREFIX}${relation}:${object}`;
}

export function parseRelFacet(id: string): { relation: string; object: string } {
  const rest = id.slice(REL_PREFIX.length);
  const i = rest.indexOf(":");
  return { relation: rest.slice(0, i), object: rest.slice(i + 1) };
}

function relKey(ix: Index, rel: number, slot: number, s: CScene): string | null {
  const r = ix.relations[rel]!;
  const width = r.objects.length;
  let any = false;
  let unknown = false;
  for (const e of s.els) {
    if (e.kind !== "pictogram") continue;
    any = true;
    const v = r.truth[e.gi * width + slot];
    if (v === FALSE) return "0";
    if (v === UNKNOWN) unknown = true;
    else if (v !== TRUE) unknown = true;
  }
  if (!any) return "na";
  return unknown ? null : "1";
}

export const relationFamily = defineFamily({
  id: "relation",
  facets(ix) {
    const out: FacetDef[] = [];
    ix.relations.forEach((r, ri) => {
      r.objects.forEach((o, slot) => {
        out.push({
          id: relFacetId(r.id, ix.kIds[o] as string),
          family: "relation",
          boolean: true,
          negative: ["0", "na"],
          minRank: 4,
          knowledge: true,
          key: (s) => relKey(ix, ri, slot, s),
          cost: () => 4,
        });
      });
    });
    return out;
  },
  describe(facet) {
    return parseRelFacet(facet.id);
  },
  explain(facet, _value, ctx, odd, locale) {
    const { relation, object } = parseRelFacet(facet.id);
    const dict = ctx.ix.dict;
    return fill(TEMPLATES, "all", locale, { relation: nameOf(dict, relation, locale), object: nameOf(dict, object, locale), odd: sceneName(odd, dict, locale) });
  },
  subtlety(_facet, _value, ctx, odd, others) {
    const ix = ctx.ix;
    const p = odd.els.find((e) => e.kind === "pictogram");
    if (!p) return 1;
    const oc = mainConcept(ix, p.gi);
    let best = 1;
    for (const o of others) {
      const q = o.els.find((e) => e.kind === "pictogram");
      if (!q || oc < 0) continue;
      const qc = mainConcept(ix, q.gi);
      if (qc >= 0) best = Math.min(best, conceptDistance(ix, oc, qc));
    }
    return best;
  },
});
