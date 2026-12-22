/**
 * The generation pipeline (spec steps 2-10) for one puzzle.
 *
 * Build from a chosen rule, then test the finished options as if the rule had never been seen: the independent verifier decides.
 * A failure in steps 6-9 triggers a targeted repair (re-draw the noise facet or the glyphs behind the offending argument); after
 * 50 repairs the engine restarts from step 2, after 20 restarts it gives up with the most frequent rejection reason. It never
 * loosens a rule: thresholds, margins and bands are the configured ones.
 */
import { difficulty, type DifficultyInput } from "../difficulty";
import { FALSE, TRUE, colourUsable } from "../index-dict";
import { Rng, seedOf } from "../prng";
import { canonScene, coloursUsed, detailLegible, elementCount, elementExtent, sceneToJson, wordExtent, type CScene } from "../scene";
import { keyOf, type Ctx, type Rule } from "../rules";
import { countRivals, decide, verifyScenes, type Decision, type Verification } from "../verify";
import { canonicalJson, sha256 } from "../sha256";
import { fingerprintOf } from "../fingerprint";
import type { TierCfg } from "../tiers";
import type { BannedRule, FamilyId, Mode, Puzzle, RuleJson, WeakRivals } from "../types";
import { ENGINE_VERSION, MAX_WORD_UNITS } from "../types";
import { buildScenes, cloneSpec, FAMILY_COST, legibleAt, planningWindow, rawScenes, usedColours } from "./kit";
import { priced, tierFor } from "../tiers";
import { sceneProblems } from "../scene";
import { applyNoise, availableNoise, clearNoise, NOISE_FACETS } from "./noise";
import { REALISERS } from "./realisers";
import { History, type Draft, type NoiseId, type Plan, type Spec } from "./types";
import { glyphsCompatible } from "./kit";

export const REPAIR_BUDGET = 50;
export const RESTART_BUDGET = 20;

export interface GenSpec {
  tier: TierCfg;
  options: number[];
  modes: (n: number) => Mode[];
  families: (n: number, mode: Mode) => FamilyId[];
  weakRivals: WeakRivals;
  locale: string;
  exclude: ReadonlySet<string>;
  colourFree: boolean;
  /** Identifies the dictionary in the puzzle's provenance. */
  dictionaryId: string;
  /** Restart budget; the specification's 20 unless a quick screening asks for fewer. */
  restarts?: number;
}

export class Rejections {
  readonly counts = new Map<string, number>();
  total = 0;
  excludedHits = 0;

  add(reason: string): void {
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
    this.total++;
  }

  /** Rejections by reason and offending facet, for diagnosis. */
  readonly detail = new Map<string, number>();

  addDetail(key: string): void {
    this.detail.set(key, (this.detail.get(key) ?? 0) + 1);
  }

  top(): string | undefined {
    let best: string | undefined;
    let n = 0;
    for (const [r, c] of this.counts) {
      if (c > n || (c === n && best !== undefined && r < best)) {
        best = r;
        n = c;
      }
    }
    return best;
  }
}

function isBanned(banned: readonly BannedRule[], draft: Draft): boolean {
  return banned.some((b) => (b.family === undefined || b.family === draft.family || b.family === draft.rule.family) && (b.facet === undefined || b.facet === draft.rule.facet) && (b.value === undefined || String(b.value) === draft.rule.value));
}

function modeFlags(mode: Mode): { hasP: boolean; hasC: boolean; hasS: boolean; hasW: boolean } {
  return { hasP: mode.includes("P"), hasC: mode.includes("C"), hasS: mode.includes("S"), hasW: mode.includes("W") };
}

function costRange(ctx: Ctx, family: FamilyId): [number, number] {
  const [lo, hi] = FAMILY_COST[family];
  return [priced(ctx.ix.dict, family, lo), priced(ctx.ix.dict, family, hi)];
}

/** Elements per option the tier allows and the units can legibly be drawn at (medium size). Words: lines of text, at most MAX_WORD_UNITS. */
function elementBounds(tier: TierCfg, mode: Mode): [number, number] {
  const { hasP, hasS, hasW } = modeFlags(mode);
  const framed = hasP && hasS;
  const kind = hasW ? "word" : hasP ? "pictogram" : hasS ? "shape" : "swatch";
  let maxE = Math.min(tier.elements[1], hasW ? MAX_WORD_UNITS : 9);
  while (maxE > 1 && !legibleAt(kind, maxE - (framed ? 1 : 0), framed, "medium")) maxE--;
  return [Math.max(tier.elements[0], framed ? 2 : 1), maxE];
}

