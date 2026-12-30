import { starsFor, type Stars } from "../../core/adaptive";
import type { Lang } from "../../core/i18n";
import type { Band } from "../../core/types";
import { shuffle } from "../symbols";
import { dict, excluded, type Pos } from "../../dict";
import { entries, type Entry } from "./entries";

export const GAME_ID = "opposites";

/** Prompts in one round. */
export const PROMPTS = 8;

/** How the wrong choices are picked: any word of the tiers, words of the prompt's part of speech, or look-alikes (part of speech, tier and length of the answer). */
export type Decoys = "any" | "pos" | "alike";

export interface OppositesLevel {
  level: number;
  /** Options per prompt. */
  choices: number;
  /** Prompts per part of speech; adjectives come first, nouns from level 4, verbs from level 6 (particles never occur in pairs). */
  mix: Record<"a" | "n" | "v", number>;
  /** How many tiers above the band's floor the prompts may reach (up to the band's ceiling); the higher the number, the more the top tier weighs (1 + index * reach), so levels with the same range still differ. */
  reach: number;
  decoys: Decoys;
  /** Seconds an excellent player needs per option shown: the pace per option tightens as the options multiply. */
  perChoice: number;
}

export const LEVELS: OppositesLevel[] = [
  { level: 1, choices: 2, mix: { a: 8, n: 0, v: 0 }, reach: 0, decoys: "any", perChoice: 1.3 },
  { level: 2, choices: 3, mix: { a: 8, n: 0, v: 0 }, reach: 0, decoys: "any", perChoice: 1.25 },
  { level: 3, choices: 3, mix: { a: 8, n: 0, v: 0 }, reach: 0, decoys: "pos", perChoice: 1.2 },
  { level: 4, choices: 4, mix: { a: 5, n: 3, v: 0 }, reach: 0, decoys: "pos", perChoice: 1.15 },
  { level: 5, choices: 4, mix: { a: 4, n: 4, v: 0 }, reach: 1, decoys: "pos", perChoice: 1.1 },
  { level: 6, choices: 4, mix: { a: 4, n: 2, v: 2 }, reach: 1, decoys: "pos", perChoice: 1.0 },
  { level: 7, choices: 5, mix: { a: 3, n: 3, v: 2 }, reach: 1, decoys: "alike", perChoice: 0.95 },
  { level: 8, choices: 5, mix: { a: 3, n: 2, v: 3 }, reach: 2, decoys: "alike", perChoice: 0.9 },
  { level: 9, choices: 6, mix: { a: 3, n: 2, v: 3 }, reach: 2, decoys: "alike", perChoice: 0.85 },
  { level: 10, choices: 7, mix: { a: 2, n: 2, v: 4 }, reach: 3, decoys: "alike", perChoice: 0.75 },
];
export const MAX_LEVEL = LEVELS.length;
export const START_LEVELS: Record<Band, number> = { tiny: 1, kid: 1, teen: 3, adult: 4 };

/**
 * Word tiers per age band, as in the word search: the prompts always come from the band's own tiers, however easy the level
 * (a teenager never gets "hot / cold"); the ceiling is where a level's reach stops. Tiny is only here for the type: the game starts at 6.
 */
export const BANDS: Record<Band, { floor: number; ceil: number }> = {
  tiny: { floor: 2, ceil: 2 },
  kid: { floor: 2, ceil: 3 },
  teen: { floor: 3, ceil: 4 },
  adult: { floor: 3, ceil: 4 },
};

/** Tiers a prompt may come from at this level, lowest first. */
export function tiersFor(cfg: OppositesLevel, band: Band): number[] {
  const { floor, ceil } = BANDS[band];
  const top = Math.min(ceil, floor + cfg.reach);
  return Array.from({ length: top - floor + 1 }, (_, i) => floor + i);
}

export interface Question {
  prompt: string;
  answer: string;
  /** Shuffled; exactly one is the answer. */
  options: string[];
  pos: Pos;
  tier: number;
}

/** Prompt entries for one slot: unused pairs of the part of speech, tier picked with a weight that favours the higher tiers. */
function pickEntry(pool: Entry[], tiers: number[], pos: Pos | null, used: Set<number>, reach: number, rng: () => number): Entry | null {
  const open = pool.filter(e => !used.has(e.pair) && (pos === null || e.pos === pos));
  const byTier = tiers.map(t => open.filter(e => e.tier === t));
  const weights = byTier.map((list, i) => (list.length ? 1 + i * reach : 0));
  const total = weights.reduce((s, x) => s + x, 0);
  if (total === 0) return null;
  let r = rng() * total;
  let tier = 0;
  while (r >= weights[tier] && tier < weights.length - 1) r -= weights[tier++];
  const list = byTier[tier];
  return list[Math.floor(rng() * list.length)];
}

