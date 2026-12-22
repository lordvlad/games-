/**
 * The five operations of the engine, all pure functions: validate, compile, generate, generate_batch, verify.
 */
import { comboKey, type Compiled, type Refusal } from "./compiled";
import { decide, verifyRaw, type Decision, type Singling } from "./verify";
import { generateOne, Rejections, type GenSpec, type OddPlanner } from "./generate/engine";
import { History } from "./generate/types";
import { Rng, seedOf } from "./prng";
import { fingerprintOfKeys } from "./fingerprint";
import { canonScene } from "./scene";
import { canonicalJson, sha256 } from "./sha256";
import type { TierCfg } from "./tiers";
import type { Combination, Dictionary, EngineError, FamilyId, Mode, Puzzle, Request, RuleJson, ValidateOptions, ValidateScope, ValidationReport, WeakRivals } from "./types";
import { ALL_MODES, ENGINE_VERSION, FAMILY_IDS, MAX_OPTIONS, MIN_OPTIONS, MODES, VERIFIER_VERSION, WORD_MODES, type Scene } from "./types";
import { runValidation } from "./validate/validate";

/** Validation report for a dictionary, optionally for a scope of tiers, option counts and modes. */
export function validate(dict: unknown, scope?: ValidateScope, options: Omit<ValidateOptions, "scope"> = {}): ValidationReport {
  return runValidation(dict, { ...options, scope }).report;
}

/** Validates and compiles a dictionary: the compiled form carries the report and a content hash, or the call is refused. */
export function compile(dict: unknown, options: ValidateOptions = {}): Compiled | Refusal {
  const out = runValidation(dict, options);
  if (!out.report.valid || !out.dict || !out.ctx) {
    const first = out.report.findings[0];
    return { ok: false, error: "DICTIONARY_INVALID", message: first ? `${first.code} at ${first.path}: ${first.fix}` : "invalid dictionary", report: out.report };
  }
  const copy: Dictionary = JSON.parse(JSON.stringify(out.dict));
  return { ok: true, dict: copy, id: `${copy.meta.id}@${copy.meta.version}`, hash: `sha256:${sha256(canonicalJson(copy))}`, ctx: out.ctx, report: out.report, combos: out.combos };
}

function err(error: EngineError["error"], message: string, details?: Record<string, unknown>): EngineError {
  return details ? { error, message, details } : { error, message };
}

interface Resolved {
  spec: GenSpec;
  tier: TierCfg;
}

