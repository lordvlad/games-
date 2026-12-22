/**
 * Data adequacy of the dictionary for one combination (tier, options, mode): can each rule family find what it needs
 * (check 6, "Relationships"), and how many distinct puzzles does that give (check 7, capacity)?
 */
import { binom, categoryCapacity, identityCapacity } from "../measures";
import { TURNS } from "../families/attribute";
import { makePlan, type GenSpec } from "../generate/engine";
import { colourClique, pictoPool, shapePool, unitPool } from "../generate/kit";
import { categoryCandidates } from "../generate/realise/category";
import { relationCandidates } from "../generate/realise/relation";
import { unitRange, unitsPerOption } from "../generate/realise/common";
import { matchKinds } from "../generate/realise/match";
import { REALISERS } from "../generate/realisers";
import { History, type Plan } from "../generate/types";
import { familyEnabled } from "../index-dict";
import { Rng, seedOf } from "../prng";
import type { Ctx } from "../rules";
import { tierFor, type TierCfg } from "../tiers";
import type { FamilyId, Mode } from "../types";
import type { Combo } from "./findings";

export interface Diagnosis {
  code: string;
  path: string;
  measured: unknown;
  required: unknown;
  fix: string;
}

export function specFor(ctx: Ctx, tier: TierCfg, n: number, mode: Mode): GenSpec {
  return {
    tier,
    options: [n],
    modes: () => [mode],
    families: () => tier.families,
    weakRivals: "margin",
    locale: ctx.ix.dict.meta.default_locale,
    exclude: new Set(),
    colourFree: false,
    dictionaryId: ctx.ix.dict.meta.id,
  };
}

/** The parts of speech a combination ranges over: those of the dictionary's words for a word mode, else one unnamed choice. */
export function posChoices(ctx: Ctx, mode: Mode): (string | undefined)[] {
  return mode.includes("W") ? ctx.ix.wordPos : [undefined];
}

/** A plan for probing data adequacy, with a fixed element count (and, for a word mode, a fixed part of speech). */
export function analysisPlan(ctx: Ctx, tier: TierCfg, n: number, mode: Mode, seed: number, pos?: string): Plan {
  const rng = new Rng(seed);
  return makePlan(ctx, specFor(ctx, tier, n, mode), rng, new History(), n, mode, rng.int(n), null, pos);
}

/** One plan per part of speech of a word mode, else one plan. */
export function analysisPlans(ctx: Ctx, tier: TierCfg, n: number, mode: Mode, seed: number): Plan[] {
  return posChoices(ctx, mode).map((pos) => analysisPlan(ctx, tier, n, mode, seed, pos));
}

const TRIES = 10;

/** The families that could serve a combination at all: introduced by the tier, enabled, supported by the mode. */
export function comboFamilies(ctx: Ctx, tier: TierCfg, n: number, mode: Mode): FamilyId[] {
  return tier.families.filter((f) => familyEnabled(ctx.ix, f) && REALISERS[f].supports(mode, ctx.ix) && !(f === "conditional" && n < 6));
}

/** Whether the family's realiser can build a draft at all for this combination (data only: no verification). A word mode needs one part of speech that works. */
export function plausible(ctx: Ctx, tier: TierCfg, family: FamilyId, n: number, mode: Mode): boolean {
  if (family === "conditional" && n < 6) return false;
  for (const pos of posChoices(ctx, mode)) {
    for (let i = 0; i < TRIES; i++) {
      const plan = analysisPlan(ctx, tier, n, mode, seedOf("plausible", family, tier.id, n, mode, i), pos);
      const draft = REALISERS[family].pick(plan);
      if (draft) {
        const facet = ctx.facetById.get(draft.rule.facet);
        if (!facet || facet.minRank <= tier.rank) return true;
      }
    }
  }
  return false;
}