/** The wrong choices for one prompt: unrelated to the prompt and to the answer, at most one per pair, loosening step by step if a pool runs short. */
export function pickDecoys(cfg: OppositesLevel, band: Band, lang: Lang, e: Entry, rng: () => number = Math.random): string[] {
  const need = cfg.choices - 1;
  const d = dict(lang);
  const bad = new Set([...excluded(d, e.id), ...excluded(d, e.otherId)]);
  const [lo, hi] = [BANDS[band].floor, tiersFor(cfg, band).at(-1)!];
  const inRange = (x: Entry) => x.tier >= lo && x.tier <= hi;
  const all = entries(lang).filter(x => !bad.has(x.id));
  const layers: ((x: Entry) => boolean)[] =
    cfg.decoys === "any"
      ? [inRange, () => true]
      : cfg.decoys === "pos"
        ? [x => inRange(x) && x.pos === e.pos, x => x.pos === e.pos, () => true]
        : [x => x.pos === e.pos && x.tier === e.tier, x => inRange(x) && x.pos === e.pos, x => x.pos === e.pos, () => true];

  const chosen: Entry[] = [];
  const pairs = new Set<number>();
  for (const layer of layers) {
    let cands = all.filter(x => layer(x) && !pairs.has(x.pair));
    // look-alikes: length close to the answer's, with a little noise so the same words do not always win
    cands = cfg.decoys === "alike" ? cands.map(x => [Math.abs(x.w.length - e.other.length) + rng() * 2, x] as const).sort((p, q) => p[0] - q[0]).map(p => p[1]) : shuffle(cands, rng);
    for (const c of cands) {
      if (chosen.length === need) break;
      if (pairs.has(c.pair)) continue;
      pairs.add(c.pair);
      chosen.push(c);
    }
    if (chosen.length === need) break;
  }
  return chosen.map(c => c.w);
}

/** One round: PROMPTS questions with distinct pairs, per-level mix of parts of speech, either word of a pair as the prompt. */
export function buildRound(cfg: OppositesLevel, band: Band, lang: Lang, rng: () => number = Math.random): Question[] {
  const tiers = tiersFor(cfg, band);
  const pool = entries(lang).filter(e => tiers.includes(e.tier));
  const used = new Set<number>();
  const slots = shuffle((["a", "n", "v"] as const).flatMap(p => Array<Pos>(cfg.mix[p]).fill(p)), rng);
  const out: Question[] = [];
  for (const pos of slots) {
    // a part of speech that ran out falls back to any word of the tiers
    const e = pickEntry(pool, tiers, pos, used, cfg.reach, rng) ?? pickEntry(pool, tiers, null, used, cfg.reach, rng);
    if (!e) break;
    used.add(e.pair);
    const options = shuffle([e.other, ...pickDecoys(cfg, band, lang, e, rng)], rng);
    out.push({ prompt: e.w, answer: e.other, options, pos: e.pos, tier: e.tier });
  }
  return out;
}

const bandPace: Record<Band, number> = { tiny: 2, kid: 1.7, teen: 1.25, adult: 1 };

/** Time (s) for an excellent round: reading the prompt, then every option in turn. */
export const parSeconds = (cfg: OppositesLevel, band: Band) => PROMPTS * (1.5 + cfg.perChoice * cfg.choices) * bandPace[band];

/**
 * Stars from the share of prompts answered right on the first try and speed. The pace costs nothing at par or better and at most half:
 * clean rounds keep three stars up to about 2.8 times par, a single slip up to about 1.8 times par, two slips only at a brisk pace.
 */
export function starsForRound(cfg: OppositesLevel, band: Band, firstTry: number, seconds: number): Stars {
  const accuracy = firstTry / PROMPTS;
  const speed = 0.5 + 0.5 * Math.min(1, parSeconds(cfg, band) / Math.max(0.1, seconds));
  return starsFor(accuracy * speed);
}

export interface BoardFit {
  /** Card left, options right: for windows too short to stack them (a phone held sideways). */
  wide: boolean;
  cols: number;
  /** px */
  rowHeight: number;
  optionSize: number;
  promptSize: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Sizes for a w*h board: as many columns as keep the rows tall enough to tap, type scaled so the longest word fits its cell. */
export function fitBoard(w: number, h: number, choices: number, longestOption: number, promptLength: number): BoardFit {
  const gap = 12;
  const wide = h < 320 && w > h * 1.6;
  const cols = !wide && h > w ? (choices <= 3 ? 1 : 2) : choices === 2 || choices === 4 ? 2 : 3;
  const rows = Math.ceil(choices / cols);
  const promptSize = wide ? clamp(Math.min(56, (w * 0.34) / (promptLength * 0.9), h * 0.34), 22, 56) : clamp(Math.min(64, (w * 0.82) / (promptLength * 0.9), h * 0.16), 18, 64);
  // the card is about 1.85 lines tall; the arrow between card and options takes 30 px
  const free = wide ? h : h - promptSize * 1.85 - 30 - 20;
  const rowHeight = clamp((free - (rows - 1) * gap) / rows, wide ? 44 : 46, 92);
  const cell = ((wide ? w * 0.58 : w) - (cols - 1) * gap) / cols - 28;
  const optionSize = clamp(Math.min(30, cell / (longestOption * 0.68), rowHeight * 0.42), 12, 30);
  return { wide, cols, rowHeight, optionSize, promptSize };
}