/** Whether a family can still reach the tier's difficulty band with this option count and mode. */
function reachable(ctx: Ctx, spec: GenSpec, family: FamilyId, n: number, mode: Mode): boolean {
  const tier = tierFor(spec.tier, mode);
  const [minE, maxE] = elementBounds(tier, mode);
  if (maxE < minE) return false;
  return planningWindow(tier, family, costRange(ctx, family), n, minE, maxE).elements.length > 0;
}

/** `pos`: the part of speech of a word mode (default: drawn at random, spread by history). */
export function makePlan(ctx: Ctx, spec: GenSpec, rng: Rng, history: History, n: number, mode: Mode, odd: number, family: FamilyId | null = null, pos?: string): Plan {
  const { hasP, hasC, hasS, hasW } = modeFlags(mode);
  const ix = ctx.ix;
  const tier = tierFor(spec.tier, mode);
  const framed = hasP && hasS;
  const [minE, maxE] = elementBounds(tier, mode);
  let elements = maxE >= minE ? rng.range(minE, maxE) : minE;
  let dRange: [number, number] = [0, 1];
  if (family && maxE >= minE) {
    const win = planningWindow(tier, family, costRange(ctx, family), n, minE, maxE);
    if (win.elements.length > 0) {
      // prefer element counts that leave the widest range of distances
      const widths = win.elements.map((e) => win.distance(e)[1] - win.distance(e)[0] + 0.05);
      elements = win.elements[rng.weighted(widths)] as number;
      dRange = win.distance(elements);
    }
  }
  const plan: Plan = {
    ctx,
    ix,
    tier,
    mode,
    n,
    odd,
    hasP,
    hasC,
    hasS,
    hasW,
    pos: null,
    framed,
    dRange,
    neutral: family !== null && FAMILY_COST[family][0] >= 4,
    colourFree: spec.colourFree,
    unitKind: hasP || hasW ? "pictogram" : hasS ? "shape" : "swatch",
    rng,
    history,
    elements,
    styleSeed: rng.int(1 << 20),
    baseColour: hasC ? rng.pick(ix.cIds) : null,
  };
  if (hasW) plan.pos = pos ?? (ix.wordPos.length > 0 ? rng.pickWeighted(ix.wordPos, (p) => history.weight("pos", p)) : null);
  return plan;
}

// ---- scene checks (step 5) ----------------------------------------------------------------------------------------------------

function checkScenes(plan: Plan, family: FamilyId, scenes: readonly CScene[], spec: GenSpec): string | null {
  const ix = plan.ix;
  const [lo, hi] = plan.tier.elements;
  const glyphs = new Set<string>();
  const colours = new Set<string>();
  let explicit = false;
  for (const s of scenes) {
    const count = elementCount(s);
    if (count < lo || count > hi) return "scene:element_count";
    const units = s.arrangement === "nested" ? s.els.length - 1 : s.els.length;
    for (const e of s.els) {
      glyphs.add(e.glyph);
      if (e.kind === "pictogram" && ix.pictos[e.gi].familiarity < plan.tier.min_familiarity) return "scene:familiarity";
      if (e.colour !== null) explicit = true;
      const frame = s.arrangement === "nested" && e === s.els[0];
      const extent = e.word ? wordExtent(units, e.size) : elementExtent(s.arrangement, frame ? 1 : units, e.size) * (frame ? 1 : s.arrangement === "nested" ? 0.85 : 1);
      if (!detailLegible(e.word ? "word" : e.kind, extent)) return "scene:illegible_size";
    }
    for (const c of coloursUsed(ix, s)) colours.add(c);
  }
  const list = [...glyphs];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (!glyphsCompatible(ix, list[i] as string, list[j] as string)) return "scene:excluded_pair";
  if (explicit) {
    const cl = [...colours];
    for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) if (!colourUsable(ix, cl[i] as string, cl[j] as string)) return "scene:colours_too_close";
  }
  if (family !== "identity") {
    const keys = new Set(scenes.map((s) => s.key));
    if (keys.size < scenes.length) return "identical_options";
  }
  void spec;
  return null;
}

// ---- difficulty planning ---------------------------------------------------------------------------------------------------

interface Knowledge {
  needs: boolean;
  familiarity: number | null;
}

function knowledgeOf(ctx: Ctx, rule: Rule, scenes: readonly CScene[]): Knowledge {
  const facet = ctx.facetById.get(rule.facet);
  const needs = facet?.knowledge ?? false;
  if (!needs) return { needs, familiarity: null };
  let low = 1;
  for (const s of scenes) for (const e of s.els) if (e.kind === "pictogram") low = Math.min(low, ctx.ix.pictos[e.gi].familiarity);
  return { needs, familiarity: low };
}

