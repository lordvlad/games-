/**
 * Rules, facets and the rule-family interface.
 *
 * A FACET reads one property of an option as a text key (colour -> "red", concept partition -> "mammal", yes/no property ->
 * "1" or "0"); `null` means the dictionary cannot tell (unknown). A RULE is one value of a facet: "the facet has this value".
 * Rules of one facet are alternatives (an option cannot be red and blue), which is what lets the verifier group the options
 * of a puzzle by value and look at the group sizes.
 *
 * A rule family is the single extension interface of the engine: it lists its possible rules, evaluates an option as
 * true / false / unknown, states a cost and supplies an explanation. A dictionary can enable, disable or reprice a family
 * but cannot define one. The generator side of a family (building scenes that obey a rule) lives apart, in `generate/`.
 */
import { FALSE, TRUE, UNKNOWN, type Index, type Truth } from "./index-dict";
import type { CScene } from "./scene";
import type { Dictionary, FamilyId } from "./types";
import { priced } from "./tiers";

export type RuleValue = string;

export interface FacetDef {
  /** Unique over all families, e.g. "attr:colour". */
  id: string;
  /** Position in the facet table of the evaluation context (set by `buildCtx`): where scenes memoise this facet's value. */
  slot?: number;
  family: FamilyId;
  /** Yes/no property: the only rule is "has it" (value "1"). */
  boolean: boolean;
  /** Keys that are no positive shared property: "the others lack it" is a weak argument. */
  negative: readonly string[];
  /**
   * Values that, shared by n - 1 options, make the single other option no argument at all (not even a weak one): "none of the
   * others has a red part" restates the colour facet's own partition.
   */
  muteMajority?: readonly string[];
  /** First tier rank at which a rule on this facet may be an intended rule. */
  minRank: number;
  /** The facet only exists to catch rivals: it is never an intended rule and never an atom of a conditional rule. */
  guardOnly?: boolean;
  /** The rule needs world knowledge (feeds the K part of the difficulty score). */
  knowledge: boolean;
  /** Facet value of an option; null = unknown. */
  key(scene: CScene, ix: Index): string | null;
  /** All values a rule may name, dictionary-wide (generation and listing). Boolean facets need none. */
  values?(ix: Index): string[];
  /** Cost before the dictionary's repricing. `value` is the shared value; `oddKey` the key of the singled-out option. */
  cost(value: string, oddKey: string | null): number;
}

export interface Rule {
  family: FamilyId;
  facet: string;
  value: RuleValue;
}

/** Everything evaluation needs: the index and the facet tables of all families. */
export interface Ctx {
  ix: Index;
  families: RuleFamily[];
  familyById: Map<FamilyId, RuleFamily>;
  /** Static facets of all families. */
  facets: FacetDef[];
  facetById: Map<string, FacetDef>;
}

export interface RuleFamily {
  readonly id: FamilyId;
  /** The facets this family reads (static: depends on the dictionary only). */
  facets(ix: Index): FacetDef[];
  /** Possible rules: dictionary-wide, or only the values observed in `scenes`. */
  listRules(ctx: Ctx, scenes?: readonly CScene[]): Rule[];
  /** Whether the option has the property named by the rule. */
  evaluate(rule: Rule, scene: CScene, ctx: Ctx): Truth;
  /** Cost of noticing the rule, after the dictionary's repricing. `odd` is the option the rule singles out. */
  cost(rule: Rule, ctx: Ctx, odd?: CScene): number;
  /** Plain-language explanation in `locale` (falls back to English). */
  explain(rule: Rule, ctx: Ctx, odd: CScene, locale: string): string;
  /** Distance 0..1 between the odd option and the others as far as this rule is concerned (S of the difficulty score). */
  subtlety(rule: Rule, ctx: Ctx, odd: CScene, others: readonly CScene[]): number;
  /** The rule as plain JSON fields (besides `family`). */
  describe(rule: Rule, ctx: Ctx): Record<string, string | number | boolean>;
}

/** Facet value of a scene, memoised on the scene. */
export function keyOf(facet: FacetDef, scene: CScene, ix: Index): string | null {
  const slot = facet.slot;
  if (slot === undefined) return facet.key(scene, ix);
  const hit = scene.memo[slot];
  if (hit !== undefined) return hit;
  const k = facet.key(scene, ix);
  scene.memo[slot] = k;
  return k;
}

