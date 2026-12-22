/**
 * Category and finer category: "all but one are furniture"; "all but one are birds, the odd one is another animal".
 *
 * One facet per concept p partitions the pictograms by which child concept of p they belong to ("mammal", "bird"), "self"
 * (inside p, in no child) or "out" (known to be outside p). A virtual root facet partitions by the top-level concepts. The
 * partition view is what the uniqueness proof needs: five animals of five different kinds are five groups of one, which
 * singles out nobody, instead of five accidental "the only one that is a ..." arguments.
 *
 * The finer category family has no facets of its own: it prices the same rule higher (4 instead of 3) when the odd option
 * is itself inside the rule's parent concept, i.e. close to the others.
 */
import { conceptDistance, mainConcept } from "../distance";
import { KEY_OUT, KEY_SELF } from "../index-dict";
import { defineFamily, fill, uniformKey, type FacetDef, type RuleFamily, type Templates } from "../rules";
import type { Index } from "../index-dict";
import type { CScene } from "../scene";
import { nameOf } from "../words";
import { sceneName } from "./identity";

export const CAT_PREFIX = "cat:";
export const CAT_ROOT = "cat:^";
/** Guard facets: "some element is a ..." for every concept (see `hasFacets`). */
export const HAS_PREFIX = "has:";

const TEMPLATES: Record<string, Templates> = {
  en: {
    all: "The others are all {value}. This one, {odd}, is {oddConcept}.",
    many: "The others are all {value}. This one shows {odd}: none of them is.",
    // words: the group names are plural nouns ("birds", "bad feelings"), so the odd word is placed with "belongs to the group"
    all_w: "The other words are all {value}. “{odd}” is not: it belongs to the group {oddConcept}.",
    all_ws: "The words on the other cards are all {value}. On this one, {odd} belong to the group {oddConcept}.",
    many_w: "The words on the other cards are all {value}. This one shows {odd}: none of them is.",
  },
  de: {
    all: "Die anderen sind alle {value}. Dieses, {odd}, ist {oddConcept}.",
    many: "Die anderen sind alle {value}. Dieses zeigt {odd}: keines davon ist es.",
    all_w: "Die anderen Wörter sind alle {value}. „{odd}“ nicht: Es gehört zur Gruppe {oddConcept}.",
    all_ws: "Die Wörter auf den anderen Karten sind alle {value}. Auf dieser gehören {odd} zur Gruppe {oddConcept}.",
    many_w: "Die Wörter auf den anderen Karten sind alle {value}. Auf dieser stehen {odd}: keines davon ist es.",
  },
};

const HAS_TEMPLATES: Record<string, Templates> = {
  en: { all: "Each of the others shows at least one {concept}. This one, {odd}, shows none.", all_w: "Each of the other cards shows at least one word of the group {concept}. This one, {odd}, shows none." },
  de: { all: "Jedes der anderen zeigt mindestens ein Bild aus der Gruppe {concept}. Dieses, {odd}, zeigt keines.", all_w: "Auf jeder der anderen Karten steht mindestens ein Wort der Gruppe {concept}. Auf dieser, {odd}, steht keines." },
};

const isGuard = (id: string): boolean => id.startsWith(HAS_PREFIX);

/** Concept index of a category facet id; -1 for the virtual root. */
export function catConcept(ix: Index, facetId: string): number {
  return facetId === CAT_ROOT ? -1 : (ix.kIdx.get(facetId.slice(CAT_PREFIX.length)) as number);
}

export function catFacetId(ix: Index, k: number): string {
  return k < 0 ? CAT_ROOT : `${CAT_PREFIX}${ix.kIds[k]}`;
}

/** Concept a facet value stands for: the child itself, or the facet's concept for "self". */
export function valueConcept(ix: Index, facetId: string, value: string): number | null {
  if (value === KEY_OUT) return null;
  if (value === KEY_SELF) return catConcept(ix, facetId);
  return ix.kIdx.get(value) ?? null;
}

function catKey(ix: Index, k: number, s: CScene): string | null {
  const P = ix.pIds.length;
  const base = (k + 1) * P;
  const pics = s.pics;
  if (pics.length === 0) return "na";
  const first = ix.catKeys[base + (pics[0] as number)];
  if (first === null || first === undefined) return null;
  let same = true;
  for (let i = 1; i < pics.length; i++) {
    const key = ix.catKeys[base + (pics[i] as number)];
    if (key === null || key === undefined) return null;
    if (key !== first) same = false;
  }
  if (same) return first;
  const keys: string[] = [];
  for (const g of pics) keys.push(ix.catKeys[base + g] as string);
  return uniformKey(keys);
}

function catFacet(ix: Index, k: number): FacetDef {
  return {
    id: catFacetId(ix, k),
    family: "category",
    boolean: false,
    negative: [KEY_OUT, "na"],
    minRank: 2,
    knowledge: true,
    key: (s) => catKey(ix, k, s),
    values: () => {
      const kids = k < 0 ? ix.roots : (ix.children[k] as number[]);
      return [...kids.map((c) => ix.kIds[c] as string), KEY_SELF, KEY_OUT];
    },
    cost: (value, oddKey) => (value === KEY_OUT || oddKey === KEY_OUT || oddKey === "na" ? 3 : oddKey === null ? 3 : 4),
  };
}

