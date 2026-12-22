/**
 * Dictionary validation: the eight checks in order, the readiness of every combination of tier x option count x mode, and the
 * probe that has the last word.
 */
import { buildCtx } from "../families/index";
import { generateOne, Rejections } from "../generate/engine";
import { History } from "../generate/types";
import { colourDistance, cvdDistance, colourPairOk } from "../colour";
import { buildIndex, FALSE, TRUE, UNKNOWN, type Index } from "../index-dict";
import { effectiveNumber, nmi } from "../measures";
import { measureSymmetry } from "../outline";
import { seedOf } from "../prng";
import type { Ctx } from "../rules";
import { effectiveTiers, DEFAULT_TIERS, type TierCfg } from "../tiers";
import type { CheckOutcome, Combination, Dictionary, FamilyId, Mode, ProbeResult, ValidateOptions, ValidationReport } from "../types";
import { ALL_MODES, ENGINE_VERSION, OPTION_COUNTS, WORD_MODES } from "../types";
import { comboFamilies, diagnose, familyCapacity, noiseFactor, plausible, specFor } from "./analysis";
import { checkLogic, checkReferences } from "./consistency";
import { buildCombination, comboId, Findings, type Combo } from "./findings";
import { checkStructure } from "./structure";

export interface ValidationOutcome {
  report: ValidationReport;
  dict: Dictionary | null;
  ctx: Ctx | null;
  combos: Map<string, Combination>;
}

function defaultAssetExists(asset: string): boolean {
  return asset.length > 0 && !/\s/.test(asset);
}

/** Every combination of the scope. The word modes are part of it when the dictionary switches them on, or when the scope asks for one by name (then it reports why it is blocked). */
function scopeCombos(tierIds: string[], opts: ValidateOptions, wordsOn: boolean): Combo[] {
  const s = opts.scope ?? {};
  const out: Combo[] = [];
  for (const tier of tierIds) {
    if (s.tiers && !s.tiers.includes(tier)) continue;
    for (const options of OPTION_COUNTS) {
      if (s.options && !s.options.includes(options)) continue;
      for (const mode of ALL_MODES) {
        if (s.modes ? !s.modes.includes(mode) : WORD_MODES.includes(mode) && !wordsOn) continue;
        out.push({ tier, options, mode });
      }
    }
  }
  return out;
}

function emptyReport(id: string, checks: CheckOutcome[], findings: ValidationReport["findings"], combos: Combo[]): ValidationReport {
  return {
    dictionary: id,
    engine: ENGINE_VERSION,
    valid: false,
    checks,
    findings,
    combinations: combos.map((c) => ({ tier: c.tier, options: c.options, mode: c.mode, status: "Blocked" as const, findings: findings.map((_, i) => i), families: [], capacity: 0 })),
    summary: { ready: 0, limited: 0, blocked: combos.length },
  };
}

const CHECKS = ["structure", "references", "logic", "completeness", "perception", "relationships", "diversity", "probe"];