/** Mixed-value key for facets that read several elements: the value if all agree, else a sorted signature. */
export function uniformKey(values: readonly string[]): string {
  if (values.length === 0) return "none";
  const first = values[0] as string;
  if (values.every((v) => v === first)) return first;
  return `mixed:${[...new Set(values)].sort().join("+")}`;
}

export function isMixed(key: string): boolean {
  return key.startsWith("mixed:");
}

export interface FamilySpec {
  id: FamilyId;
  facets(ix: Index): FacetDef[];
  describe(facet: FacetDef, value: string, ctx: Ctx): Record<string, string | number | boolean>;
  explain(facet: FacetDef, value: string, ctx: Ctx, odd: CScene, locale: string): string;
  subtlety(facet: FacetDef, value: string, ctx: Ctx, odd: CScene, others: readonly CScene[]): number;
  /** Override for the cost (finer category prices by the odd option). */
  cost?(facet: FacetDef, value: string, ctx: Ctx, oddKey: string | null): number;
  /** Which family's repricing applies (finer category is priced on its own). */
  priceAs?(facet: FacetDef, value: string, oddKey: string | null): FamilyId;
}

/** Builds a family whose rules are the values of its facets. */
export function defineFamily(spec: FamilySpec): RuleFamily {
  const facetCache = new WeakMap<Index, FacetDef[]>();
  const facetsOf = (ix: Index): FacetDef[] => {
    let f = facetCache.get(ix);
    if (!f) {
      f = spec.facets(ix);
      facetCache.set(ix, f);
    }
    return f;
  };
  const facetOf = (rule: Rule, ctx: Ctx): FacetDef => {
    const f = ctx.facetById.get(rule.facet);
    if (!f) throw new Error(`unknown facet ${rule.facet}`);
    return f;
  };
  return {
    id: spec.id,
    facets: facetsOf,
    listRules(ctx, scenes) {
      const out: Rule[] = [];
      for (const f of facetsOf(ctx.ix)) {
        let values: string[];
        if (f.boolean) values = ["1"];
        else if (!scenes) values = f.values ? f.values(ctx.ix) : [];
        else {
          const seen = new Set<string>();
          for (const s of scenes) {
            const k = keyOf(f, s, ctx.ix);
            if (k !== null && !isMixed(k)) seen.add(k);
          }
          values = [...seen].sort();
        }
        for (const v of values) out.push({ family: spec.id, facet: f.id, value: v });
      }
      return out;
    },
    evaluate(rule, scene, ctx) {
      const f = facetOf(rule, ctx);
      const k = keyOf(f, scene, ctx.ix);
      if (k === null) return UNKNOWN;
      return k === rule.value ? TRUE : FALSE;
    },
    cost(rule, ctx, odd) {
      const f = facetOf(rule, ctx);
      const oddKey = odd ? keyOf(f, odd, ctx.ix) : null;
      const base = spec.cost ? spec.cost(f, rule.value, ctx, oddKey) : f.cost(rule.value, oddKey);
      return priced(ctx.ix.dict, spec.priceAs ? spec.priceAs(f, rule.value, oddKey) : spec.id, base);
    },
    explain(rule, ctx, odd, locale) {
      return spec.explain(facetOf(rule, ctx), rule.value, ctx, odd, locale);
    },
    subtlety(rule, ctx, odd, others) {
      return Math.max(0, Math.min(1, spec.subtlety(facetOf(rule, ctx), rule.value, ctx, odd, others)));
    },
    describe(rule, ctx) {
      return spec.describe(facetOf(rule, ctx), rule.value, ctx);
    },
  };
}

// ---- explanation templates ------------------------------------------------------------------------------------------------

export type Templates = Record<string, string>;

/** Fills `{name}` placeholders. Unknown locales fall back to English. */
export function fill(templates: Record<string, Templates>, key: string, locale: string, vars: Record<string, string | number>): string {
  const t = templates[locale]?.[key] ?? templates.en?.[key] ?? key;
  return t.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ""));
}

export function dictLabel(dict: Dictionary, id: string, locale: string): string {
  return dict.labels[locale]?.[id] ?? dict.labels[dict.meta.default_locale]?.[id] ?? id;
}
