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
import { ENGINE_VERSION, MODES, OPTION_COUNTS } from "../types";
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

function scopeCombos(tierIds: string[], opts: ValidateOptions): Combo[] {
  const s = opts.scope ?? {};
  const out: Combo[] = [];
  for (const tier of tierIds) {
    if (s.tiers && !s.tiers.includes(tier)) continue;
    for (const options of OPTION_COUNTS) {
      if (s.options && !s.options.includes(options)) continue;
      for (const mode of MODES) {
        if (s.modes && !s.modes.includes(mode)) continue;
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
  const combos = scopeCombos(tierIds, opts);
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
  const thr = ix.thr.completeness;
  const P = ix.pIds.length;
  if (P === 0) return;
  const categoryCombos = combos.filter((c) => c.mode.includes("P") && (ix.tierById.get(c.tier)?.families ?? []).includes("category"));
  for (let k = -1; k < ix.kIds.length; k++) {
    if (k >= 0 && (ix.children[k] as number[]).length === 0 && ix.members[k]?.length === 0) continue;
    const unknown: string[] = [];
    for (let p = 0; p < P; p++) if (ix.catKeys[(k + 1) * P + p] === null) unknown.push(ix.pIds[p] as string);
    const share = 1 - unknown.length / P;
    if (share < thr) {
      const name = k < 0 ? "concepts" : ix.kIds[k];
      f.add(
        { code: "COMPL_CONCEPT_UNKNOWN", severity: "limiting", path: k < 0 ? "concepts" : `concepts.${name}`, measured: Math.round(share * 1000) / 1000, required: thr, fix: `State for ${unknown.slice(0, 4).join(", ")}${unknown.length > 4 ? ` and ${unknown.length - 4} more` : ""} whether they belong to ${name}'s child concepts (declare the child concepts disjoint, or give the items a concept).` },
        categoryCombos,
      );
    }
  }
  const relCombos = combos.filter((c) => c.mode.includes("P") && (ix.tierById.get(c.tier)?.families ?? []).includes("relation"));
  for (const r of ix.relations) {
    let known = 0;
    let total = 0;
    const missing: string[] = [];
    for (let p = 0; p < P; p++) {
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
    const a = (dict.pictograms as NonNullable<Dictionary["pictograms"]>)[id]!.asset;
    const prev = byAsset.get(a);
    if (prev) f.add({ code: "PERC_GLYPHS_INDISTINGUISHABLE", severity: "limiting", path: `pictograms.${id}.asset`, measured: `same asset as ${prev}`, required: "distinct assets", fix: `Remove ${id} or give it its own asset.` }, pictoCombos);
    else byAsset.set(a, id);
  }
}

// ---- checks 6 and 7: relationships and diversity --------------------------------------------------------------------------------

function relationships(ctx: Ctx, f: Findings, combos: Combo[], tierOf: (id: string) => TierCfg): Map<string, FamilyId[]> {
  const usable = new Map<string, FamilyId[]>();
  const failures: { combo: Combo; family: FamilyId }[] = [];
  const memo = new Map<string, boolean>();
  for (const c of combos) {
    const tier = tierOf(c.tier);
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
  const fixed = ix.pictos.map((p, i) => ({ p, i })).filter(({ p }) => !p.recolourable);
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
  // concept size and spread for category puzzles
  const seen = new Set<string>();
  for (const c of withCategory) {
    const key = `${c.tier}|${c.options}|${c.mode.includes("C")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const tier = tierOf(c.tier);
    const same = withCategory.filter((x) => x.tier === c.tier && x.options === c.options && x.mode.includes("C") === c.mode.includes("C"));
    const plan = analysisPlanFor(ctx, tier, c);
    const cands = categoryCandidatesFor(plan);
    const distinct = new Set(cands.map((x) => x.value)).size;
    const biggest = Math.max(0, ...cands.map((x) => x.members.length));
    if (distinct < thr.concept_spread) f.add({ code: "DIV_CONCEPT_SPREAD", severity: "limiting", path: "concepts", measured: distinct, required: thr.concept_spread, fix: `Give at least ${thr.concept_spread} concepts ${c.options - 1} or more members each (and known outsiders).` }, same);
    if (biggest < c.options + thr.concept_size_min_offset - 1) f.add({ code: "DIV_CONCEPT_SIZE", severity: "note", path: "concepts", measured: biggest, required: c.options + thr.concept_size_min_offset - 1, fix: `Concepts with ${c.options + thr.concept_size_min_offset - 1} or more members (n + 2) give more varied ${c.options}-option puzzles.` }, same);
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

import { analysisPlan } from "./analysis";
import { categoryCandidates } from "../generate/realise/category";
import { unitPool } from "../generate/kit";
import type { Plan } from "../generate/types";

function analysisPlanFor(ctx: Ctx, tier: TierCfg, c: Combo): Plan {
  return analysisPlan(ctx, tier, c.options, c.mode, 7);
}

function categoryCandidatesFor(plan: Plan): ReturnType<typeof categoryCandidates> {
  return categoryCandidates(plan, false);
}

function identityGlyphs(ctx: Ctx, tier: TierCfg, c: Combo): number {
  const plan = analysisPlan(ctx, tier, c.options, c.mode, 5);
  return plan.unitKind === "swatch" ? ctx.ix.cIds.length : unitPool(plan).length;
}