export function runValidation(raw: unknown, opts: ValidateOptions = {}): ValidationOutcome {
  // tier ids: from the dictionary's policy when it is readable, else the defaults
  let tierIds = Object.keys(DEFAULT_TIERS);
  const probe = typeof raw === "object" && raw !== null ? raw : null;
  const policyTiers = probe && "policy" in probe && typeof probe.policy === "object" && probe.policy !== null && "tiers" in probe.policy && typeof probe.policy.tiers === "object" && probe.policy.tiers !== null ? Object.keys(probe.policy.tiers) : [];
  tierIds = [...new Set([...tierIds, ...policyTiers])];
  const policy = probe && "policy" in probe && typeof probe.policy === "object" && probe.policy !== null ? probe.policy : null;
  const combos = scopeCombos(tierIds, opts, policy !== null && "words" in policy && Boolean(policy.words));
  const f = new Findings(combos);
  const checks: CheckOutcome[] = CHECKS.map((name) => ({ name, ran: false, passed: false }));
  const mark = (i: number, passed: boolean): void => {
    (checks[i] as CheckOutcome).ran = true;
    (checks[i] as CheckOutcome).passed = passed;
  };
  const id = (() => {
    const m = probe && "meta" in probe && typeof probe.meta === "object" && probe.meta !== null ? probe.meta : null;
    return m && "id" in m && "version" in m ? `${String(m.id)}@${String(m.version)}` : "unknown@0";
  })();
  const stop = (): ValidationOutcome => {
    const { findings } = f.finish();
    return { report: emptyReport(id, checks, findings, combos), dict: null, ctx: null, combos: new Map() };
  };

  // 1-3: each stops validation on failure
  const s1 = checkStructure(raw, f);
  mark(0, s1);
  if (!s1) return stop();
  const dict = raw as Dictionary; // checked by checkStructure above: this is the validated boundary
  const s2 = checkReferences(dict, f, opts.assetExists ?? defaultAssetExists);
  mark(1, s2);
  if (!s2) return stop();
  const s3 = checkLogic(dict, f);
  mark(2, s3);
  if (!s3) return stop();

  const ix = buildIndex(dict);
  const ctx = buildCtx(ix);
  const tiersAll = ix.tiers;
  const tierOf = (id2: string): TierCfg => tiersAll.find((t) => t.id === id2) as TierCfg;

  completeness(ix, f, combos);
  mark(3, true);
  perception(ix, dict, f, combos);
  mark(4, true);
  const usable = relationships(ctx, f, combos, tierOf);
  mark(5, true);
  const capacities = diversity(ctx, f, combos, tierOf, usable);
  mark(6, true);

  // 8: the probe
  const results = new Map<string, ProbeResult & { families: FamilyId[] }>();
  if (!opts.skipProbe) probeAll(ctx, f, combos, tierOf, usable, results, opts.probeTrials);
  else
    for (const c of combos) if ((usable.get(comboId(c)) ?? []).length > 0) f.add({ code: "PROBE_SKIPPED", severity: "limiting", path: "$", measured: "not run", required: "the probe of 200 trial puzzles per combination", fix: "Run validation without skipProbe." }, [c]);
  mark(7, !opts.skipProbe);

  const { findings, ofCombo } = f.finish();
  const out = new Map<string, Combination>();
  const combinations: Combination[] = combos.map((c) => {
    const key = comboId(c);
    const r = results.get(key);
    const families = r ? r.families : (usable.get(key) ?? []);
    const probeResult: ProbeResult | undefined = r ? { trials: r.trials, succeeded: r.succeeded, distinct: r.distinct, max_reuse: r.max_reuse, top_rejection: r.top_rejection } : undefined;
    const comb = buildCombination(c, findings, ofCombo.get(key) ?? [], families, capacities.get(key) ?? 0, probeResult);
    out.set(key, comb);
    return comb;
  });
  const summary = { ready: 0, limited: 0, blocked: 0 };
  for (const c of combinations) summary[c.status === "Ready" ? "ready" : c.status === "Limited" ? "limited" : "blocked"]++;
  return { report: { dictionary: id, engine: ENGINE_VERSION, valid: true, checks, findings, combinations, summary }, dict, ctx, combos: out };
}

// ---- check 4: completeness ------------------------------------------------------------------------------------------------------

function completeness(ix: Index, f: Findings, combos: Combo[]): void {
  // pictures and words are separate pools: the picture modes read the pictograms without `word`, the word modes the words
  const words: number[] = [];
  const pictures: number[] = [];
  ix.pictos.forEach((p, i) => (p.word ? words : pictures).push(i));
  completenessOf(ix, f, pictures, combos.filter((c) => c.mode.includes("P")));
  completenessOf(ix, f, words, combos.filter((c) => c.mode.includes("W")));
}