function meanElements(scenes: readonly CScene[]): number {
  let sum = 0;
  for (const s of scenes) sum += elementCount(s);
  return sum / scenes.length;
}

function ruleFamily(ctx: Ctx, rule: Rule) {
  return ctx.familyById.get(rule.family) as NonNullable<ReturnType<Ctx["familyById"]["get"]>>;
}

function difficultyInput(plan: Plan, draft: Draft, scenes: readonly CScene[], cost: number, noise: number): DifficultyInput {
  const ctx = plan.ctx;
  const fam = ruleFamily(ctx, draft.rule);
  const odd = scenes[plan.odd] as CScene;
  const others = scenes.filter((_, i) => i !== plan.odd);
  return {
    cost,
    noiseFacets: noise,
    distance: fam.subtlety(draft.rule, ctx, odd, others),
    elements: meanElements(scenes),
    familiarity: knowledgeOf(ctx, draft.rule, scenes).familiarity,
    options: plan.n,
  };
}

// ---- the loop -------------------------------------------------------------------------------------------------------------------

export interface Outcome {
  puzzle?: Puzzle;
  /** Set when every candidate that passed all tests was already in `exclude`. */
  pool: boolean;
}

/** Applies the planted rule's value when the rule names a whole picture (identity, turn). */
function fixRuleValue(ctx: Ctx, draft: Draft, scenes: readonly CScene[], odd: number): void {
  if (draft.rule.value !== "") return;
  const facet = ctx.facetById.get(draft.rule.facet);
  const other = scenes[(odd + 1) % scenes.length] as CScene;
  if (facet) draft.rule = { ...draft.rule, value: keyOf(facet, other, ctx.ix) ?? "" };
}

function findPlanted(v: Verification, rule: Rule, odd: number): boolean {
  // the planted rule is the answer's argument: a strong one (a conditional rule only as a conditional one)
  return v.singled.some((s) => s.index === odd && s.rule.facet === rule.facet && (rule.family === "conditional" ? s.strength === "conditional" : s.strength === "strong" && s.rule.value === rule.value));
}

/** Position planner of a batch: tells which position the answer should take next for n options. */
export interface OddPlanner {
  peek(n: number): number;
}

export function generateOne(ctx: Ctx, spec: GenSpec, seed: number, history: History, planner: OddPlanner | null, rej: Rejections): Outcome {
  const ix = ctx.ix;
  let pool = false;
  for (let restart = 0; restart < (spec.restarts ?? RESTART_BUDGET); restart++) {
    const rng = new Rng(seedOf(seed, restart, "plan"));
    const n = rng.pick(spec.options);
    const modes = spec.modes(n);
    if (modes.length === 0) {
      rej.add("no_mode");
      continue;
    }
    const mode = rng.pick(modes);
    const fams = spec.families(n, mode).filter((f) => REALISERS[f].supports(mode, ix) && reachable(ctx, spec, f, n, mode));
    if (fams.length === 0) {
      rej.add("no_family");
      continue;
    }
    const family = rng.pickWeighted(fams, (f) => history.weight("family", f));
    const odd = planner ? planner.peek(n) : rng.int(n);
    const plan = makePlan(ctx, spec, rng, history, n, mode, odd, family);
    let draft = REALISERS[family].pick(plan);
    if (!draft && plan.hasW) {
      // another part of speech may have what this family needs
      for (const pos of rng.shuffled(ix.wordPos.filter((p) => p !== plan.pos))) {
        plan.pos = pos;
        draft = REALISERS[family].pick(plan);
        if (draft) break;
      }
    }
    if (!draft) {
      rej.add(`no_rule:${family}`);
      continue;
    }
    if (isBanned(ix.dict.policy?.banned_rules ?? [], draft)) {
      rej.add("rule_banned");
      continue;
    }
    const facet = ctx.facetById.get(draft.rule.facet);
    if (facet && facet.minRank > spec.tier.rank) {
      rej.add("rule_above_tier");
      continue;
    }
    const result = repairLoop(ctx, spec, plan, draft, rej);
    if (result === "pool") {
      pool = true;
      continue;
    }
    if (result) {
      history.note("family", draft.family);
      if (plan.hasW && plan.pos !== null) history.note("pos", plan.pos);
      history.note("rule", `${draft.rule.facet}=${draft.rule.value}`);
      for (const s of result.scenes) for (const e of s.els) history.note("item", e.glyph);
      history.decay();
      return { puzzle: packagePuzzle(ctx, spec, seed, plan, draft, result), pool };
    }
  }
  return { pool };
}