/** Checks the request and works out which combinations may be used. */
function resolve(c: Compiled, req: Request): Resolved | EngineError {
  const ix = c.ctx.ix;
  const tier = ix.tierById.get(req.tier);
  if (!tier) return err("REQUEST_INVALID", `unknown tier ${String(req.tier)}`, { tiers: ix.tiers.map((t) => t.id) });
  if (typeof req.seed !== "number" || !Number.isInteger(req.seed)) return err("REQUEST_INVALID", "seed must be an integer");
  let counts: number[];
  const o = req.options;
  const okCount = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= MIN_OPTIONS && x <= MAX_OPTIONS;
  if (o === undefined) counts = Array.from({ length: tier.options[1] - tier.options[0] + 1 }, (_, i) => tier.options[0] + i);
  else if (Array.isArray(o)) {
    if (o.length !== 2 || !okCount(o[0]) || !okCount(o[1]) || o[0] > o[1]) return err("REQUEST_INVALID", `options must be a whole number or a range within ${MIN_OPTIONS}-${MAX_OPTIONS}`, { options: o });
    counts = Array.from({ length: o[1] - o[0] + 1 }, (_, i) => o[0] + i);
  } else {
    if (!okCount(o)) return err("REQUEST_INVALID", `options must be ${MIN_OPTIONS}-${MAX_OPTIONS}, got ${String(o)}`, { options: o });
    counts = [o];
  }
  const modeReq = req.mode ?? "any";
  if (modeReq !== "any" && !ALL_MODES.includes(modeReq)) return err("REQUEST_INVALID", `unknown mode ${String(modeReq)}`);
  if (modeReq !== "any" && modeReq.includes("W") && !ix.wordsOn) return err("REQUEST_INVALID", `mode ${modeReq} needs the dictionary's policy.words: the dictionary has not switched the word modes on`);
  const weak: WeakRivals = req.weak_rivals ?? "margin";
  if (weak !== "margin" && weak !== "forbid") return err("REQUEST_INVALID", `weak_rivals must be margin or forbid`);
  const locale = req.locale ?? ix.dict.meta.default_locale;
  if (!ix.dict.meta.locales.includes(locale)) return err("REQUEST_INVALID", `locale ${locale} is not declared by the dictionary`, { locales: ix.dict.meta.locales });
  const allow = req.families?.allow;
  const exclude = req.families?.exclude ?? [];
  for (const f of [...(allow ?? []), ...exclude]) if (!FAMILY_IDS.includes(f)) return err("REQUEST_INVALID", `unknown rule family ${String(f)}`);
  const banned = new Set<FamilyId>((ix.dict.policy?.banned_rules ?? []).filter((b) => b.family && b.facet === undefined && b.value === undefined).map((b) => b.family as FamilyId));
  const families = tier.families.filter((f) => (!allow || allow.includes(f)) && !exclude.includes(f) && ix.dict.policy?.families?.[f]?.enabled !== false && !banned.has(f));
  if (families.length === 0) return err("REQUEST_INVALID", "no rule family is left after the tier, the exclusions and the dictionary's policy");

  // colour-free: colour is neither rule nor noise, so modes with colour as an ingredient (a swatch needs one) are out
  const modes: Mode[] = (modeReq === "any" ? [...MODES, ...(ix.wordsOn ? WORD_MODES : [])] : [modeReq]).filter((m) => req.colour_free !== true || !m.includes("C"));
  if (modes.length === 0) return err("REQUEST_INVALID", "colour_free excludes every mode that was asked for: colours are an ingredient of mode " + String(modeReq));
  const allowedModes = new Map<number, Mode[]>();
  const famOf = new Map<string, FamilyId[]>();
  let limited = 0;
  let blocked = 0;
  for (const n of counts) {
    for (const mode of modes) {
      const combo: Combination | undefined = c.combos.get(comboKey(tier.id, n, mode));
      if (!combo || combo.status === "Blocked") {
        blocked++;
        continue;
      }
      if (combo.status === "Limited" && !req.accept_limited) {
        limited++;
        continue;
      }
      const fams = combo.families.filter((f) => families.includes(f));
      if (fams.length === 0) {
        blocked++;
        continue;
      }
      famOf.set(`${n}|${mode}`, fams);
      const list = allowedModes.get(n);
      if (list) list.push(mode);
      else allowedModes.set(n, [mode]);
    }
  }
  if (allowedModes.size === 0) {
    if (limited > 0) return err("COMBINATION_LIMITED", `the dictionary supports this request only with accept_limited`, { tier: tier.id, options: counts, mode: modeReq });
    return err("COMBINATION_BLOCKED", `the dictionary cannot support tier ${tier.id} with ${counts.join("/")} options in mode ${modeReq}`, { tier: tier.id, options: counts, mode: modeReq });
  }
  const spec: GenSpec = {
    tier,
    options: [...allowedModes.keys()].sort((a, b) => a - b),
    modes: (n) => allowedModes.get(n) ?? [],
    families: (n, mode) => famOf.get(`${n}|${mode}`) ?? [],
    weakRivals: weak,
    locale,
    exclude: new Set(req.exclude ?? []),
    colourFree: req.colour_free === true,
    dictionaryId: c.id,
  };
  return { spec, tier };
}

function exhausted(rej: Rejections, spec: GenSpec): EngineError {
  if (rej.excludedHits > 0 && (rej.counts.get("excluded") ?? 0) * 2 >= rej.total) return err("POOL_EXHAUSTED", "every puzzle the engine reached for this request is in exclude", { excluded_hits: rej.excludedHits });
  return err("GENERATION_EXHAUSTED", `no accepted puzzle within the attempt budget; most frequent rejection: ${rej.top() ?? "no candidate"}`, { top_rejection: rej.top() ?? null, tier: spec.tier.id });
}

/** One puzzle, or a typed error. Same dictionary, engine version, request and seed always give the same puzzle. */
export function generate(c: Compiled, req: Request): Puzzle | EngineError {
  const r = resolve(c, req);
  if ("error" in r) return r;
  const rej = new Rejections();
  const out = generateOne(c.ctx, r.spec, req.seed, new History(), null, rej);
  if (out.puzzle) return out.puzzle;
  return exhausted(rej, r.spec);
}

