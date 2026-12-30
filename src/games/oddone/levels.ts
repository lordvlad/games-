import { starsFor, type Stars } from "../../core/adaptive";
import type { Band } from "../../core/types";
import type { Mode, Request } from "../../oddone-engine";
import { shuffle } from "../symbols";

export const GAME_ID = "oddone";
/** Puzzles per round. */
export const QUESTIONS = 8;

type Rng = () => number;

/** One kind of puzzle of a level: engine tier, options per puzzle, ingredients (mode) and how often it comes up (weight). */
export interface Slot {
  tier: string;
  n: number;
  mode: Mode;
  w: number;
}

/** One level of the game: the slots its puzzles are drawn from, and the pace of an excellent player. */
export interface OddLevel {
  level: number;
  slots: Slot[];
  /** Seconds an excellent player needs per puzzle (before the age band's pace). */
  par: number;
}

const slot = (tier: string, n: number, modes: string, w = 1): Slot[] => modes.split(" ").map(mode => ({ tier, n, mode: mode as Mode, w }));

/**
 * Level -> engine tier, options and ingredients (P pictures, C colours, S shapes, W words). The engine chooses the rule within a tier.
 *
 *   1      T1  4   one picture or shape differs from three identical ones (identity)
 *   2-3    T2  4-5 single differences (colour, shape, size, fill), counts, a picture of another category
 *   4-5    T3  5-6 finer categories (a mammal among birds), the same with more noise; the first word puzzles (W), WC from level 5
 *   6      T4  6   facts (found in the sky / in the water ...); words of the middle familiarity window (tiers 2-3 of the word dictionary)
 *   7      T5  6   even and odd numbers, same inner and outer colour
 *   8      T6  6   symmetry and regions, turned figures
 *   9      T7  7   mirror images, more noise; words with the full window (tiers 2-4), one or two to a card
 *   10     T7  8   + the expert shape puzzles of T8 (turn and mirror among noise)
 *
 * Words (W, WC) are the knowledge rules over the word dictionary (category, finer category) and, since a word has no size or turn to vary,
 * the colour of WC is their only noise. Their difficulty is made by the concept (far, near, abstract groups), the familiarity window of the
 * tier, the option count and from T7 two words to a card; T1 and T2 never use words, and the youngest band never meets them.
 *
 * Only combinations the dictionary check (`bun scripts/oddone-dict-report.ts`) found Ready belong here; the readiness table (readiness.ts)
 * holds what it measured, a test keeps both in step. Not used: C at every tier (12 colours give too few distinct puzzles), S at T1 (149 of 200
 * probe puzzles distinct, 180 required), PS/PCS at T1 (an option holds one element there), CS at T4 n=6 (one colour or shape in 82 % of the probe's
 * puzzles), PC at T7 n=8 (169 of 180 probe puzzles made, 95 % required), PC at T5, S and CS at T6, and T8 with pictures (the engine finds no
 * puzzle inside the T8 difficulty band for them) or words (T8 has too few words of the hardest window, 6 per concept at most).
 */
export const LEVELS: OddLevel[] = [
  { level: 1, par: 3, slots: [...slot("T1", 4, "P", 4), ...slot("T1", 4, "PC CS", 2)] },
  { level: 2, par: 3.5, slots: [...slot("T2", 4, "P", 4), ...slot("T2", 4, "PC", 2), ...slot("T2", 4, "S CS PS")] },
  { level: 3, par: 4, slots: [...slot("T2", 5, "P", 3), ...slot("T2", 5, "PC", 2), ...slot("T2", 5, "PS PCS S CS")] },
  { level: 4, par: 4.5, slots: [...slot("T3", 5, "P", 3), ...slot("T3", 5, "PC PS W", 2), ...slot("T3", 5, "PCS S CS")] },
  { level: 5, par: 5.5, slots: [...slot("T3", 6, "P", 3), ...slot("T3", 6, "PC PS W", 2), ...slot("T3", 6, "PCS S CS WC")] },
  { level: 6, par: 6.5, slots: [...slot("T4", 6, "P", 3), ...slot("T4", 6, "PC PS PCS W WC", 2), ...slot("T4", 6, "S")] },
  { level: 7, par: 8, slots: [...slot("T5", 6, "P", 3), ...slot("T5", 6, "PS PCS W WC", 2), ...slot("T5", 6, "S CS")] },
  { level: 8, par: 9.5, slots: [...slot("T6", 6, "P", 3), ...slot("T6", 6, "PC PS PCS W WC", 2)] },
  { level: 9, par: 11, slots: [...slot("T7", 7, "P", 3), ...slot("T7", 7, "PC PS PCS W WC", 2), ...slot("T7", 7, "S CS")] },
  { level: 10, par: 13, slots: [...slot("T7", 8, "P", 3), ...slot("T7", 8, "PS PCS W WC", 2), ...slot("T7", 8, "CS"), ...slot("T8", 8, "S", 4)] },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 2, teen: 4, adult: 5 };