function completenessOf(ix: Index, f: Findings, glyphs: readonly number[], modeCombos: Combo[]): void {
  const thr = ix.thr.completeness;
  const P = ix.pIds.length;
  if (glyphs.length === 0) return;
  const categoryCombos = modeCombos.filter((c) => (ix.tierById.get(c.tier)?.families ?? []).includes("category"));
  for (let k = -1; k < ix.kIds.length; k++) {
    if (k >= 0 && (ix.children[k] as number[]).length === 0 && ix.members[k]?.length === 0) continue;
    const unknown: string[] = [];
    for (const p of glyphs) if (ix.catKeys[(k + 1) * P + p] === null) unknown.push(ix.pIds[p] as string);
    const share = 1 - unknown.length / glyphs.length;
    if (share < thr) {
      const name = k < 0 ? "concepts" : ix.kIds[k];
      f.add(
        { code: "COMPL_CONCEPT_UNKNOWN", severity: "limiting", path: k < 0 ? "concepts" : `concepts.${name}`, measured: Math.round(share * 1000) / 1000, required: thr, fix: `State for ${unknown.slice(0, 4).join(", ")}${unknown.length > 4 ? ` and ${unknown.length - 4} more` : ""} whether they belong to ${name}'s child concepts (declare the child concepts disjoint, or give the items a concept).` },
        categoryCombos,
      );
    }
  }
  const relCombos = modeCombos.filter((c) => (ix.tierById.get(c.tier)?.families ?? []).includes("relation"));
  for (const r of ix.relations) {
    let known = 0;
    let total = 0;
    const missing: string[] = [];
    for (const p of glyphs) {
      if (ix.memb[p * ix.kIds.length + r.subject] !== TRUE) continue;
      r.objects.forEach((_, slot) => {
        total++;
        const t = r.truth[p * r.objects.length + slot];
        if (t === TRUE || t === FALSE) known++;
        else if (t === UNKNOWN && missing.length < 4) missing.push(`${ix.pIds[p]}`);
      });
    }
    if (total > 0 && known / total < thr) f.add({ code: "COMPL_RELATION_UNKNOWN", severity: "limiting", path: `relations.${r.id}`, measured: Math.round((known / total) * 1000) / 1000, required: thr, fix: `State the missing facts (for example for ${missing.join(", ")}) or make ${r.id} a closed-world relation.` }, relCombos);
  }
}

// ---- check 5: perception --------------------------------------------------------------------------------------------------------

