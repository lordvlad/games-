import type { Lang } from "../../core/i18n";
import { antonymTier, dict, posOf, shown, type Dict, type Pos } from "../../dict";

/**
 * The Opposites view of the shared dictionary: every antonym pair of a language, once, as two prompt entries.
 * Tiers: a pair is as hard as its harder word, but never below FIRST_TIER because the game needs reading and is hidden
 * from the youngest band (tier 1, ages 3-5). `a` also holds adverbs and prepositions (up / down, always / never).
 * Words are shown as written: German nouns carry their capital, nothing is upper-cased.
 * Every word occurs in at most one pair, so a prompt has one right answer; the dictionary's kin clusters hold the rest of the ambiguity.
 */
export interface Pair {
  /** Dictionary ids, a < b. */
  a: number;
  b: number;
  pos: Pos;
  tier: number;
}

/** The lowest tier a pair can have in this game. */
export const FIRST_TIER = 2;

export interface Entry {
  /** The word as shown. */
  w: string;
  /** The word it is the opposite of, as shown. */
  other: string;
  /** Dictionary ids of `w` and `other` (in memory only, never saved). */
  id: number;
  otherId: number;
  pos: Pos;
  tier: number;
  /** Index into `pairs(lang)`. */
  pair: number;
}

const pairCache: Partial<Record<Lang, Pair[]>> = {};
/** Every antonym pair of the dictionary exactly once. */
export const pairs = (lang: Lang): Pair[] =>
  (pairCache[lang] ??= (() => {
    const d = dict(lang);
    const out: Pair[] = [];
    for (const [a, b] of d.antonym) if (a < b) out.push({ a, b, pos: posOf(d, a), tier: Math.max(FIRST_TIER, antonymTier(d, a)) });
    return out.sort((p, q) => p.a - q.a);
  })());

const entryCache: Partial<Record<Lang, Entry[]>> = {};
/** Every word as a prompt: two entries per pair. */
export const entries = (lang: Lang): Entry[] =>
  (entryCache[lang] ??= (() => {
    const d: Dict = dict(lang);
    return pairs(lang).flatMap((p, pair) => [
      { w: shown(d, p.a), other: shown(d, p.b), id: p.a, otherId: p.b, pos: p.pos, tier: p.tier, pair },
      { w: shown(d, p.b), other: shown(d, p.a), id: p.b, otherId: p.a, pos: p.pos, tier: p.tier, pair },
    ]);
  })());