/** Why a family cannot work for a combination: code, path, numbers and a concrete fix. */
export function diagnose(ctx: Ctx, tier: TierCfg, family: FamilyId, n: number, mode: Mode): Diagnosis {
  const plans = posChoices(ctx, mode).map((pos) => analysisPlan(ctx, tier, n, mode, seedOf("diagnose", family, tier.id, n, mode), pos));
  // a word mode ranges over the parts of speech: the one with the most words is the one closest to working
  const plan = plans.reduce((best, p) => (unitPool(p).length > unitPool(best).length ? p : best), plans[0] as Plan);
  if (!plan) return { code: "REL_WORDS_NONE", path: "pictograms", measured: 0, required: n, fix: "Add word glyphs (pictograms with `word: { pos }`) and switch the word modes on with policy.words." };
  const ix = ctx.ix;
  switch (family) {
    case "identity": {
      const path = plan.unitKind === "pictogram" ? "pictograms" : plan.unitKind === "shape" ? "shapes" : "colours";
      if (plan.unitKind === "swatch") return { code: "REL_IDENTITY_TOO_FEW", path, measured: colourClique(plan, 2) ? 2 : 1, required: 2, fix: "Add at least two palette colours that may be used together." };
      const k = unitsPerOption(plan);
      return { code: "REL_IDENTITY_TOO_FEW", path, measured: unitPool(plan).length, required: k + 1, fix: `Add glyphs usable in this mode: an option shows ${k} of them, and the odd option needs one more to differ in.` };
    }
    case "single_attribute":
      return { code: "REL_ATTRIBUTE_VARIETY", path: plan.unitKind === "pictogram" ? "pictograms" : plan.unitKind === "shape" ? "shapes" : "colours", measured: plan.unitKind === "swatch" ? 0 : unitPool(plan).length, required: n, fix: `Add glyphs (or palette colours that may be used together) until ${n} options can differ in something other than the tested attribute.` };
    case "count": {
      const rep = unitPool(plan).filter((g) => ix.pictos[ix.pIdx.get(g) as number]?.repeatable !== false).length;
      const [lo, hi] = unitRange(plan);
      return { code: "REL_COUNT_NO_REPEATABLE", path: "pictograms", measured: { repeatable: rep, counts: hi - lo + 1 }, required: { repeatable: n, counts: 2 }, fix: `Mark at least ${n} glyphs as repeatable, and give the tier an element range of at least two counts.` };
    }
    case "category":
    case "finer_category": {
      const finer = family === "finer_category";
      const with_ = categoryCandidates(plan, finer);
      let best = 0;
      let bestName = "concepts";
      ix.members.forEach((m, k) => {
        if ((ix.depth[k] as number) >= 1 && m.length > best) {
          best = m.length;
          bestName = `concepts.${ix.kIds[k]}`;
        }
      });
      if (with_.length === 0 && best >= n - 1) return { code: finer ? "REL_FINER_NO_PARENT" : "REL_NO_OUTSIDER", path: bestName, measured: 0, required: 1, fix: finer ? "Give a parent concept two or more child concepts, one with enough members." : "State at least one item that is known to be outside the concept (declare sibling concepts disjoint)." };
      return { code: "REL_CONCEPT_TOO_SMALL", path: bestName, measured: best, required: { [n]: n - 1 }, fix: `Add ${Math.max(1, n - 1 - best)} pictogram${n - 1 - best > 1 ? "s" : ""} to ${bestName.slice(9)} (a concept needs n - 1 = ${n - 1} members for ${n} options), or cap this concept at ${best + 1} options.` };
    }
    case "relation": {
      const cands = relationCandidates(plan);
      const best = Math.max(0, ...cands.map((c) => c.trues.length));
      const falses = Math.max(0, ...cands.filter((c) => c.trues.length >= n - 1).map((c) => c.falses.length));
      return { code: "REL_RELATION_TOO_FEW", path: "facts", measured: { true: best, false: falses }, required: { true: n - 1, false: 1 }, fix: `State the fact as true for at least ${n - 1} pictograms and explicitly false (or make the relation closed-world) for at least one.` };
    }
    case "number_property":
      return { code: "REL_NUMBER_NO_OUTCOMES", path: "shapes", measured: shapePool(plan).length, required: "shapes with both odd and even side counts, or glyphs that can be repeated", fix: "Add shapes with odd and even numbers of sides, or mark glyphs as repeatable." };
    case "within_option_match": {
      const usable = matchKinds(plan).filter((k) => tier.rank >= 6 || k === "colour" || k === "shape");
      const path = plan.hasP && !plan.hasS ? "pictograms" : "shapes";
      if (usable.length === 0) return { code: "REL_MATCH_NO_PAIR", path, measured: 0, required: 1, fix: `Same-facet matches (inner and outer colour or shape) need shapes; matches of a pictogram with its natural colour first appear at T6. Use a mode with shapes or a tier from T6 on.` };
      const natural = pictoPool(plan, { recolourable: true }).filter((i) => ix.pictos[i].natural_colours.length > 0).length;
      if (usable.length === 1 && usable[0] === "natural") return { code: "REL_MATCH_NO_PAIR", path: "pictograms", measured: natural, required: n, fix: `Give at least ${n} pictograms a natural colour and make them recolourable.` };
      return { code: "REL_MATCH_NO_PAIR", path: "shapes", measured: shapePool(plan, { symmetric: true }).length, required: 3, fix: "Add at least three shapes with a mirror axis (and enough palette colours that may be used together)." };
    }
    case "symmetry_regions": {
      const k = unitsPerOption(plan);
      const path = plan.unitKind === "pictogram" ? "pictograms" : "shapes";
      return { code: "REL_SYMMETRY_ONE_SIDED", path, measured: { symmetric: unitPool(plan, { symmetric: true }).length, one_sided: unitPool(plan, { chiral: true }).length }, required: { symmetric: k, one_sided: k }, fix: `Add glyphs both with and without a mirror axis: at least ${k} of each kind that this mode can show.` };
    }
    case "turn_mirror":
      return { code: "REL_TURN_NO_ASYMMETRIC", path: plan.unitKind === "shape" ? "shapes" : "pictograms", measured: unitPool(plan, { chiral: true }).length, required: n, fix: `Add at least ${n} glyphs with rotation order 1 and no mirror axis.` };
    case "conditional":
      return { code: "REL_CONDITIONAL_FACETS", path: "colours", measured: n, required: "6 or more options and two independent facets with two or more values", fix: "Offer at least two attributes (colours, sizes, fills, turns) with two values each, and request 6 or more options." };
  }
}