function perception(ix: Index, dict: Dictionary, f: Findings, combos: Combo[]): void {
  const colourCombos = combos.filter((c) => c.mode.includes("C"));
  const ids = ix.cIds;
  const near: string[] = [];
  const cvd: string[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = (dict.colours as NonNullable<Dictionary["colours"]>)[ids[i] as string]!.hex;
      const b = (dict.colours as NonNullable<Dictionary["colours"]>)[ids[j] as string]!.hex;
      if (colourDistance(a, b) < ix.thr.colour_distance) near.push(`${ids[i]}/${ids[j]}`);
      else if (!colourPairOk(a, b, ix.thr.colour_distance, ix.thr.colour_distance_cvd)) cvd.push(`${ids[i]}/${ids[j]} (${cvdDistance(a, b).toFixed(1)})`);
    }
  }
  const pairs = (ids.length * (ids.length - 1)) / 2;
  // a failing pair is only kept apart (the generator never shows them together); it hurts when too few colours remain usable together
  let bestClique = 0;
  for (let start = 0; start < ids.length; start++) {
    const set = [start];
    for (let j = 0; j < ids.length; j++) if (j !== start && set.every((x) => ix.colourOk[x * ids.length + j] === 1)) set.push(j);
    bestClique = Math.max(bestClique, set.length);
  }
  const severity = bestClique < 2 ? "blocking" : bestClique < 5 ? "limiting" : "note";
  if (near.length > 0) f.add({ code: "PERC_COLOUR_TOO_CLOSE", severity, path: "colours", measured: { pairs: near.length, of: pairs, largest_usable_set: bestClique }, required: `CIEDE2000 distance of at least ${ix.thr.colour_distance}`, fix: `Move apart: ${near.slice(0, 4).join(", ")}. The generator already keeps these pairs out of the same puzzle.` }, colourCombos);
  if (cvd.length > 0) f.add({ code: "PERC_COLOUR_CVD", severity, path: "colours", measured: { pairs: cvd.length, of: pairs, largest_usable_set: bestClique }, required: `distance of at least ${ix.thr.colour_distance_cvd} under simulated red, green and blue colour blindness`, fix: `Move apart under colour blindness: ${cvd.slice(0, 4).join(", ")}.` }, colourCombos);
  const shapeCombos = combos.filter((c) => c.mode.includes("S"));
  for (const id of ix.sIds) {
    const def = (dict.shapes as NonNullable<Dictionary["shapes"]>)[id]!;
    const m = measureSymmetry(def.outline);
    if (!m) continue;
    const wrong: string[] = [];
    if (m.rotation_order !== def.rotation_order) wrong.push(`rotation_order is ${m.rotation_order}`);
    if (m.mirror_axes !== def.mirror_axes) wrong.push(`mirror_axes is ${m.mirror_axes}`);
    if (typeof def.mirror_axes === "number" && def.mirror_axes > 0 && m.mirror_axes !== 0 && !m.vertical_axis) wrong.push("no mirror axis is vertical");
    if (wrong.length > 0) f.add({ code: "PERC_SYMMETRY_MISMATCH", severity: "blocking", path: `shapes.${id}`, measured: { declared: { rotation_order: def.rotation_order, mirror_axes: def.mirror_axes }, actual: { rotation_order: m.rotation_order, mirror_axes: m.mirror_axes } }, required: "declared symmetry equal to the outline's symmetry", fix: `Set shapes.${id}: ${wrong.join(", ")}, or fix the outline.` }, shapeCombos);
    if (m.sides !== def.sides) f.add({ code: "PERC_SIDES_MISMATCH", severity: "blocking", path: `shapes.${id}.sides`, measured: def.sides, required: m.sides, fix: `Set shapes.${id}.sides to ${m.sides}.` }, shapeCombos);
  }
  const byOutline = new Map<string, string>();
  for (const id of ix.sIds) {
    const o = (dict.shapes as NonNullable<Dictionary["shapes"]>)[id]!.outline;
    const prev = byOutline.get(o);
    if (prev) f.add({ code: "PERC_GLYPHS_INDISTINGUISHABLE", severity: "limiting", path: `shapes.${id}`, measured: `same outline as ${prev}`, required: "distinct outlines", fix: `Remove ${id} or give it another outline.` }, shapeCombos);
    else byOutline.set(o, id);
  }
  const byAsset = new Map<string, string>();
  const pictoCombos = combos.filter((c) => c.mode.includes("P"));
  for (const id of ix.pIds) {
    const def = (dict.pictograms as NonNullable<Dictionary["pictograms"]>)[id]!;
    if (def.word) continue;
    const a = def.asset;
    const prev = byAsset.get(a);
    if (prev) f.add({ code: "PERC_GLYPHS_INDISTINGUISHABLE", severity: "limiting", path: `pictograms.${id}.asset`, measured: `same asset as ${prev}`, required: "distinct assets", fix: `Remove ${id} or give it its own asset.` }, pictoCombos);
    else byAsset.set(a, id);
  }
  // words: the text is the picture; two words of one part of speech that read alike in a locale cannot be told apart
  const wordCombos = combos.filter((c) => c.mode.includes("W"));
  const hasWords = ix.pictos.some((p) => p.word);
  if (!ix.wordsOn && hasWords) f.add({ code: "WORDS_NOT_SWITCHED_ON", severity: "note", path: "policy.words", measured: "word glyphs without policy.words", required: "policy.words: true", fix: "Set policy.words to true to make the word modes available; until then the word glyphs are never used." }, "all");
  if (wordCombos.length > 0 && ix.wordPos.length === 0) f.add({ code: "WORDS_MISSING", severity: "blocking", path: "pictograms", measured: 0, required: "word glyphs (pictograms with `word: { pos }`) and policy.words", fix: "Add word glyphs and switch the word modes on with policy.words." }, wordCombos);
  for (const loc of dict.meta.locales) {
    const seen = new Map<string, string>();
    for (const id of ix.pIds) {
      const w = (dict.pictograms as NonNullable<Dictionary["pictograms"]>)[id]!.word;
      if (!w) continue;
      const text = `${w.pos}|${(dict.labels[loc]?.[id] ?? id).toLowerCase()}`;
      const prev = seen.get(text);
      if (prev) f.add({ code: "PERC_GLYPHS_INDISTINGUISHABLE", severity: "limiting", path: `pictograms.${id}`, measured: `reads like ${prev} in ${loc}`, required: "distinct spellings within a part of speech", fix: `Remove ${id} or spell it differently from ${prev}.` }, wordCombos);
      else seen.set(text, id);
    }
  }
}

// ---- checks 6 and 7: relationships and diversity --------------------------------------------------------------------------------

