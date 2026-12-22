/** Number property: "all but one have an even number of dots / a side total of 12". */
import { defineFamily, fill, type FacetDef, type Templates } from "../rules";
import type { Index } from "../index-dict";
import { contentCount, sidesOf, type CScene } from "../scene";
import { word } from "../words";

const TEMPLATES: Record<string, Templates> = {
  en: { parity: "The others all have {value} of {what}; this one has {odd}.", total: "The others all have {value} {what} in total; this one has {odd}." },
  de: { parity: "Die anderen haben alle {value} von {what}; dieses hat {odd}.", total: "Die anderen haben alle zusammen {value} {what}; dieses hat {odd}." },
};

export type NumProp = "sides" | "sides_parity" | "count_parity";

export function sideTotal(s: CScene, ix: Index): number | null {
  let total = 0;
  let any = false;
  for (const e of s.els) {
    if (e.kind !== "shape") continue;
    any = true;
    total += sidesOf(ix, e);
  }
  return any ? total : null;
}

function parity(n: number): string {
  return n % 2 === 0 ? "even" : "odd";
}

export function numberOf(facetId: string, s: CScene, ix: Index): number | null {
  if (facetId === "num:count:parity") return contentCount(s);
  return sideTotal(s, ix);
}

export const numberFamily = defineFamily({
  id: "number_property",
  facets(ix) {
    const make = (id: string, key: (s: CScene) => string, values: () => string[]): FacetDef => ({ id, family: "number_property", boolean: false, negative: ["na"], minRank: 5, knowledge: false, key, values, cost: () => 5 });
    return [
      make("num:sides", (s) => {
        const t = sideTotal(s, ix);
        return t === null ? "na" : String(t);
      }, () => []),
      make("num:sides:parity", (s) => {
        const t = sideTotal(s, ix);
        return t === null ? "na" : parity(t);
      }, () => ["even", "odd"]),
      make("num:count:parity", (s) => parity(contentCount(s)), () => ["even", "odd"]),
    ];
  },
  describe(facet, value) {
    const property: NumProp = facet.id === "num:sides" ? "sides" : facet.id === "num:sides:parity" ? "sides_parity" : "count_parity";
    return { property, value };
  },
  explain(facet, value, ctx, odd, locale) {
    const what = word(locale, facet.id === "num:count:parity" ? (odd.els.every((e) => e.word) ? "words_of" : "elements") : "sides");
    const oddKey = facet.key(odd, ctx.ix) ?? "?";
    const show = (v: string): string => (v === "even" || v === "odd" ? word(locale, `${v}_number`) : v);
    return fill(TEMPLATES, facet.id === "num:sides" ? "total" : "parity", locale, { value: show(value), odd: show(oddKey), what });
  },
  subtlety(facet, _value, ctx, odd, others) {
    const mine = numberOf(facet.id, odd, ctx.ix);
    if (mine === null) return 1;
    let best = Infinity;
    for (const o of others) {
      const v = numberOf(facet.id, o, ctx.ix);
      if (v !== null) best = Math.min(best, Math.abs(v - mine));
    }
    return Number.isFinite(best) ? Math.min(1, best / 6) : 1;
  },
});
