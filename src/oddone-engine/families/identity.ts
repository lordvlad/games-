/** Identity: "all but one are exactly the same". */
import { figureDistance, meanOver } from "../distance";
import { defineFamily, fill, type Templates } from "../rules";
import { nameOf, word } from "../words";
import type { CScene } from "../scene";
import type { Dictionary } from "../types";

const TEMPLATES: Record<string, Templates> = {
  en: { all: "All the others show exactly the same picture; this one is different.", all_w: "All the others show exactly the same word; this one is different." },
  de: { all: "Alle anderen zeigen genau dasselbe Bild; dieses ist anders.", all_w: "Alle anderen zeigen genau dasselbe Wort; dieses ist anders." },
};

export function sceneGlyphs(s: CScene): string[] {
  return s.els.map((e) => e.glyph);
}

/** Short neutral name of what a scene shows, used by several explanations. */
export function sceneName(s: CScene, dict: Dictionary, locale: string): string {
  const names = [...new Set(s.els.map((e) => (e.kind === "swatch" ? word(locale, "swatch") : nameOf(dict, e.glyph, locale))))];
  return names.join(", ");
}

export const identityFamily = defineFamily({
  id: "identity",
  facets() {
    return [
      {
        id: "identity",
        family: "identity",
        boolean: false,
        negative: [],
        minRank: 1,
        knowledge: false,
        key: (s) => s.key,
        cost: () => 0.5,
      },
    ];
  },
  describe(_facet, value) {
    return { picture: value };
  },
  explain(_facet, _value, _ctx, odd, locale) {
    return fill(TEMPLATES, odd.els.every((e) => e.word) ? "all_w" : "all", locale, {});
  },
  subtlety(_facet, _value, ctx, odd, others) {
    return meanOver(others, odd, (o, x) => figureDistance(ctx.ix, o, x));
  },
});
