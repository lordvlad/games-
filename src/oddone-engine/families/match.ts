/** Within-option match: inner and outer colour or shape agree, a pictogram has its natural colour, dots equal sides. */
import { colourDistance01 } from "../distance";
import { defineFamily, fill, type FacetDef, type Templates } from "../rules";
import { contentCount, sidesOf, type CElement, type CScene } from "../scene";
import type { Index } from "../index-dict";

export type MatchKind = "inner_outer_colour" | "inner_outer_shape" | "natural_colour" | "count_sides";

const TEMPLATES: Record<string, Templates> = {
  en: {
    inner_outer_colour: "In the others the inner and the outer colour are the same; in this one they differ.",
    inner_outer_shape: "In the others the inner and the outer shape are the same; in this one they differ.",
    natural_colour: "The others are drawn in their natural colour; this one is not.",
    count_sides: "In the others the number of dots equals the number of sides; in this one it does not.",
  },
  de: {
    inner_outer_colour: "Bei den anderen sind Innen- und Außenfarbe gleich; bei diesem unterscheiden sie sich.",
    inner_outer_shape: "Bei den anderen sind innere und äußere Form gleich; bei diesem unterscheiden sie sich.",
    natural_colour: "Die anderen sind in ihrer natürlichen Farbe gezeichnet; dieses nicht.",
    count_sides: "Bei den anderen entspricht die Zahl der Punkte der Zahl der Ecken; bei diesem nicht.",
  },
};

export const MATCH_FACETS: Record<string, { kind: MatchKind; minRank: number; cost: number }> = {
  "match:colour": { kind: "inner_outer_colour", minRank: 5, cost: 5 },
  "match:shape": { kind: "inner_outer_shape", minRank: 5, cost: 5 },
  "match:natural": { kind: "natural_colour", minRank: 6, cost: 7 },
  "match:count-sides": { kind: "count_sides", minRank: 6, cost: 7 },
};

function frameAndContents(s: CScene): { frame: CElement; contents: CElement[] } | null {
  if (s.arrangement !== "nested" || s.els.length < 2) return null;
  return { frame: s.els[0] as CElement, contents: s.els.slice(1) };
}

function yes(b: boolean): string {
  return b ? "1" : "0";
}

function naturalKey(ix: Index, s: CScene): string {
  const pics = s.els.filter((e) => e.kind === "pictogram" && !e.word);
  if (pics.length === 0) return "na";
  return yes(pics.every((e) => e.colour === null || ix.pictos[e.gi].natural_colours.includes(e.colour)));
}

export function matchKeys(ix: Index): Record<string, (s: CScene) => string> {
  return {
    "match:colour": (s) => {
      const fc = frameAndContents(s);
      if (!fc || fc.frame.colour === null || fc.contents.some((c) => c.colour === null)) return "na";
      return yes(fc.contents.every((c) => c.colour === fc.frame.colour));
    },
    "match:shape": (s) => {
      const fc = frameAndContents(s);
      if (!fc || fc.frame.kind !== "shape") return "na";
      const inner = fc.contents.filter((c) => c.kind === "shape");
      if (inner.length === 0) return "na";
      return yes(inner.every((c) => c.glyph === fc.frame.glyph));
    },
    "match:natural": (s) => naturalKey(ix, s),
    "match:count-sides": (s) => {
      const fc = frameAndContents(s);
      if (!fc || fc.frame.kind !== "shape") return "na";
      return yes(contentCount(s) === sidesOf(ix, fc.frame));
    },
  };
}

export const matchFamily = defineFamily({
  id: "within_option_match",
  facets(ix) {
    const keys = matchKeys(ix);
    return Object.entries(MATCH_FACETS).map(([id, def]): FacetDef => ({
      id,
      family: "within_option_match",
      boolean: true,
      negative: ["0", "na"],
      minRank: def.minRank,
      knowledge: id === "match:natural",
      key: keys[id] as (s: CScene) => string,
      cost: () => def.cost,
    }));
  },
  describe(facet) {
    return { match: (MATCH_FACETS[facet.id] as { kind: MatchKind }).kind };
  },
  explain(facet, _value, _ctx, _odd, locale) {
    return fill(TEMPLATES, (MATCH_FACETS[facet.id] as { kind: MatchKind }).kind, locale, {});
  },
  subtlety(facet, _value, ctx, odd) {
    const ix = ctx.ix;
    const kind = (MATCH_FACETS[facet.id] as { kind: MatchKind }).kind;
    if (kind === "inner_outer_colour") {
      const fc = frameAndContents(odd);
      return fc ? colourDistance01(ix, fc.frame.colour, fc.contents[0]?.colour ?? null) : 1;
    }
    if (kind === "natural_colour") {
      const e = odd.els.find((x) => x.kind === "pictogram" && x.colour !== null);
      if (!e) return 1;
      const nat = ix.pictos[e.gi].natural_colours[0] ?? null;
      return colourDistance01(ix, e.colour, nat);
    }
    if (kind === "count_sides") {
      const fc = frameAndContents(odd);
      return fc ? Math.min(1, Math.abs(contentCount(odd) - sidesOf(ix, fc.frame)) / 6) : 1;
    }
    return 0.5;
  },
});