/** `count` distinct puzzles with balanced rule families and answer positions. */
export function generateBatch(c: Compiled, req: Request, count: number): Puzzle[] | EngineError {
  if (!Number.isInteger(count) || count < 1) return err("REQUEST_INVALID", "count must be a positive whole number");
  const r = resolve(c, req);
  if ("error" in r) return r;
  const history = new History();
  const exclude = new Set(r.spec.exclude);
  const spec: GenSpec = { ...r.spec, exclude };
  const decks = new Map<number, number[]>();
  const rounds = new Map<number, number>();
  const planner: OddPlanner & { take(n: number): void } = {
    peek(n) {
      let d = decks.get(n);
      if (!d || d.length === 0) {
        const round = rounds.get(n) ?? 0;
        rounds.set(n, round + 1);
        d = new Rng(seedOf(req.seed, "positions", n, round)).shuffle(Array.from({ length: n }, (_, i) => i));
        decks.set(n, d);
      }
      return d[d.length - 1] as number;
    },
    take(n) {
      (decks.get(n) as number[]).pop();
    },
  };
  const puzzles: Puzzle[] = [];
  let lastError: EngineError | null = null;
  for (let i = 0; i < count; i++) {
    const rej = new Rejections();
    const out = generateOne(c.ctx, spec, seedOf(req.seed, "batch", i), history, planner, rej);
    if (!out.puzzle) {
      lastError = exhausted(rej, spec);
      break;
    }
    planner.take(out.puzzle.option_count);
    exclude.add(out.puzzle.fingerprint);
    puzzles.push({ ...out.puzzle, provenance: { ...out.puzzle.provenance, seed: req.seed } });
  }
  if (lastError && puzzles.length === 0) return lastError;
  if (lastError) return err(lastError.error, `${lastError.message} (after ${puzzles.length} of ${count} puzzles)`, { ...lastError.details, produced: puzzles.length });
  return puzzles;
}

// ---- verify -----------------------------------------------------------------------------------------------------------------

export interface PublicSingling {
  index: number;
  strength: Singling["strength"];
  cost: number;
  rule: RuleJson;
  facet: string;
  value: string;
  certain: boolean;
}

export interface VerifyOptions {
  tier?: string;
  margin?: number;
  weak_rivals?: WeakRivals;
  /** The answer the author intends (acceptance test 4). */
  intended?: number;
}

export interface VerifyResult {
  options: number;
  singled: PublicSingling[];
  hidden: PublicSingling[];
  gaps: { facet: string; options: number[] }[];
  rules_tested: number;
  verifier: string;
  problems: string[];
  /** The four acceptance tests, with the tier's margin (default: the tier named in the options, else 3). */
  decision: Decision;
}

/** Every option that can be singled out, by which rule, at what cost; also the verdict of the four acceptance tests. */
export function verify(c: Compiled, scenes: readonly Scene[], options: VerifyOptions = {}): VerifyResult {
  const { verification: v } = verifyRaw(c.ctx, scenes);
  const tier = options.tier ? c.ctx.ix.tierById.get(options.tier) : undefined;
  const margin = options.margin ?? tier?.margin ?? 3;
  const pub = (s: Singling): PublicSingling => {
    const fam = c.ctx.familyById.get(s.rule.family);
    const rule: RuleJson = { family: s.rule.family, ...(fam ? fam.describe(s.rule, c.ctx) : {}) };
    return { index: s.index, strength: s.strength, cost: s.cost, rule, facet: s.rule.facet, value: s.rule.value, certain: s.certain };
  };
  const decision = decide(v, { margin, weakRivals: options.weak_rivals ?? "margin", intended: options.intended });
  return { options: v.count, singled: v.singled.map(pub), hidden: v.hidden.map(pub), gaps: v.gaps, rules_tested: v.rulesTested, verifier: VERIFIER_VERSION, problems: v.problems, decision };
}

export { ENGINE_VERSION };

/** The fingerprint of a set of options (order independent), for the host's `exclude` list. Null when a scene is invalid. */
export function fingerprint(c: Compiled, scenes: readonly Scene[]): string | null {
  const keys: string[] = [];
  for (const s of scenes) {
    const canon = canonScene(c.ctx.ix, s);
    if (!canon) return null;
    keys.push(canon.key);
  }
  return fingerprintOfKeys(keys);
}