interface Accepted {
  scenes: CScene[];
  decision: Decision;
  verification: Verification;
  difficulty: number;
  fingerprint: string;
}

function repairLoop(ctx: Ctx, spec: GenSpec, plan: Plan, draft: Draft, rej: Rejections): Accepted | "pool" | null {
  const specs = draft.specs;
  const rng = plan.rng;
  let noiseIds: NoiseId[] | null = null;
  let sawExcluded = false;
  const tier = plan.tier;
  const sceneFamily = draft.family;
  // rules that name a whole picture (identity, turn) take their value from the finished options
  const dynamicValue = draft.rule.value === "";

  const planNoise = (): string | null => {
    for (const s of specs) s.noise = Object.fromEntries(Object.entries(s.noise).filter(([k]) => draft.locked !== "all" && draft.locked.has(k as NoiseId)));
    const scenes0 = buildScenes(plan, specs);
    if (!scenes0) return "scene:unknown_glyph";
    const fam = ruleFamily(ctx, draft.rule);
    fixRuleValue(ctx, draft, scenes0, plan.odd);
    const cost = fam.cost(draft.rule, ctx, scenes0[plan.odd]);
    const every = availableNoise(plan, specs, draft.locked);
    const avail = every.filter((id) => id !== "count");
    const lo = draft.locked === "all" ? 0 : tier.noise[0];
    const hi = draft.locked === "all" ? 0 : Math.min(tier.noise[1], every.length);
    if (lo > hi) return "noise_unavailable";
    const order = rng.shuffled(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));
    let reason = "difficulty_unreachable";
    for (const N of order) {
      const d = difficulty(difficultyInput(plan, draft, scenes0, cost, N));
      if (d < tier.band[0]) reason = "difficulty_low";
      else if (d > tier.band[1]) reason = "difficulty_high";
      else {
        // the count facet changes the size of the options, so it is only used when the others do not suffice
        const chosen = N <= avail.length ? rng.sample(avail, N) : [...avail, ...every.filter((id) => id === "count")];
        let ok = true;
        for (const id of chosen) if (!applyNoise(plan, specs, id)) ok = false;
        if (!ok) {
          for (const id of chosen) clearNoise(specs, id);
          reason = "noise_unavailable";
          continue;
        }
        noiseIds = chosen;
        return null;
      }
    }
    return reason;
  };

  const redrawNoise = (ids: NoiseId[]): boolean => {
    let any = false;
    for (const id of ids) {
      clearNoise(specs, id);
      if (applyNoise(plan, specs, id)) any = true;
    }
    return any;
  };

  // repair a rejection: returns false when nothing could be changed
  const repair = (reason: string, rival: { index: number; facet: string } | null): boolean => {
    if (reason === "difficulty_low" || reason === "difficulty_high" || reason === "noise_unavailable") return false;
    if (rival) {
      // a conditional rival names two facets: shuffle the noise behind either of them
      const named = rival.facet.startsWith("cond") ? [rival.facet.split("\u0000")[1], rival.facet.split("\u0000")[3]] : [rival.facet];
      const hit = (noiseIds ?? []).filter((id) => NOISE_FACETS[id].some((f) => named.includes(f)));
      if (hit.length > 0) return redrawNoise(rng.bool(0.5) ? hit : [rng.pick(hit)]);
    }
    const idx = rival && rival.index >= 0 && rival.index !== plan.odd ? rival.index : null;
    if (draft.redraw(idx)) return true;
    return false;
  };

  let diffFails = 0;
  let snapshot: Spec[] | null = null;
  let snapshotRivals = Infinity;
  let repairs = 0;
  let needPlan = true;
  while (repairs <= REPAIR_BUDGET) {
    if (needPlan) {
      const why = planNoise();
      if (why) {
        rej.add(why);
        if (why.startsWith("difficulty") && ++diffFails < 4) {
          // another odd option may be nearer or farther from the others and land in the band
          if (!draft.redraw(plan.odd) && !draft.redraw(null)) return null;
          repairs += 2;
          continue;
        }
        return null;
      }
      needPlan = false;
    }
    const scenes = buildScenes(plan, specs);
    if (!scenes) return null;
    if (dynamicValue) {
      draft.rule = { ...draft.rule, value: "" };
      fixRuleValue(ctx, draft, scenes, plan.odd);
    }
    const bad = checkScenes(plan, sceneFamily, scenes, spec);
    const problems = bad === null ? rawScenes(plan, specs).flatMap((s) => sceneProblems(plan.ix, s)) : [];
    if (bad !== null || problems.length > 0) {
      const reason = bad ?? `scene:${problems[0]}`;
      rej.add(reason);
      repairs++;
      if (reason === "scene:illegible_size" || reason === "scene:element_count") return null;
      if (!repair(reason, null)) return null;
      continue;
    }
    const v = verifyScenes(ctx, scenes);
    const decideOpts = { margin: tier.margin, weakRivals: spec.weakRivals, intended: plan.odd };
    const d = decide(v, decideOpts);
    if (!d.accepted) {
      const reason = d.reason ?? "rejected";
      // hill climbing: a repair that left more rivals than before is taken back
      const rivals = d.answer === undefined ? 99 : countRivals(v, d.answer, decideOpts);
      if (snapshot && rivals > snapshotRivals) {
        for (let i = 0; i < specs.length; i++) specs[i] = snapshot[i] as Spec;
        rej.add("repair_reverted");
      } else snapshotRivals = rivals;
      snapshot = specs.map(cloneSpec);
      rej.add(reason);
      repairs++;
      const rival = d.rival ? { index: d.rival.index, facet: d.rival.rule.facet } : null;
      if (rival) rej.addDetail(`${reason}@${rival.facet}`);
      if (!repair(reason, rival)) return null;
      if (reason === "conditional_rival" && rival) {
        // the facets named by the conditional rule are the ones to shuffle
        needPlan = false;
      }
      continue;
    }
    // planted rule is found, and nothing cheaper reaches the same answer (from tier 3)
    if (!findPlanted(v, draft.rule, plan.odd)) {
      rej.add("planted_missing");
      repairs++;
      if (!draft.redraw(null)) return null;
      continue;
    }
    const fam = ruleFamily(ctx, draft.rule);
    const planted = fam.cost(draft.rule, ctx, scenes[plan.odd]);
    if (tier.rank >= 3 && (d.answerCost as number) < planted - 1e-9) {
      rej.add("cheaper_route");
      if (d.winning) rej.addDetail(`cheaper_route@${d.winning.rule.facet}`);
      repairs++;
      const win = d.winning;
      if (!repair("cheaper_route", win ? { index: -1, facet: win.rule.facet } : null)) return null;
      continue;
    }
    const D = difficulty(difficultyInput(plan, draft, scenes, d.answerCost as number, (noiseIds ?? []).length));
    if (D < tier.band[0] || D > tier.band[1]) {
      rej.add(D < tier.band[0] ? "difficulty_low" : "difficulty_high");
      repairs += 2;
      if (++diffFails >= 4) return null;
      if (!draft.redraw(plan.odd) && !draft.redraw(null)) return null;
      needPlan = true;
      continue;
    }
    const fingerprint = fingerprintOf(scenes);
    if (spec.exclude.has(fingerprint)) {
      rej.add("excluded");
      sawExcluded = true;
      rej.excludedHits++;
      repairs++;
      if (!draft.redraw(null)) return sawExcluded ? "pool" : null;
      continue;
    }
    return { scenes, decision: d, verification: v, difficulty: D, fingerprint };
  }
  void sawExcluded;
  return null;
}

