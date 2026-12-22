/**
 * The odd-one-out engine as the game uses it: compiled dictionaries per language (built from src/dict, see engine-dict.ts), puzzles per
 * slot of a level, and the readiness table.
 *
 * Compiling runs the engine's static checks but not the probe (200 trial puzzles per combination, minutes in total): that is done offline by
 * `bun scripts/oddone-dict-report.ts --write`, which stores per combination the status and the rule families that survived the probe in
 * `readiness.ts`. Here a request names exactly those families, so the game gets what the probe measured. A test compares the table
 * with the dictionaries' content hashes and fails when the data changed and the table was not regenerated.
 */
import type { Lang } from "../../core/i18n";
import { compile, generate, isEngineError, type Compiled, type FamilyId, type Mode, type Puzzle } from "../../oddone-engine";
import { buildEngineDictionary, kindOf, type DictKind } from "./engine-dict";
import { requestFor, type Slot } from "./levels";
import { READINESS } from "./readiness";

const cache = new Map<string, Compiled>();

/** The compiled dictionaries of a level's slots: one per kind (pictures, figures) the slots need. */
export interface Engines {
  /** The compiled dictionary that makes and describes puzzles of a mode. */
  of(mode: Mode): Compiled;
}

/** Compiles the dictionary of one kind for the combinations of the slots of that kind (cross product of their tiers, option counts and modes). */
function compiled(lang: Lang, kind: DictKind, slots: readonly Slot[]): Compiled {
  const uniq = <T>(xs: T[]) => [...new Set(xs)].sort();
  const scope = { tiers: uniq(slots.map(s => s.tier)), options: uniq(slots.map(s => s.n)), modes: uniq(slots.map(s => s.mode)) as Mode[] };
  const key = `${lang}|${kind}|${scope.tiers}|${scope.options}|${scope.modes}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = compile(buildEngineDictionary(lang, kind).dictionary, { skipProbe: true, scope });
  if (!c.ok) throw new Error(`odd-one-out dictionary refused (${lang} ${kind}): ${c.message}`);
  cache.set(key, c);
  return c;
}

/**
 * The engine for the slots a round draws from. The engine's static checks cost a few milliseconds per (tier, options, mode) combination,
 * so only the combinations of the level are compiled (6 to 12 per kind, tens of milliseconds), once per level and language.
 */
export function enginesFor(lang: Lang, slots: readonly Slot[]): Engines {
  const byKind = (kind: DictKind) => slots.filter(s => kindOf(s.mode) === kind);
  const made: Partial<Record<DictKind, Compiled>> = {};
  return {
    of(mode) {
      const kind = kindOf(mode);
      return (made[kind] ??= compiled(lang, kind, byKind(kind)));
    },
  };
}

export const readinessKey = (tier: string, options: number, mode: Mode) => `${tier}|${options}|${mode}`;

/** How often a request is retried with a new seed before giving up (the probe measured at least 95 % success per request). */
const ATTEMPTS = 24;

/**
 * One puzzle for a slot. `seed` supplies the integers (Math.random at the call site, never inside the engine); a failed request (the
 * engine refuses the rare seed) is retried with the next one. Throws when no seed works, which the tests rule out for every slot of the levels.
 */
export function makePuzzle(lang: Lang, engines: Engines, sl: Slot, seed: () => number, exclude: string[]): Puzzle {
  const c = engines.of(sl.mode);
  const ready = READINESS[lang][readinessKey(sl.tier, sl.n, sl.mode)];
  let last = "";
  for (let i = 0; i < ATTEMPTS; i++) {
    const req = requestFor(sl, seed(), lang, exclude);
    if (ready) req.families = { allow: ready.families as FamilyId[] };
    const out = generate(c, req);
    if (!isEngineError(out)) return out;
    last = `${out.error}: ${out.message}`;
  }
  throw new Error(`no ${sl.tier} puzzle with ${sl.n} options in mode ${sl.mode} (${lang}): ${last}`);
}

/** A round: one puzzle per slot of the schedule; puzzles already shown in the round are excluded by fingerprint. */
export function makeRound(lang: Lang, engines: Engines, slots: Slot[], seed: () => number): Puzzle[] {
  const shown: string[] = [];
  return slots.map(sl => {
    const p = makePuzzle(lang, engines, sl, seed, shown);
    shown.push(p.fingerprint);
    return p;
  });
}