// ---- capacity ---------------------------------------------------------------------------------------------------------------

const CAP_LIMIT = 1e12;

/**
 * A lower estimate of the distinct puzzles one family can build for a combination, ignoring option order and noise. A word mode adds up
 * the parts of speech: a puzzle's words share one, so the puzzles of different parts of speech are different puzzles.
 */
export function familyCapacity(ctx: Ctx, tier: TierCfg, family: FamilyId, n: number, mode: Mode): number {
  let sum = 0;
  for (const plan of analysisPlans(ctx, tier, n, mode, 1)) sum += planCapacity(ctx, plan, family, n);
  return Math.min(CAP_LIMIT, sum);
}

function planCapacity(ctx: Ctx, plan: Plan, family: FamilyId, n: number): number {
  const ix = ctx.ix;
  const cap = (x: number): number => Math.min(CAP_LIMIT, x);
  const poolSize = plan.unitKind === "swatch" ? ix.cIds.length : unitPool(plan).length;
  switch (family) {
    case "identity":
      return identityCapacity(plan.unitKind === "swatch" ? ix.cIds.length : poolSize);
    case "single_attribute": {
      const values = plan.hasW ? ix.cIds.length : (plan.hasC ? ix.cIds.length : 0) + (plan.hasS ? ix.sIds.length : 0) + 3 + 3 + TURNS.length - 1;
      return cap(values * (values - 1) * binom(poolSize, n));
    }
    case "count": {
      const [lo, hi] = unitRange(plan);
      const c = hi - lo + 1;
      return cap(c * (c - 1) * binom(poolSize, n));
    }
    case "category":
    case "finer_category": {
      let sum = 0;
      for (const c of categoryCandidates(plan, family === "finer_category")) sum += categoryCapacity(c.members.length, c.odds.length, n);
      return cap(sum);
    }
    case "relation": {
      let sum = 0;
      for (const c of relationCandidates(plan)) sum += categoryCapacity(c.trues.length, c.falses.length, n);
      return cap(sum);
    }
    case "number_property":
      return cap(2 * binom(Math.max(poolSize, ix.sIds.length), n));
    case "within_option_match":
      return cap(binom(Math.max(poolSize, ix.sIds.length), n) * Math.max(1, ix.cIds.length));
    case "symmetry_regions":
      return cap(binom(Math.max(poolSize, 1), n - 1) * Math.max(1, ix.shapes.length));
    case "turn_mirror":
      return cap(binom(poolSize, n) * TURNS.length);
    case "conditional":
      return cap(binom(poolSize, n) * binom(n, 3) * 6);
  }
}

/** Product of the value counts of the noise facets the tier asks for at least: more noise, more distinct puzzles. */
export function noiseFactor(ctx: Ctx, tier: TierCfg, mode: Mode, n: number): number {
  const plan = analysisPlan(ctx, tier, n, mode, 3);
  const sizes: number[] = [3];
  if (plan.hasC && !plan.colourFree) sizes.push(ctx.ix.cIds.length);
  if (plan.unitKind !== "pictogram") sizes.push(3);
  sizes.push(TURNS.length);
  sizes.sort((a, b) => b - a);
  let f = 1;
  for (let i = 0; i < Math.min(tierFor(tier, mode).noise[0], sizes.length); i++) f *= sizes[i] as number;
  return f;
}

export function comboLabel(c: Combo): string {
  return `${c.tier}/${c.options}/${c.mode}`;
}

