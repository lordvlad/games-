/** Count: "all but one show three dots" (number of units, or number of units of one colour). */
import { colourName } from "../index-dict";
import { defineFamily, fill, type FacetDef, type Templates } from "../rules";
import { contentCount, visibleColour, type CScene } from "../scene";
import type { Index } from "../index-dict";
import { word } from "../words";

const TEMPLATES: Record<string, Templates> = {
  en: { all: "The others all show {value}{what}; this one shows {odd}.", of: " of the colour {colour}" },
  de: { all: "Die anderen zeigen alle {value}{what}; dieses zeigt {odd}.", of: " in der Farbe {colour}" },
};

export const COUNT_FACET = "count";
export const COUNT_COLOUR_PREFIX = "count:";

export function unitColours(ix: Index, s: CScene): (string | null)[] {
  const units = s.arrangement === "nested" ? s.els.slice(1) : s.els;
  return units.map((e) => visibleColour(ix, e));
}

export const countFamily = defineFamily({
  id: "count",
  facets(ix) {
    const base = (id: string, key: (s: CScene) => string, max: number, negative: string[] = []): FacetDef => ({
      id,
      family: "count",
      boolean: false,
      negative,
      muteMajority: negative,
      minRank: 2,
      knowledge: false,
      key,
      values: () => Array.from({ length: max }, (_, i) => String(i + 1)),
      cost: () => 2,
    });
    const out = [base(COUNT_FACET, (s) => String(contentCount(s)), 9)];
    // "none of them is red" is no positive property: the option that has a red one is then only the odd one out weakly
    for (const c of ix.cIds) out.push({ ...base(`${COUNT_COLOUR_PREFIX}${c}`, (s) => String(unitColours(ix, s).filter((x) => x === c).length), 9, ["0"]), values: () => Array.from({ length: 10 }, (_, i) => String(i)) });
    out.push(base("count:overlaps", (s) => String(s.arrangement === "overlap" ? s.pairs.length : 0), 9, ["0"]));
    out.push(base("count:links", (s) => String(s.arrangement === "linked" ? s.pairs.length : 0), 9, ["0"]));
    return out;
  },
  describe(facet, value) {
    const out: Record<string, string | number | boolean> = { count: Number(value) };
    if (facet.id === "count:overlaps" || facet.id === "count:links") out.what = facet.id.slice(COUNT_COLOUR_PREFIX.length);
    else if (facet.id !== COUNT_FACET) out.colour = facet.id.slice(COUNT_COLOUR_PREFIX.length);
    return out;
  },
  explain(facet, value, ctx, odd, locale) {
    const oddKey = facet.key(odd, ctx.ix) ?? "?";
    const what = facet.id === COUNT_FACET || facet.id === "count:overlaps" || facet.id === "count:links" ? "" : fill(TEMPLATES, "of", locale, { colour: colourName(ctx.ix.dict, facet.id.slice(COUNT_COLOUR_PREFIX.length), locale) });
    const words = odd.els.every((e) => e.word);
    const noun = (n: string): string => (words ? `${n} ${word(locale, n === "1" ? "word_one" : "words")}` : `${n} ${word(locale, n === "1" ? "item" : "items")}`);
    return fill(TEMPLATES, "all", locale, { value: noun(value), odd: noun(oddKey), what });
  },
  subtlety(facet, value, ctx, odd) {
    const oddKey = Number(facet.key(odd, ctx.ix));
    return Math.min(1, Math.abs(oddKey - Number(value)) / 8);
  },
});