function packagePuzzle(ctx: Ctx, spec: GenSpec, seed: number, plan: Plan, draft: Draft, a: Accepted): Puzzle {
  const fam = ruleFamily(ctx, draft.rule);
  const odd = a.scenes[plan.odd] as CScene;
  const win = a.decision.winning as NonNullable<Decision["winning"]>;
  const winFam = ruleFamily(ctx, win.rule);
  const ruleJson: RuleJson = { family: draft.family, ...fam.describe(draft.rule, ctx) };
  const winJson: RuleJson = { family: win.rule.family, ...winFam.describe(win.rule, ctx) };
  const label = ctx.ix.dict.meta.id;
  return {
    id: `p_${sha256(`${seed}|${a.fingerprint}`).slice(0, 8)}`,
    tier: spec.tier.id,
    mode: plan.mode,
    option_count: plan.n,
    options: a.scenes.map(sceneToJson),
    answer_index: plan.odd,
    rule: ruleJson,
    explanation: fam.explain(draft.rule, ctx, odd, spec.locale),
    difficulty: a.difficulty,
    certificate: {
      unique: true,
      rules_tested: a.verification.rulesTested,
      answer_cost: a.decision.answerCost as number,
      closest_rival: a.decision.closestRival ?? null,
      winning_rule: winJson,
      verifier: a.verification.verifier,
    },
    fingerprint: a.fingerprint,
    provenance: { dictionary: `${label}@${ctx.ix.dict.meta.version}`, engine: ENGINE_VERSION, seed },
  };
}

void FALSE;
void TRUE;
void canonicalJson;
void canonScene;
void usedColours;
void cloneSpec;
