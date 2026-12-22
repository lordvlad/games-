/** Turn or mirror: "all but one are the same figure, turned" / "all but one are the same way round". */
import { figureDistance, meanOver } from "../distance";
import { defineFamily, fill, uniformKey, type FacetDef, type Templates } from "../rules";
import { glyphHasAxis, type CScene } from "../scene";
import type { Index } from "../index-dict";

const TEMPLATES: Record<string, Templates> = {
  en: {
    "fig:turn": "The others all show the same figure, only turned (or recoloured); this one shows a different figure.",
    "hand:mirror": "The others all face the same way (only turned); this one is the mirror image.",
  },
  de: {
    "fig:turn": "Die anderen sind alle dieselbe Figur, nur gedreht; dieses ist eine andere Figur.",
    "hand:mirror": "Die anderen zeigen alle in dieselbe Richtung (nur gedreht); dieses ist das Spiegelbild.",
  },
};

/** The figure of a scene: which glyphs it shows, whatever their turn, mirroring, colour, fill or size. */
export function turnFreeKey(s: CScene): string {
  return [...new Set(s.els.map((e) => e.glyph))].sort().join(";");
}

/** Handedness of the one-sided glyphs of a scene: "plain", "mirrored", mixed, or "na" when nothing is one-sided. */
export function handKey(ix: Index, s: CScene): string {
  const chiral = s.els.filter((e) => e.kind !== "swatch" && !glyphHasAxis(ix, e.kind, e.gi));
  if (chiral.length === 0) return "na";
  return uniformKey(chiral.map((e) => (e.mirror ? "mirrored" : "plain")));
}

export const turnFamily = defineFamily({
  id: "turn_mirror",
  facets(ix) {
    const make = (id: string, minRank: number, cost: number, key: (s: CScene) => string, negative: string[]): FacetDef => ({ id, family: "turn_mirror", boolean: false, negative, minRank, knowledge: false, key, cost: () => cost });
    return [make("fig:turn", 6, 6, turnFreeKey, []), make("hand:mirror", 7, 8, (s) => handKey(ix, s), ["na"])];
  },
  describe(facet) {
    return { property: facet.id === "fig:turn" ? "turn" : "mirror" };
  },
  explain(facet, _value, _ctx, _odd, locale) {
    return fill(TEMPLATES, facet.id, locale, {});
  },
  subtlety(facet, _value, ctx, odd, others) {
    if (facet.id === "hand:mirror") return 0.2;
    return meanOver(others, odd, (o, x) => figureDistance(ctx.ix, o, x));
  },
});
