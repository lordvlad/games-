/**
 * Conditional: "all but one are striped if they are round".
 *
 * A conditional rule combines two atoms (facet = value) of different facets: among the options that satisfy the condition,
 * all but one satisfy the consequence. It singles out the option that satisfies the condition and lacks the consequence,
 * provided the condition holds for at least 3 options. With enough conditions a rule can be invented for almost any option,
 * which is why the verifier prices conditional rivals like weak arguments (answer cost plus margin).
 *
 * Options are handled as bit masks: bit i = option i. An atom has a mask each for "true", "false" and "unknown".
 */
import { FALSE, TRUE, UNKNOWN, type Truth } from "../index-dict";
import { priced } from "../tiers";
import { keyOf, type Ctx, type FacetDef, type Rule, type RuleFamily, type Templates } from "../rules";
import { fill } from "../rules";
import type { CScene } from "../scene";
import { nameOf, word } from "../words";
import { colourName } from "../index-dict";

export const MIN_CONDITION_OPTIONS = 3;
export const CONDITIONAL_COST = 8;
const SEP = "\u0000";

const TEMPLATES: Record<string, Templates> = {
  en: { all: "Among the options that are {cond}, all but one are {then}; this one is {cond} but not {then}." },
  de: { all: "Von den Optionen, die {cond} sind, sind alle bis auf eine {then}; diese ist {cond}, aber nicht {then}." },
};

export interface Atom {
  facet: FacetDef;
  value: string;
  t: number;
  f: number;
  u: number;
}

export interface CondHit {
  cond: Atom;
  then: Atom;
  index: number;
  /** False when the singling needs unknown values to be filled in a particular way. */
  certain: boolean;
}

export function popcount(x: number): number {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

/** Atoms of all facets over a set of scenes: every (facet, value) that splits the options. Identity-like facets are skipped. */
export function atomsOf(ctx: Ctx, scenes: readonly CScene[], keys: (string | null)[][]): Atom[] {
  const out: Atom[] = [];
  const n = scenes.length;
  const all = (1 << n) - 1;
  ctx.facets.forEach((facet, fi) => {
    if (facet.family === "identity" || facet.id === "fig:turn" || facet.guardOnly || facet.family === "conditional") return;
    const ks = keys[fi] as (string | null)[];
    const values = new Set<string>();
    for (const k of ks) if (k !== null && !k.startsWith("mixed:")) values.add(k);
    for (const v of values) {
      if (facet.negative.includes(v) && facet.boolean) continue; // "has it" is the atom; its complement is the same split
      let t = 0;
      let f = 0;
      let u = 0;
      for (let i = 0; i < n; i++) {
        const k = ks[i] as string | null;
        if (k === null) u |= 1 << i;
        else if (k === v) t |= 1 << i;
        else f |= 1 << i;
      }
      if (t === 0 || t === all) continue;
      out.push({ facet, value: v, t, f, u });
    }
  });
  return out;
}

/** Every conditional rule whose condition holds for at least 3 options and that singles out exactly one option (or could, via unknowns). */
export function scanConditional(atoms: readonly Atom[], n: number): { hits: CondHit[]; tested: number } {
  const hits: CondHit[] = [];
  const all = (1 << n) - 1;
  let tested = 0;
  for (const c of atoms) {
    if (popcount(c.t) < MIN_CONDITION_OPTIONS && popcount(c.t | c.u) < MIN_CONDITION_OPTIONS) continue;
    for (const q of atoms) {
      if (q.facet.id === c.facet.id) continue;
      tested++;
      const viol = c.t & q.f;
      const nonViol = c.f | q.t;
      const unknown = (c.u | q.u) !== 0;
      if (popcount(c.t) >= MIN_CONDITION_OPTIONS && popcount(viol) === 1 && ((all & ~viol) & ~nonViol) === 0) {
        hits.push({ cond: c, then: q, index: 31 - Math.clz32(viol), certain: true });
        continue;
      }
      if (!unknown) continue;
      // could filling in unknowns make exactly one option violate?
      const possible = (c.t | c.u) & (q.f | q.u);
      if (popcount(c.t | c.u) < MIN_CONDITION_OPTIONS) continue;
      for (let j = 0; j < n; j++) {
        const bit = 1 << j;
        if (!(possible & bit)) continue;
        if ((viol & ~bit) !== 0) continue; // another option certainly violates
        hits.push({ cond: c, then: q, index: j, certain: false });
      }
    }
  }
  return { hits, tested };
}

export function condRuleOf(condFacet: string, condValue: string, thenFacet: string, thenValue: string): Rule {
  return { family: "conditional", facet: `cond${SEP}${condFacet}${SEP}${condValue}${SEP}${thenFacet}${SEP}${thenValue}`, value: "1" };
}

export function condRule(c: Atom, q: Atom): Rule {
  return condRuleOf(c.facet.id, c.value, q.facet.id, q.value);
}

function parts(rule: Rule): [string, string, string, string] {
  const p = rule.facet.split(SEP);
  return [p[1] as string, p[2] as string, p[3] as string, p[4] as string];
}

function atomKeyTruth(ctx: Ctx, facetId: string, value: string, scene: CScene): Truth {
  const f = ctx.facetById.get(facetId);
  if (!f) return UNKNOWN;
  const k = keyOf(f, scene, ctx.ix);
  if (k === null) return UNKNOWN;
  return k === value ? TRUE : FALSE;
}

function atomText(ctx: Ctx, facetId: string, value: string, locale: string): string {
  const dict = ctx.ix.dict;
  if (facetId === "attr:colour") return colourName(dict, value, locale);
  if (facetId === "attr:size" || facetId === "attr:fill") return word(locale, value);
  if (facetId === "attr:shape" || facetId.startsWith("cat:")) return nameOf(dict, value, locale);
  return value === "1" ? facetId : `${facetId}=${value}`;
}

export const conditionalFamily: RuleFamily = {
  id: "conditional",
  facets: () => [],
  listRules(ctx, scenes) {
    if (!scenes) return [];
    const keys = ctx.facets.map((f) => scenes.map((s) => keyOf(f, s, ctx.ix)));
    const atoms = atomsOf(ctx, scenes, keys);
    const { hits } = scanConditional(atoms, scenes.length);
    const seen = new Set<string>();
    const out: Rule[] = [];
    for (const h of hits) {
      const r = condRule(h.cond, h.then);
      if (!seen.has(r.facet)) {
        seen.add(r.facet);
        out.push(r);
      }
    }
    return out;
  },
  evaluate(rule, scene, ctx) {
    const [cf, cv, qf, qv] = parts(rule);
    const c = atomKeyTruth(ctx, cf, cv, scene);
    const q = atomKeyTruth(ctx, qf, qv, scene);
    if (c === FALSE || q === TRUE) return TRUE;
    if (c === TRUE && q === FALSE) return FALSE;
    return UNKNOWN;
  },
  cost(_rule, ctx) {
    return priced(ctx.ix.dict, "conditional", CONDITIONAL_COST);
  },
  explain(rule, ctx, _odd, locale) {
    const [cf, cv, qf, qv] = parts(rule);
    return fill(TEMPLATES, "all", locale, { cond: atomText(ctx, cf, cv, locale), then: atomText(ctx, qf, qv, locale) });
  },
  subtlety() {
    return 0.5;
  },
  describe(rule) {
    const [cf, cv, qf, qv] = parts(rule);
    return { if_facet: cf, if_value: cv, then_facet: qf, then_value: qv };
  },
};