/**
 * The category facets of a dictionary: one per concept plus the virtual root. For a concept with child concepts the facet is the
 * partition by child. A leaf concept has the two values "self" and "out" (and the mixture of both for an option with several
 * pictures): "is a citrus" is already the group "citrus" of its parent's partition for single pictures, so its facet only
 * adds the reading of mixed options ("each of the others shows birds and something else"), and its weak form, "the only
 * citrus", which the parent's partition (citrus, berry, ... all different) does not make, is muted.
 */
export function categoryFacets(ix: Index): FacetDef[] {
  const out = [catFacet(ix, -1)];
  for (let k = 0; k < ix.kIds.length; k++) {
    if ((ix.children[k] as number[]).length > 0) out.push(catFacet(ix, k));
    else out.push({ ...catFacet(ix, k), muteMajority: [KEY_OUT, "na"], guardOnly: true });
  }
  return out;
}

/**
 * Guard facets, one per concept: "at least one picture of the option belongs to the concept" (value "1"), "all of them are
 * known to lie outside it" ("0"), unknown otherwise. The partition facets read an option with several pictures as one value (all
 * alike, or a signature of the mix); this is the other reading an observer has: "all but one contain a farm animal".
 * Only the strong form is an argument ("the others lack it" is muted), so a lone member of a concept is no accidental rival.
 */
export function hasFacets(ix: Index): FacetDef[] {
  const K = ix.kIds.length;
  const out: FacetDef[] = [];
  for (let k = 0; k < K; k++) {
    out.push({
      id: `${HAS_PREFIX}${ix.kIds[k]}`,
      family: "category",
      boolean: true,
      negative: ["0", "na"],
      muteMajority: ["0"],
      minRank: 99,
      guardOnly: true,
      knowledge: true,
      key: (s) => {
        if (s.pics.length === 0) return "na";
        let unknown = false;
        for (const g of s.pics) {
          const m = ix.memb[g * K + k];
          if (m === 1) return "1";
          if (m !== 0) unknown = true;
        }
        return unknown ? null : "0";
      },
      cost: () => 4,
    });
  }
  return out;
}

/** The concept of the odd option used for explanations and distances: its most specific one. */
function oddConcept(ix: Index, odd: CScene): number {
  const p = odd.els.find((e) => e.kind === "pictogram");
  return p ? mainConcept(ix, p.gi) : -1;
}

export const categoryFamily = defineFamily({
  id: "category",
  facets: (ix) => [...categoryFacets(ix), ...hasFacets(ix)],
  priceAs: (_facet, value, oddKey) => (value !== KEY_OUT && oddKey !== null && oddKey !== KEY_OUT && oddKey !== "na" ? "finer_category" : "category"),
  describe(facet, value, ctx) {
    if (isGuard(facet.id)) return { concept: facet.id.slice(HAS_PREFIX.length), exists: true };
    const c = valueConcept(ctx.ix, facet.id, value);
    const parent = catConcept(ctx.ix, facet.id);
    const out: Record<string, string | number | boolean> = { concept: c === null ? `not:${ctx.ix.kIds[parent] ?? "thing"}` : (ctx.ix.kIds[c] as string) };
    if (parent >= 0) out.within = ctx.ix.kIds[parent] as string;
    return out;
  },
  explain(facet, value, ctx, odd, locale) {
    const ix = ctx.ix;
    if (isGuard(facet.id)) return fill(HAS_TEMPLATES, odd.els.every((e) => e.word) ? "all_w" : "all", locale, { concept: nameOf(ix.dict, facet.id.slice(HAS_PREFIX.length), locale), odd: sceneName(odd, ix.dict, locale) });
    const c = valueConcept(ix, facet.id, value);
    const oc = oddConcept(ix, odd);
    // an odd option outside the rule's parent is named by its top-level concept ("food"); a close one by its own concept
    const oddKey = facet.key(odd, ix);
    let shown = oc;
    if (oc >= 0 && oddKey === KEY_OUT) {
      const supers = (ix.ancestors[oc] as number[]).filter((a) => ix.depth[a] === 1);
      shown = supers[0] ?? oc;
    }
    const valueText = c === null ? `not ${nameOf(ix.dict, ix.kIds[catConcept(ix, facet.id)] ?? "thing", locale)}` : nameOf(ix.dict, ix.kIds[c] as string, locale);
    const concepts = new Set(odd.els.filter((e) => e.kind === "pictogram").map((e) => mainConcept(ix, e.gi)));
    const words = odd.els.every((e) => e.word);
    if (concepts.size > 1 || shown < 0) return fill(TEMPLATES, words ? "many_w" : "many", locale, { value: valueText, odd: sceneName(odd, ix.dict, locale) });
    const key = words ? (odd.els.length > 1 ? "all_ws" : "all_w") : "all";
    return fill(TEMPLATES, key, locale, { value: valueText, odd: sceneName(odd, ix.dict, locale), oddConcept: nameOf(ix.dict, ix.kIds[shown] as string, locale) });
  },
  subtlety(facet, value, ctx, odd) {
    const ix = ctx.ix;
    if (isGuard(facet.id)) return 0.5;
    const c = valueConcept(ix, facet.id, value);
    const oc = oddConcept(ix, odd);
    if (c === null || oc < 0) return 0.5;
    return conceptDistance(ix, c, oc);
  },
});

/** Finer category shares the category facets; it exists so tiers, policy and the generator can name it. */
export const finerCategoryFamily: RuleFamily = {
  ...categoryFamily,
  id: "finer_category",
  facets: () => [],
  listRules: () => [],
};
