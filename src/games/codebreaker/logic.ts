import type { Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";

export const GAME_ID = "codebreaker";
export const MAX_LEVEL = 10;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };
/** The youngest band never plays past this level, and gets the positional feedback (see `Puzzle.positional`). */
export const TINY_CAP = 3;

export type Rng = () => number;
/** A code or a guess: one symbol (0..symbols-1) per slot. In a row being filled, EMPTY marks a slot not yet set. */
export type Code = readonly number[];
export const EMPTY = -1;

export interface Level {
  level: number;
  slots: number;
  symbols: number;
  /** May the same symbol sit in several slots of the code? */
  repeats: boolean;
  /** Guesses allowed before the round is lost. */
  guesses: number;
}

/**
 * Ten levels by the size of the code space (symbols^slots, or the arrangements without repeats). The guess limits were set from
 * the consistent strategy below measured on every code of a level (README has the figures): two to three guesses more than the
 * strategy ever needs for its worst code (one more on level 9), so a player who thinks it through never runs out and one who
 * guesses wildly can.
 */
export const LEVELS: Level[] = [
  { level: 1, slots: 2, symbols: 3, repeats: false, guesses: 5 },
  { level: 2, slots: 3, symbols: 3, repeats: false, guesses: 6 },
  { level: 3, slots: 3, symbols: 4, repeats: false, guesses: 7 },
  { level: 4, slots: 4, symbols: 4, repeats: false, guesses: 8 },
  { level: 5, slots: 4, symbols: 5, repeats: false, guesses: 8 },
  { level: 6, slots: 4, symbols: 6, repeats: false, guesses: 9 },
  { level: 7, slots: 4, symbols: 6, repeats: true, guesses: 10 },
  { level: 8, slots: 5, symbols: 6, repeats: false, guesses: 10 },
  { level: 9, slots: 5, symbols: 7, repeats: true, guesses: 12 },
  { level: 10, slots: 5, symbols: 8, repeats: true, guesses: 13 },
];
export const levelCfg = (level: number): Level => LEVELS[Math.min(MAX_LEVEL, Math.max(1, Math.round(level))) - 1];

// ---- feedback ----

/**
 * What a guess earns against a code. `exact`: right symbol in the right slot; `near`: right symbol in another slot. Repeats are
 * scored the usual way: every symbol of the code is matched at most once, exact matches first, so a guess never earns more
 * pegs of a symbol than the code holds of it. `mask` has bit k set when slot k is exact (the youngest band is shown that).
 */
export interface Score {
  exact: number;
  near: number;
  mask: number;
}

const tally = new Int8Array(16);

export function score(code: Code, guess: Code, symbols: number): Score {
  let exact = 0;
  let mask = 0;
  tally.fill(0, 0, symbols);
  for (let k = 0; k < code.length; k++) {
    if (code[k] === guess[k]) {
      exact++;
      mask |= 1 << k;
    } else {
      tally[code[k]]++;
    }
  }
  let near = 0;
  for (let k = 0; k < code.length; k++) {
    if (code[k] !== guess[k] && tally[guess[k]] > 0) {
      tally[guess[k]]--;
      near++;
    }
  }
  return { exact, near, mask };
}

/**
 * The part of a score the player gets to see, as one number: the exact and near counts, or (positional feedback, which tells
 * the slots apart) the mask. Two codes are interchangeable for a guess exactly when their keys agree.
 */
export const keyOf = (s: Score, positional: boolean) => (positional ? s.mask : s.exact * 8 + s.near);

export interface Guess {
  code: Code;
  score: Score;
}

// ---- solver ----

const spaces = new Map<string, Code[]>();

/** Every code of a level in lexicographic order (cached): up to 8^5 = 32768 of them. */
export function codeSpace(cfg: Level): Code[] {
  const id = `${cfg.slots}:${cfg.symbols}:${cfg.repeats}`;
  let all = spaces.get(id);
  if (all) return all;
  all = [];
  const cur: number[] = [];
  const fill = (k: number) => {
    if (k === cfg.slots) return void all!.push(cur.slice());
    for (let s = 0; s < cfg.symbols; s++) {
      if (!cfg.repeats && cur.includes(s)) continue;
      cur[k] = s;
      fill(k + 1);
    }
    cur.length = k;
  };
  fill(0);
  spaces.set(id, all);
  return all;
}

/** The codes that would have given every guess so far the score it got (what a careful player can still believe). */
export const consistent = (cands: readonly Code[], guesses: readonly Guess[], symbols: number, positional: boolean): Code[] =>
  cands.filter(c => guesses.every(g => keyOf(score(c, g.code, symbols), positional) === keyOf(g.score, positional)));

/** The strategy's first guess: all different, or pairs of one symbol when repeats are on, which splits the code space evenly. */
export const opening = (cfg: Level): Code => Array.from({ length: cfg.slots }, (_, i) => (cfg.repeats ? i >> 1 : i));

const firstSplits = new Map<string, Map<number, Code[]>>();

/** The code space cut up by the opening's feedback, cached: every simulated game starts with that same cut. */
function firstSplit(cfg: Level, positional: boolean): Map<number, Code[]> {
  const id = `${cfg.slots}:${cfg.symbols}:${cfg.repeats}:${positional}`;
  let split = firstSplits.get(id);
  if (split) return split;
  split = new Map();
  const first = opening(cfg);
  for (const c of codeSpace(cfg)) {
    const k = keyOf(score(c, first, cfg.symbols), positional);
    const group = split.get(k);
    if (group) group.push(c);
    else split.set(k, [c]);
  }
  firstSplits.set(id, split);
  return split;
}