/** The youngest band plays T1 (levels 1-3) and T2 (the rest) with four options whatever the level. */
export const TINY_LAST_T1_LEVEL = 3;

/** The level as a band plays it: tiny players stay at T1-T2 and four options, drop the modes that need a frame at T1 and never get words. */
export function levelFor(cfg: OddLevel, band: Band): OddLevel {
  if (band !== "tiny") return cfg;
  const tier = cfg.level <= TINY_LAST_T1_LEVEL ? "T1" : "T2";
  const merged = new Map<string, Slot>();
  for (const sl of cfg.slots) {
    // the youngest cannot read: no words (the engine would refuse them below T3 anyway), and at T1 an option holds one element, so the modes
    // that put a frame around a picture are out; shapes alone are too few for 200 distinct puzzles
    if (sl.mode.includes("W") || (tier === "T1" && (sl.mode === "PS" || sl.mode === "PCS" || sl.mode === "S"))) continue;
    const key = sl.mode;
    const have = merged.get(key);
    merged.set(key, { tier, n: 4, mode: sl.mode, w: (have?.w ?? 0) + sl.w });
  }
  return { ...cfg, slots: [...merged.values()] };
}

/** Every slot any band can be asked for, for the dictionary check and its tests. */
export function usedCombinations(): Slot[] {
  const seen = new Set<string>();
  const out: Slot[] = [];
  for (const band of ["tiny", "kid"] as const) {
    for (const lvl of LEVELS) {
      for (const sl of levelFor(lvl, band).slots) {
        const key = `${sl.tier}|${sl.n}|${sl.mode}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push(sl);
        }
      }
    }
  }
  return out;
}

/** The eight slots of a round: the level's slots spread by weight (largest remainder), in random order, so a round has variety instead of luck. */
export function slotSchedule(cfg: OddLevel, rng: Rng): Slot[] {
  const total = cfg.slots.reduce((s, x) => s + x.w, 0);
  const shares = cfg.slots.map(x => (x.w / total) * QUESTIONS);
  const counts = shares.map(Math.floor);
  const order = shares.map((s, i) => [s - Math.floor(s), i] as const).sort((a, b) => b[0] - a[0]);
  for (let i = 0; counts.reduce((a, b) => a + b, 0) < QUESTIONS; i++) counts[(order[i % order.length] as readonly [number, number])[1]]++;
  return shuffle(cfg.slots.flatMap((x, i) => Array<Slot>(counts[i] as number).fill(x)), rng);
}

/** The engine request of one puzzle. `seed` comes from the caller (Math.random at the call site, never inside the engine). */
export function requestFor(sl: Slot, seed: number, locale: string, exclude: string[]): Request {
  return { tier: sl.tier, options: sl.n, mode: sl.mode, seed, locale, exclude, accept_limited: true };
}

// ---- stars ------------------------------------------------------------------------------------------------------------------

/** Seconds the board stays after a right answer before the next puzzle (OddOne.tsx). */
const ANSWER_WAIT = 0.7;

const bandPace: Record<Band, number> = { tiny: 2.2, kid: 1.5, teen: 1.15, adult: 1 };

/** Seconds for an excellent round: the pace per puzzle by band plus the fixed wait after each answer (the clock runs through it). */
export function parSeconds(cfg: OddLevel, band: Band): number {
  return (cfg.par * bandPace[band] + ANSWER_WAIT) * QUESTIONS;
}

/** First-try accuracy carries the score; pace only shaves off up to 40 % of it (a clean round needs five times par to lose its third star, one slip two and a third). */
export function roundScore(firstTry: number, total: number, seconds: number, par: number): number {
  const speed = Math.min(1, par / Math.max(seconds, 0.1));
  return (firstTry / total) * (0.6 + 0.4 * speed);
}

export const starsForRound = (firstTry: number, total: number, seconds: number, par: number): Stars => starsFor(roundScore(firstTry, total, seconds, par));