function relationships(ctx: Ctx, f: Findings, combos: Combo[], tierOf: (id: string) => TierCfg): Map<string, FamilyId[]> {
  const ix = ctx.ix;
  const usable = new Map<string, FamilyId[]>();
  const failures: { combo: Combo; family: FamilyId }[] = [];
  const memo = new Map<string, boolean>();
  for (const c of combos) {
    const tier = tierOf(c.tier);
    if (c.mode.includes("W") && tier.rank < ix.wordsFromRank) {
      // the youngest cannot read
      f.add({ code: "WORDS_TIER_TOO_YOUNG", severity: "blocking", path: "policy.words.from_tier", measured: tier.id, required: `a tier from rank ${ix.wordsFromRank} on`, fix: `Words are offered from ${ix.tiers.find((t) => t.rank === ix.wordsFromRank)?.id ?? "T3"} on; use a picture mode at ${tier.id}.` }, [c]);
      usable.set(comboId(c), []);
      continue;
    }
    const fams = comboFamilies(ctx, tier, c.options, c.mode);
    const ok: FamilyId[] = [];
    for (const fam of fams) {
      const key = `${fam}|${tier.id}|${c.options}|${c.mode}`;
      let p = memo.get(key);
      if (p === undefined) {
        p = plausible(ctx, tier, fam, c.options, c.mode);
        memo.set(key, p);
      }
      if (p) ok.push(fam);
      else failures.push({ combo: c, family: fam });
    }
    usable.set(comboId(c), ok);
    // a mode with frames needs room for two elements per option
    if (c.mode.includes("P") && c.mode.includes("S") && tier.elements[1] < 2) f.add({ code: "REL_MODE_NEEDS_ELEMENTS", severity: "blocking", path: `policy.tiers.${tier.id}.elements`, measured: tier.elements[1], required: 2, fix: `Use a mode without frames at ${tier.id}, or allow two elements per option.` }, [c]);
  }
  for (const { combo, family } of failures) {
    const tier = tierOf(combo.tier);
    const d = diagnose(ctx, tier, family, combo.options, combo.mode);
    const left = (usable.get(comboId(combo)) ?? []).length;
    f.add({ code: d.code, severity: left === 0 ? "blocking" : "limiting", path: d.path, measured: d.measured, required: d.required, fix: d.fix }, [combo]);
  }
  return usable;
}