/**
 * The reference player: the opening, then always the first code (in lexicographic order) that agrees with all feedback so far.
 * Returns the guesses it makes until it hits `code`. Deterministic, and a fair yardstick: it uses every clue and no luck beyond
 * the order of the codes.
 */
export function playOut(code: Code, cfg: Level, positional: boolean): Code[] {
  const made: Code[] = [];
  let guess = opening(cfg);
  let cands: readonly Code[] = codeSpace(cfg);
  for (;;) {
    made.push(guess);
    const s = score(code, guess, cfg.symbols);
    if (s.exact === cfg.slots) return made;
    const k = keyOf(s, positional);
    cands = made.length === 1 ? firstSplit(cfg, positional).get(k)! : cands.filter(c => keyOf(score(c, guess, cfg.symbols), positional) === k);
    guess = cands[0];
  }
}

// ---- puzzles ----

export interface Puzzle {
  /** The level as played (the youngest band's is capped). */
  level: number;
  cfg: Level;
  code: Code;
  /** Positional feedback: the player is told which slots are right instead of counts. Only for the youngest band. */
  positional: boolean;
  /** Guesses the reference player needs for this very code. */
  par: number;
}

/**
 * A random code for the level. The youngest band plays levels 1..TINY_CAP only, all without repeats (they are never on there), and
 * is told per slot which symbols sit right: counts of pegs that are not tied to slots need a deduction a toddler does not make yet.
 */
export function generate(level: number, rng: Rng = Math.random, band?: Band): Puzzle {
  const positional = band === "tiny";
  const cfg = levelCfg(positional ? Math.min(level, TINY_CAP) : level);
  const code = cfg.repeats
    ? Array.from({ length: cfg.slots }, () => Math.floor(rng() * cfg.symbols))
    : shuffle(Array.from({ length: cfg.symbols }, (_, i) => i), rng).slice(0, cfg.slots);
  return { level: cfg.level, cfg, code, positional, par: playOut(code, cfg, positional).length };
}

// ---- filling a row ----

const set = (row: readonly number[], slot: number, sym: number) => row.map((x, k) => (k === slot ? sym : x));

/** A new row: hinted slots hold their symbols, the rest is empty. */
export const freshRow = (slots: number, code: Code, revealed: readonly number[]): number[] => Array.from({ length: slots }, (_, k) => (revealed.includes(k) ? code[k] : EMPTY));

/**
 * Puts `sym` in `slot`. Putting the symbol a slot already holds takes it out again. Without repeats a symbol sits in one slot only:
 * moving it from another slot leaves that one with what this slot held (they swap). Revealed slots never change.
 */
export function place(row: readonly number[], slot: number, sym: number, cfg: Level, revealed: readonly number[]): number[] {
  if (revealed.includes(slot)) return row.slice();
  if (row[slot] === sym) return set(row, slot, EMPTY);
  const at = cfg.repeats ? -1 : row.indexOf(sym);
  if (at >= 0 && revealed.includes(at)) return row.slice();
  const next = set(row, slot, sym);
  if (at >= 0) next[at] = row[slot];
  return next;
}

/** A tap on a slot with nothing picked: empty, then the symbols in order (skipping those used elsewhere without repeats), then empty. */
export function cycle(row: readonly number[], slot: number, cfg: Level, revealed: readonly number[]): number[] {
  if (revealed.includes(slot)) return row.slice();
  for (let s = row[slot] + 1; s < cfg.symbols; s++) if (cfg.repeats || !row.some((x, k) => k !== slot && x === s)) return set(row, slot, s);
  return set(row, slot, EMPTY);
}

// ---- hints ----

/**
 * The slot a hint reveals (the component offers hints while at least two slots are still hidden, or a level of two slots would be
 * handed over): of the slots not shown yet, the one where the codes still possible differ most (a hint that decides
 * something, ties broken by `rng`). The hint is the code's own symbol, so it is never wrong.
 */
export function hintSlot(puzzle: Puzzle, guesses: readonly Guess[], revealed: readonly number[], rng: Rng = Math.random): number {
  const { cfg, code, positional } = puzzle;
  const left = consistent(codeSpace(cfg), guesses, cfg.symbols, positional).filter(c => revealed.every(k => c[k] === code[k]));
  let best: number[] = [];
  let most = -1;
  for (let k = 0; k < cfg.slots; k++) {
    if (revealed.includes(k)) continue;
    const seen = new Set(left.map(c => c[k])).size;
    if (seen > most) [most, best] = [seen, [k]];
    else if (seen === most) best.push(k);
  }
  return best[Math.floor(rng() * best.length)];
}

// ---- stars ----

/** Guesses over par that still earn 3 stars: a little more at higher levels, where the deduction is longer. */
export const slack = (level: number) => 1 + Math.floor((Math.max(1, level) - 1) / 3);
export const threeStarGuesses = (par: number, level: number) => par + slack(level);
export const twoStarGuesses = (par: number, level: number) => Math.max(threeStarGuesses(par, level) + 1, Math.ceil(par * 1.6));

/** A hint costs a star: one or two cap the result at two stars, more at one. */
export const hintCap = (hints: number): Stars => (hints === 0 ? 3 : hints <= 2 ? 2 : 1);

/** Stars for a round that ended after `guesses` guesses. Running out of guesses is one star, hints or not. */
export function starsForGuesses(guesses: number, won: boolean, par: number, level: number, hints: number): Stars {
  if (!won) return 1;
  const base: Stars = guesses <= threeStarGuesses(par, level) ? 3 : guesses <= twoStarGuesses(par, level) ? 2 : 1;
  return Math.min(base, hintCap(hints)) as Stars;
}