function diversity(ctx: Ctx, f: Findings, combos: Combo[], tierOf: (id: string) => TierCfg, usable: Map<string, FamilyId[]>): Map<string, number> {
  const ix = ctx.ix;
  const thr = ix.thr;
  const capacities = new Map<string, number>();
  const P = ix.pIds.length;
  // balance of the basic-level concepts
  const basics = ix.kIds.map((_, k) => k).filter((k) => ix.dict.concepts?.[ix.kIds[k] as string]?.level === "basic" && (ix.members[k]?.length ?? 0) > 0);
  const sizes = basics.map((k) => ix.members[k]?.length ?? 0);
  const eff = effectiveNumber(sizes);
  const catCombos = (family: FamilyId) => combos.filter((c) => (usable.get(comboId(c)) ?? []).includes(family));
  const withCategory = catCombos("category");
  if (basics.length > 0 && eff < thr.balance * basics.length) f.add({ code: "DIV_BALANCE", severity: "limiting", path: "concepts", measured: { effective: Math.round(eff * 100) / 100, concepts: basics.length }, required: `effective number of at least ${thr.balance * 100}% of ${basics.length}`, fix: "Move pictograms from the largest concept to the small ones, or add members to the small concepts." }, withCategory);
  // independence between a rule facet (basic concept) and a noise facet (natural colour), over pictograms whose colour is fixed
  const fixed = ix.pictos.map((p, i) => ({ p, i })).filter(({ p }) => !p.recolourable && !p.word);
  if (fixed.length >= 4 && basics.length > 0) {
    const basicOf = (i: number): string => {
      const k = basics.find((b) => ix.memb[i * ix.kIds.length + b] === TRUE);
      return k === undefined ? "none" : (ix.kIds[k] as string);
    };
    const value = nmi(fixed.map(({ i }) => basicOf(i)), fixed.map(({ p }) => p.natural_colours[0] ?? "none"));
    if (value > thr.independence) f.add({ code: "DIV_INDEPENDENCE", severity: "limiting", path: "pictograms", measured: Math.round(value * 1000) / 1000, required: `at most ${thr.independence}`, fix: "Make pictograms recolourable, or spread natural colours over the concepts so that a concept does not imply a colour." }, withCategory.filter((c) => !c.mode.includes("C")));
  }
  void P;
  for (const c of combos) {
    const tier = tierOf(c.tier);
    const fams = usable.get(comboId(c)) ?? [];
    if (fams.length === 0) {
      capacities.set(comboId(c), 0);
      continue;
    }
    let total = 0;
    for (const fam of fams) total += familyCapacity(ctx, tier, fam, c.options, c.mode);
    total *= noiseFactor(ctx, tier, c.mode, c.options);
    capacities.set(comboId(c), Math.round(total));
    if (total < thr.capacity) f.add({ code: "DIV_CAPACITY", severity: "limiting", path: "$", measured: Math.round(total), required: thr.capacity, fix: "Add content (pictograms, concepts, colours) until at least 200 distinct puzzles are possible for this combination." }, [c]);
  }
  // concept size and spread for category puzzles (words: per part of speech, a puzzle's words share one)
  const seen = new Set<string>();
  for (const c of withCategory) {
    const word = c.mode.includes("W");
    const key = `${c.tier}|${c.options}|${c.mode.includes("C")}|${word}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const tier = tierOf(c.tier);
    const same = withCategory.filter((x) => x.tier === c.tier && x.options === c.options && x.mode.includes("C") === c.mode.includes("C") && x.mode.includes("W") === word);
    const plans = analysisPlans(ctx, tier, c.options, c.mode, 7);
    const perPlan = plans.map((plan) => categoryCandidates(plan, false));
    const distinct = new Set(perPlan.flat().map((x) => x.value)).size;
    const biggestBy = perPlan.map((cands) => Math.max(0, ...cands.map((x) => x.members.length)));
    const biggest = Math.max(0, ...biggestBy);
    const byPos = (n: number[]): unknown => (word ? Object.fromEntries(plans.map((p, i) => [p.pos, n[i]])) : undefined);
    if (distinct < thr.concept_spread) f.add({ code: "DIV_CONCEPT_SPREAD", severity: "limiting", path: "concepts", measured: word ? { concepts: distinct, by_pos: byPos(perPlan.map((cands) => new Set(cands.map((x) => x.value)).size)) } : distinct, required: thr.concept_spread, fix: `Give at least ${thr.concept_spread} concepts ${c.options - 1} or more members each (and known outsiders).` }, same);
    if (biggest < c.options + thr.concept_size_min_offset - 1) f.add({ code: "DIV_CONCEPT_SIZE", severity: "note", path: "concepts", measured: word ? { biggest, by_pos: byPos(biggestBy) } : biggest, required: c.options + thr.concept_size_min_offset - 1, fix: `Concepts with ${c.options + thr.concept_size_min_offset - 1} or more members (n + 2) give more varied ${c.options}-option puzzles.` }, same);
  }
  // identity needs enough glyphs for 200 ordered pairs
  for (const c of catCombos("identity")) {
    const tier = tierOf(c.tier);
    const g = identityGlyphs(ctx, tier, c);
    if (g < thr.identity_glyphs) f.add({ code: "DIV_IDENTITY_GLYPHS", severity: "limiting", path: "pictograms", measured: g, required: thr.identity_glyphs, fix: `Add glyphs: ${thr.identity_glyphs} glyphs give ${thr.identity_glyphs * (thr.identity_glyphs - 1)} ordered pairs.` }, [c]);
  }
  return capacities;
}

// ---- check 8: probe -------------------------------------------------------------------------------------------------------------

function probeAll(ctx: Ctx, f: Findings, combos: Combo[], tierOf: (id: string) => TierCfg, usable: Map<string, FamilyId[]>, results: Map<string, ProbeResult & { families: FamilyId[] }>, override?: number): void {
  const thr = ctx.ix.thr;
  const trials = override ?? thr.probe_trials;
  const needSuccess = Math.ceil((thr.probe_success / thr.probe_trials) * trials);
  const needDistinct = Math.ceil((thr.probe_distinct / thr.probe_trials) * trials);
  const dropped = new Set<string>();
  for (const c of combos) {
    const key = comboId(c);
    const fams = usable.get(key) ?? [];
    if (fams.length === 0) continue;
    const tier = tierOf(c.tier);
    // screening: a family that cannot build puzzles here would only drag the probe down; it is dropped (and named in the report)
    const surviving = screenFamilies(ctx, tier, c, fams);
    for (const f2 of fams) if (!surviving.includes(f2)) dropped.add(f2);
    if (surviving.length === 0) {
      results.set(key, { trials: 0, succeeded: 0, distinct: 0, max_reuse: 0, top_rejection: "no family builds puzzles here", families: [] });
      f.add({ code: "PROBE_FAILED", severity: "blocking", path: "$", measured: { succeeded: 0, of: 0, families_tried: fams }, required: { succeeded: needSuccess }, fix: "No rule family could build trial puzzles for this combination; add content for them (see the relationship findings)." }, [c]);
      continue;
    }
    const spec = { ...specFor(ctx, tier, c.options, c.mode), families: () => surviving };
    const history = new History();
    const rej = new Rejections();
    const prints = new Set<string>();
    const ok = new Set<FamilyId>();
    const glyphUse = new Map<string, number>();
    let succeeded = 0;
    let failed = 0;
    for (let i = 0; i < trials; i++) {
      const out = generateOne(ctx, spec, seedOf("probe", tier.id, c.options, c.mode, i), history, null, rej);
      if (out.puzzle) {
        succeeded++;
        prints.add(out.puzzle.fingerprint);
        ok.add(out.puzzle.rule.family);
        const used = new Set(out.puzzle.options.flatMap((o) => o.elements.map((e) => e.glyph)));
        for (const g of used) glyphUse.set(g, (glyphUse.get(g) ?? 0) + 1);
      } else if (++failed > trials - needSuccess) break; // the probe can no longer pass
    }
    let maxReuse = 0;
    let reuseGlyph = "";
    for (const [g, n] of glyphUse) if (n / Math.max(1, succeeded) > maxReuse && g !== "swatch") {
      maxReuse = n / Math.max(1, succeeded);
      reuseGlyph = g;
    }
    const result: ProbeResult & { families: FamilyId[] } = { trials: succeeded + failed, succeeded, distinct: prints.size, max_reuse: Math.round(maxReuse * 1000) / 1000, top_rejection: rej.top(), families: [...ok].sort() as FamilyId[] };
    results.set(key, result);
    if (succeeded < needSuccess) f.add({ code: "PROBE_FAILED", severity: "blocking", path: "$", measured: { succeeded, of: trials, top_rejection: rej.top() }, required: { succeeded: needSuccess }, fix: `Trial puzzles were mostly rejected (most often: ${rej.top() ?? "no candidate"}). Add content for the weakest rule families of this combination.` }, [c]);
    else if (prints.size < needDistinct) f.add({ code: "PROBE_NOT_DISTINCT", severity: "blocking", path: "$", measured: { distinct: prints.size, of: succeeded }, required: { distinct: needDistinct }, fix: "Trial puzzles repeat too often: add more content." }, [c]);
    else if (maxReuse > thr.reuse && succeeded >= 20) f.add({ code: "DIV_REUSE", severity: "limiting", path: `${ctx.ix.sIdx.has(reuseGlyph) ? "shapes" : "pictograms"}.${reuseGlyph}`, measured: Math.round(maxReuse * 1000) / 1000, required: `at most ${thr.reuse}`, fix: `${reuseGlyph} appears in too many puzzles: add similar content so that no single item is needed this often.` }, [c]);
  }
}

/** Quick screening of each family of a combination with a reduced restart budget: keeps those that mostly succeed. */
function screenFamilies(ctx: Ctx, tier: TierCfg, c: Combo, fams: FamilyId[]): FamilyId[] {
  const keep: FamilyId[] = [];
  const tries = 8;
  for (const fam of fams) {
    const spec = { ...specFor(ctx, tier, c.options, c.mode), families: () => [fam], restarts: 6 };
    let ok = 0;
    const rej = new Rejections();
    const history = new History();
    for (let i = 0; i < tries; i++) {
      if (generateOne(ctx, spec, seedOf("screen", fam, tier.id, c.options, c.mode, i), history, null, rej).puzzle) ok++;
      if (tries - (i + 1) + ok < SCREEN_PASS) break;
    }
    if (ok >= SCREEN_PASS) keep.push(fam);
  }
  return keep;
}

const SCREEN_PASS = 6;

// ---- small helpers used above ---------------------------------------------------------------------------------------------------

import { analysisPlans } from "./analysis";
import { categoryCandidates } from "../generate/realise/category";
import { unitPool } from "../generate/kit";

/** Glyphs a combination's identity puzzles can draw on (words: the largest part of speech, a puzzle's words share one). */
function identityGlyphs(ctx: Ctx, tier: TierCfg, c: Combo): number {
  return Math.max(0, ...analysisPlans(ctx, tier, c.options, c.mode, 5).map((plan) => (plan.unitKind === "swatch" ? ctx.ix.cIds.length : unitPool(plan).length)));
}
